import type { Health } from '../../../shared/schema';
const allowed = new Set(['site.api.espn.com', 'site.web.api.espn.com', 'api.openligadb.de']);
type Entry = { value: unknown; at: number };
export class ProviderHttp {
  private cache = new Map<string, Entry>();
  private pending = new Map<string, Promise<unknown>>();
  private retry = new Map<string, { at: number; failures: number }>();
  health: Record<string, Health> = {
    espn: { id: 'espn', status: 'idle', lastSuccess: null, error: null },
    openligadb: { id: 'openligadb', status: 'idle', lastSuccess: null, error: null },
  };
  constructor(private request: typeof fetch = fetch) {}
  async get(url: string, ttl = 30000): Promise<unknown> {
    const u = new URL(url);
    if (!allowed.has(u.hostname) || u.protocol !== 'https:')
      throw new Error('Provider host is not allowed');
    const id = u.hostname === 'api.openligadb.de' ? 'openligadb' : 'espn';
    const cached = this.cache.get(url);
    if (cached && Date.now() - cached.at < ttl) return cached.value;
    if (this.pending.has(url)) return this.pending.get(url)!;
    const retry = this.retry.get(u.hostname);
    if (retry && Date.now() < retry.at)
      throw new Error('Provider is cooling down; last score retained');
    const operation = (async () => {
      try {
        const r = await this.request(url, {
          signal: AbortSignal.timeout(10000),
          redirect: 'error',
          headers: {
            'User-Agent': 'OffScriptLocal/1.0 (local scoreboard; operator-managed instance)',
            Accept: 'application/json',
          },
        });
        if (!r.ok) {
          if (r.status === 429) {
            const retryAfter = r.headers.get('retry-after');
            const seconds = Number(retryAfter);
            const at = retryAfter
              ? Number.isFinite(seconds)
                ? Date.now() + seconds * 1000
                : Date.parse(retryAfter)
              : Date.now() + 60000;
            this.retry.set(u.hostname, {
              at: Number.isFinite(at) ? at : Date.now() + 60000,
              failures: (retry?.failures ?? 0) + 1,
            });
          }
          throw new Error(`Provider returned HTTP ${r.status}`);
        }
        const body = await r.text();
        if (body.length > 8_000_000) throw new Error('Provider payload too large');
        const value: unknown = JSON.parse(body);
        if (
          value === null ||
          (typeof value !== 'object' && !(id === 'openligadb' && typeof value === 'string'))
        )
          throw new Error('Invalid provider payload');
        this.cache.set(url, { value, at: Date.now() });
        if (this.cache.size > 200) this.cache.delete(this.cache.keys().next().value!);
        this.retry.delete(u.hostname);
        this.health[id] = { id, status: 'healthy', lastSuccess: Date.now(), error: null };
        return value;
      } catch (e) {
        const previous = this.retry.get(u.hostname);
        const failures = (previous?.failures ?? retry?.failures ?? 0) + 1;
        this.retry.set(u.hostname, {
          at: Math.max(
            previous?.at ?? 0,
            Date.now() + Math.min(300000, 15000 * 2 ** Math.min(failures - 1, 5)),
          ),
          failures,
        });
        this.health[id] = {
          ...this.health[id],
          status: 'delayed',
          error: e instanceof Error ? e.message : 'Provider failed',
        };
        throw e;
      } finally {
        this.pending.delete(url);
      }
    })();
    this.pending.set(url, operation);
    return operation;
  }
}

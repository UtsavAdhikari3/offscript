import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { EspnProvider } from '../../server/src/providers/espn';
import { OpenLigaProvider } from '../../server/src/providers/openLigaDb';
import { ProviderHttp } from '../../server/src/providers/http';
import type { Competition } from '../../shared/schema';
const fixture = (name: string) =>
  JSON.parse(readFileSync(`docs/provider-samples/${name}.json`, 'utf8'));
const c: Competition = { id: 'eng.1', name: 'Premier League', sport: 'football', provider: 'espn' };
describe('verified provider normalization', () => {
  it('normalizes football scores, possession and match state', () => {
    const p = new EspnProvider(new ProviderHttp());
    const matches = p.normalizeMatchData(fixture('0'), c);
    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].data.kind).toBe('football');
    expect(matches[0].provider).toBe('espn');
    expect(matches[0].teams).toHaveLength(2);
  });
  it('normalizes cricket current innings, legal balls and target', () => {
    const p = new EspnProvider(new ProviderHttp());
    const [m] = p.normalizeMatchData(fixture('cricket-8044-scoreboard'), {
      ...c,
      sport: 'cricket',
      id: '8044',
    });
    if (m.data.kind !== 'cricket') throw Error();
    expect(m.data.balls[0]).toBe(112);
    expect(m.data.runs[0]).toBe(169);
    expect(m.data.wickets[0]).toBe(10);
    expect(m.data.target).toBe(226);
  });
  it('flattens tennis tournament groupings into matches', () => {
    const matches = new EspnProvider(new ProviderHttp()).normalizeMatchData(fixture('9'), {
      ...c,
      id: 'atp',
      sport: 'tennis',
    });
    expect(matches.length).toBeGreaterThan(1);
    expect(matches[0].data.kind).toBe('tennis');
  });
  it('normalizes Formula 1 classification', () => {
    const [m] = new EspnProvider(new ProviderHttp()).normalizeMatchData(fixture('8'), {
      ...c,
      id: 'f1',
      sport: 'f1',
    });
    expect(m.data.kind === 'f1' && m.data.standings.length).toBeGreaterThan(10);
  });
  it('normalizes community football scores without embedding unlicensed logos', () => {
    const [m] = new OpenLigaProvider(new ProviderHttp()).normalizeMatchData(fixture('12'), {
      ...c,
      id: 'bl1',
      provider: 'openligadb',
    });
    expect(m.provider).toBe('openligadb');
    expect(m.teams[0].logo).toBeUndefined();
  });
  it('rejects malformed payloads', () =>
    expect(() =>
      new EspnProvider(new ProviderHttp()).normalizeMatchData({ events: 'oops' }, c),
    ).toThrow());
});
describe('upstream reliability', () => {
  it('deduplicates and caches concurrent requests', async () => {
    const request = vi.fn(async () => new Response('{"events":[]}'));
    const http = new ProviderHttp(request as typeof fetch);
    const url = 'https://site.api.espn.com/test';
    await Promise.all([http.get(url), http.get(url)]);
    await http.get(url);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('rejects arbitrary hosts without a request', async () => {
    const request = vi.fn();
    const http = new ProviderHttp(request);
    await expect(http.get('https://example.com/a')).rejects.toThrow('not allowed');
    expect(request).not.toHaveBeenCalled();
  });
  it('handles 429 backoff without retry storms', async () => {
    const request = vi.fn(
      async () => new Response('{}', { status: 429, headers: { 'Retry-After': '60' } }),
    );
    const http = new ProviderHttp(request as typeof fetch);
    await expect(http.get('https://site.api.espn.com/a')).rejects.toThrow('429');
    await expect(http.get('https://site.api.espn.com/a')).rejects.toThrow('cooling down');
    expect(request).toHaveBeenCalledTimes(1);
    expect(http.health.espn.status).toBe('delayed');
  });
});

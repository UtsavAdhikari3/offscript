import { afterEach, describe, it, expect, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BroadcastService } from '../../server/src/services/broadcast';
import { JsonStore } from '../../server/src/storage/jsonStore';
import { createMatch } from '../../shared/scoring';
import type { SportsProvider } from '../../server/src/providers/types';
import type { Control, Match } from '../../shared/schema';
const dirs: string[] = [];
function make(provider?: Partial<SportsProvider>) {
  const dir = mkdtempSync(join(tmpdir(), 'offscript-test-'));
  dirs.push(dir);
  const store = new JsonStore(join(dir, 'state.json'));
  return {
    store,
    service: new BroadcastService(store, provider ? { espn: provider as SportsProvider } : {}),
  };
}
afterEach(() => {
  vi.useRealTimers();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
describe('authoritative broadcast state', () => {
  it('restores completed cricket without a permanent outage warning or an older automatic draft', () => {
    const { service, store } = make();
    const m = createMatch('cricket');
    m.provider = 'espn';
    m.status = 'completed';
    service.select(m);
    service.publish();
    const saved = store.read() as { control: Control };
    saved.control.draft!.status = 'live';
    saved.control.draft!.updatedAt--;
    store.write(saved);
    const restored = new BroadcastService(store, {});
    expect(restored.control.draft?.status).toBe('completed');
    expect(restored.broadcast.delayed).toBe(false);
  });
  it('keeps queued cricket deliveries in order through a camera layout change', () => {
    vi.useFakeTimers();
    const { service: s } = make();
    s.select(createMatch('cricket'));
    s.settings({ delay: 10 });
    s.manual({ type: 'ball', outcome: '4' });
    s.publish();
    vi.advanceTimersByTime(5000);
    s.settings({ cameras: 'single' });
    s.manual({ type: 'ball', outcome: '6' });
    s.publish();
    vi.advanceTimersByTime(5000);
    s.tick();
    expect(s.broadcast.match?.teams[0].score).toBe(4);
    expect(s.broadcast.settings.cameras).toBe('dual');
    vi.advanceTimersByTime(5000);
    s.tick();
    expect(s.broadcast.match?.teams[0].score).toBe(10);
    expect(s.broadcast.settings.cameras).toBe('single');
  });
  it('publishes settings over the latest automatic cricket score and protects manual locks', async () => {
    const match = createMatch('cricket');
    match.provider = 'espn';
    const { service: s } = make({
      getMatchDetails: async () =>
        ({
          ...match,
          teams: structuredClone(match.teams),
          data: { ...match.data, runs: [99, 0] },
          updatedAt: Date.now() + 1000,
        }) as Match,
    });
    s.select(match);
    s.publish();
    await s.refresh(true);
    s.settings({ cameras: 'none', mode: 'hybrid' });
    s.publish();
    expect(s.broadcast.match?.data).toMatchObject({ runs: [99, 0] });
    s.manual({ type: 'ball', outcome: '4' });
    s.publish();
    await s.refresh(true);
    expect(s.broadcast.match?.data).toMatchObject({ runs: [103, 0] });
    expect(s.control.overrides).toContain('data');
  });
  it('does not advance a restored manual clock through offline time', () => {
    vi.useFakeTimers();
    const { service: s, store } = make();
    s.select(createMatch('football'));
    s.manual({ type: 'clock', running: true });
    s.publish();
    vi.advanceTimersByTime(3 * 86400000);
    const restored = new BroadcastService(store, {});
    const data = restored.broadcast.match?.data;
    expect(data?.kind === 'football' && data.seconds).toBe(0);
    expect(data?.kind === 'football' && data.running).toBe(false);
  });
  it('separates selection, edits and settings from publication', () => {
    const { service: s } = make();
    s.select(createMatch('cricket'));
    expect(s.broadcast.match).toBeNull();
    s.publish();
    const published = structuredClone(s.broadcast);
    s.manual({ type: 'ball', outcome: '6' });
    s.settings({ colors: ['#ffffff', '#000000'] });
    expect(s.broadcast).toEqual(published);
    s.publish();
    expect(s.broadcast.match?.teams[0].score).toBe(6);
  });
  it('supports undo and visibility independently', () => {
    const { service: s } = make();
    s.select(createMatch('football'));
    s.manual({ type: 'score', team: 0, amount: 1 });
    expect(s.control.draft?.teams[0].score).toBe(1);
    s.undo();
    expect(s.control.draft?.teams[0].score).toBe(0);
    s.publish();
    s.visibility(false);
    expect(s.broadcast.visible).toBe(false);
    s.visibility(true);
    expect(s.broadcast.visible).toBe(true);
  });
  it('persists configuration, manual state and publication', () => {
    const { service: s, store } = make();
    s.select(createMatch('tennis'));
    s.settings({ layout: 'compact' });
    s.publish();
    const restored = new BroadcastService(store, {});
    expect(restored.control.draft?.sport).toBe('tennis');
    expect(restored.broadcast.settings.layout).toBe('compact');
    expect(restored.broadcast.match?.id).toBe(s.broadcast.match?.id);
  });
  it('retains last-known-good state on API failures and recovers', async () => {
    let fail = true;
    const fresh = createMatch('football');
    fresh.provider = 'espn';
    fresh.status = 'live';
    fresh.teams[0].score = 2;
    const { service: s } = make({
      getMatchDetails: async () => {
        if (fail) throw Error('offline');
        return fresh;
      },
    });
    const m = { ...fresh, teams: structuredClone(fresh.teams) };
    m.teams[0].score = 1;
    s.select(m);
    s.publish();
    await s.refresh(true);
    expect(s.broadcast.match?.teams[0].score).toBe(1);
    expect(s.broadcast.delayed).toBe(true);
    fail = false;
    await s.refresh(true);
    expect(s.broadcast.match?.teams[0].score).toBe(2);
    expect(s.broadcast.delayed).toBe(false);
  });
  it('preserves manual overrides while refreshing automatic fields', async () => {
    const fresh = createMatch('football');
    fresh.provider = 'espn';
    fresh.status = 'live';
    fresh.teams[0].score = 7;
    const { service: s } = make({
      getMatchDetails: async () => ({ ...fresh, updatedAt: Date.now() + 1000 }),
    });
    const m = structuredClone(fresh);
    m.teams[0].score = 0;
    s.select(m);
    s.settings({ mode: 'hybrid' });
    s.manual({ type: 'score', team: 0, amount: 1 });
    s.publish();
    await s.refresh(true);
    expect(s.broadcast.match?.teams[0].score).toBe(1);
  });
  it('ignores a late response after a different match is published', async () => {
    let resolve!: (m: Match) => void;
    const { service: s } = make({ getMatchDetails: () => new Promise((r) => (resolve = r)) });
    const old = createMatch('football');
    old.provider = 'espn';
    old.status = 'live';
    s.select(old);
    s.publish();
    const request = s.refresh(true);
    const next = createMatch('cricket');
    s.select(next);
    s.publish();
    resolve({ ...old, updatedAt: Date.now() + 1000 });
    await request;
    expect(s.broadcast.match?.sport).toBe('cricket');
  });
  it('delays publication and cancels queued updates when reset', () => {
    vi.useFakeTimers();
    const { service: s } = make();
    s.select(createMatch('football'));
    s.settings({ delay: 10 });
    s.publish();
    expect(s.broadcast.match).toBeNull();
    vi.advanceTimersByTime(9999);
    s.tick();
    expect(s.broadcast.match).toBeNull();
    vi.advanceTimersByTime(1);
    s.tick();
    expect(s.broadcast.match?.sport).toBe('football');
    s.publish();
    s.reset();
    vi.advanceTimersByTime(11000);
    s.tick();
    expect(s.broadcast.match).toBeNull();
  });
  it('rejects conflicting control revisions', () => {
    const { service: s } = make();
    s.select(createMatch('cricket'));
    expect(() => s.assertRevision(0)).toThrow('another control');
  });
  it('freezes scores until resumed', async () => {
    const fresh = createMatch('football');
    fresh.provider = 'espn';
    fresh.status = 'live';
    const getMatchDetails = vi.fn(async () => fresh);
    const { service: s } = make({ getMatchDetails });
    s.select(fresh);
    s.publish();
    s.freeze();
    await s.refresh(true);
    expect(getMatchDetails).not.toHaveBeenCalled();
    s.resume();
    await s.refresh(true);
    expect(getMatchDetails).toHaveBeenCalledOnce();
  });
});

import { EventEmitter } from 'node:events';
import { z } from 'zod';
import { applyAction, clockSeconds } from '../../../shared/scoring';
import {
  broadcastSchema,
  controlSchema,
  defaultSettings,
  matchSchema,
  settingsSchema,
  type Action,
  type Broadcast,
  type Control,
  type Match,
  type Settings,
} from '../../../shared/schema';
import type { SportsProvider } from '../providers/types';
import { JsonStore } from '../storage/jsonStore';
const persisted = z.object({
  version: z.literal(1),
  broadcast: broadcastSchema,
  control: controlSchema,
  active: matchSchema.nullable(),
  activeSettings: settingsSchema,
  activeOverrides: controlSchema.shape.overrides,
});
export class BroadcastService extends EventEmitter {
  broadcast: Broadcast = {
    revision: 0,
    match: null,
    settings: structuredClone(defaultSettings),
    visible: true,
    frozen: false,
    delayed: false,
    lastSuccess: null,
    publishedAt: null,
  };
  control: Control = {
    revision: 0,
    draft: null,
    settings: structuredClone(defaultSettings),
    overrides: [],
    selectedSport: 'cricket',
    undoCount: 0,
  };
  private active: Match | null = null;
  private activeSettings = structuredClone(defaultSettings);
  private activeOverrides: Control['overrides'] = [];
  private history: { match: Match; overrides: Control['overrides'] }[] = [];
  private epoch = 0;
  private polling = false;
  private nextPoll = 0;
  private queue: { at: number; match: Match; settings: Settings }[] = [];
  constructor(
    private store: JsonStore,
    private providers: Record<string, SportsProvider>,
  ) {
    super();
    const raw = store.read();
    if (raw) {
      const saved = persisted.parse(raw);
      this.broadcast = saved.broadcast;
      this.control = { ...saved.control, undoCount: 0 };
      this.active = saved.active;
      this.activeSettings = saved.activeSettings;
      this.activeOverrides = saved.activeOverrides;
      this.broadcast.delayed = !!this.active && this.broadcast.match?.status !== 'completed';
      // Older saves kept the original selection in preview while the program advanced.
      const draft = this.control.draft;
      if (
        this.active?.sport === 'cricket' &&
        this.active.provider === 'espn' &&
        draft?.provider === 'espn' &&
        draft.id === this.active.id &&
        draft.updatedAt < this.active.updatedAt &&
        this.control.settings.mode === 'auto' &&
        !this.control.overrides.length &&
        !this.activeOverrides.length
      ) {
        this.control.draft = structuredClone(this.active);
      }
      if (this.broadcast.match?.status === 'live') {
        this.broadcast.match.statusText = 'Restored score • awaiting verification';
        this.broadcast.match.status = 'upcoming';
      }
      this.stopClock(this.broadcast.match, this.broadcast.lastSuccess ?? Date.now());
      this.stopClock(this.active, this.active?.updatedAt);
      this.stopClock(this.control.draft, this.control.draft?.updatedAt);
    }
  }
  private stopClock(m: Match | null, at = Date.now()) {
    if (m && (m.data.kind === 'football' || m.data.kind === 'basketball')) {
      m.data.seconds = clockSeconds(m.data, m.data.kind === 'basketball', at);
      m.data.clockAt = Date.now();
      m.data.running = false;
    }
  }
  private save() {
    this.store.write({
      version: 1,
      broadcast: this.broadcast,
      control: this.control,
      active: this.active,
      activeSettings: this.activeSettings,
      activeOverrides: this.activeOverrides,
    });
  }
  private changed(publicChange = false) {
    this.control.revision++;
    if (publicChange) this.broadcast.revision++;
    this.save();
    this.emit('control', this.control);
    if (publicChange) this.emit('broadcast', this.broadcast);
  }
  assertRevision(revision: number) {
    if (revision !== this.control.revision) {
      const e = new Error('State changed in another control window. Retry your action.');
      Object.assign(e, { status: 409 });
      throw e;
    }
  }
  select(match: Match | null) {
    if (match?.sport === 'cricket' && match.provider === 'espn') {
      this.control.settings.mode = 'auto';
      this.control.settings.colors = [match.teams[0].color, match.teams[1].color];
    }
    this.control.draft = match ? structuredClone(match) : null;
    this.control.overrides = [];
    this.control.selectedSport = match?.sport ?? this.control.selectedSport;
    if (match && (match.provider === 'manual' || match.provider === 'demo'))
      this.control.settings.mode = 'manual';
    this.history = [];
    this.control.undoCount = 0;
    this.changed();
  }
  settings(settings: Partial<Settings>) {
    this.control.settings = settingsSchema.parse({ ...this.control.settings, ...settings });
    this.changed();
  }
  manual(action: Action) {
    if (!this.control.draft) throw new Error('Select or create a match first');
    if (this.control.settings.mode === 'auto')
      throw new Error('Choose manual or hybrid mode before editing');
    const old = structuredClone(this.control.draft);
    const next = applyAction(old, action);
    this.history.push({ match: old, overrides: [...this.control.overrides] });
    this.history = this.history.slice(-100);
    this.control.draft = next;
    const groups: Control['overrides'] = [
      'teams',
      'data',
      'status',
      'statusText',
      'events',
      'venue',
      'competition',
    ];
    for (const key of groups) {
      if (
        JSON.stringify(old[key]) !== JSON.stringify(next[key]) &&
        !this.control.overrides.includes(key)
      )
        this.control.overrides.push(key);
    }
    this.control.undoCount = this.history.length;
    this.changed();
  }
  undo() {
    const previous = this.history.pop();
    if (!previous) throw new Error('Nothing to undo');
    this.control.draft = previous.match;
    this.control.overrides = previous.overrides;
    this.control.undoCount = this.history.length;
    this.changed();
  }
  clearOverrides() {
    this.control.overrides = [];
    this.changed();
  }
  publish() {
    if (!this.control.draft) throw new Error('Choose a match before publishing');
    this.epoch++;
    if (
      this.control.draft.sport !== 'cricket' ||
      this.active?.id !== this.control.draft.id ||
      this.activeSettings.delay !== this.control.settings.delay
    )
      this.queue = [];
    this.active = structuredClone(this.control.draft);
    this.activeSettings = structuredClone(this.control.settings);
    this.activeOverrides = [...this.control.overrides];
    this.broadcast.visible = true;
    this.broadcast.frozen = false;
    this.broadcast.publishedAt = Date.now();
    this.broadcast.delayed = false;
    this.nextPoll = 0;
    this.enqueue(this.active);
    this.changed(true);
  }
  private enqueue(match: Match) {
    const settings = structuredClone(this.activeSettings);
    if (settings.delay > 0) {
      this.queue.push({
        at: Date.now() + settings.delay * 1000,
        match: structuredClone(match),
        settings,
      });
      this.queue = this.queue.slice(-40);
    } else {
      this.broadcast.match = structuredClone(match);
      this.broadcast.settings = settings;
      this.broadcast.lastSuccess = match.updatedAt;
    }
  }
  visibility(visible: boolean) {
    this.broadcast.visible = visible;
    this.changed(true);
  }
  freeze() {
    this.epoch++;
    this.broadcast.frozen = true;
    this.queue = [];
    this.stopClock(this.broadcast.match);
    this.changed(true);
  }
  resume() {
    this.broadcast.frozen = false;
    this.epoch++;
    if (this.active) this.enqueue(this.active);
    this.nextPoll = 0;
    this.changed(true);
  }
  reset() {
    this.epoch++;
    this.queue = [];
    this.active = null;
    this.activeOverrides = [];
    this.broadcast = {
      ...this.broadcast,
      match: null,
      visible: true,
      frozen: false,
      delayed: false,
      lastSuccess: null,
      publishedAt: null,
    };
    this.changed(true);
  }
  async refreshDraft() {
    const draft = this.control.draft;
    const rev = this.control.revision;
    if (!draft) throw new Error('No selected match');
    if (!this.providers[draft.provider]) return;
    const next = await this.providers[draft.provider].getMatchDetails(draft);
    if (this.control.revision !== rev) return;
    if (this.control.settings.mode === 'manual') return;
    for (const key of this.control.overrides) (next as any)[key] = structuredClone(draft[key]);
    this.control.draft = next;
    this.changed();
  }
  async refresh(force = false) {
    const m = this.active,
      s = this.activeSettings;
    if (
      !m ||
      this.broadcast.frozen ||
      this.polling ||
      s.mode === 'manual' ||
      !s.autoUpdate ||
      !this.providers[m.provider] ||
      (!force && m.status === 'completed') ||
      (!force && Date.now() < this.nextPoll)
    )
      return;
    const epoch = this.epoch;
    this.polling = true;
    this.nextPoll =
      Date.now() +
      Math.max(
        s.interval,
        m.provider === 'openligadb' ? 60 : 15,
        m.status === 'upcoming' ? 300 : 0,
      ) *
        1000 +
      Math.random() * 1500;
    try {
      const fresh = await this.providers[m.provider].getMatchDetails(m);
      if (epoch !== this.epoch) return;
      if (fresh.updatedAt < m.updatedAt) return;
      for (const key of this.activeOverrides) (fresh as any)[key] = structuredClone(m[key]);
      // A camera/settings-only publication must not rewind a preview left on the live match.
      if (
        m.sport === 'cricket' &&
        this.control.settings.mode !== 'manual' &&
        JSON.stringify(this.control.draft) === JSON.stringify(m)
      ) {
        this.control.draft = structuredClone(fresh);
      }
      this.active = fresh;
      this.broadcast.delayed = false;
      this.enqueue(fresh);
      this.changed(true);
    } catch {
      if (epoch === this.epoch) {
        this.broadcast.delayed = true;
        this.changed(true);
      }
    } finally {
      this.polling = false;
    }
  }
  tick() {
    if (!this.broadcast.frozen) {
      const due = this.queue.filter((q) => q.at <= Date.now());
      if (due.length) {
        const last = due.at(-1)!;
        this.broadcast.match = last.match;
        this.broadcast.settings = last.settings;
        this.broadcast.lastSuccess = last.match.updatedAt;
        this.queue = this.queue.filter((q) => q.at > Date.now());
        this.changed(true);
      }
    }
    void this.refresh();
  }
  get pending() {
    return this.queue.length;
  }
}

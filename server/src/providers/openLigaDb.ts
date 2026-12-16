import { z } from 'zod';
import { createMatch } from '../../../shared/scoring';
import { matchSchema, type Competition, type Match, type Sport } from '../../../shared/schema';
import { ProviderHttp } from './http';
import type { SportsProvider } from './types';
const rawMatch = z.object({
  matchID: z.number(),
  matchDateTimeUTC: z.string(),
  matchIsFinished: z.boolean(),
  leagueName: z.string(),
  team1: z.object({ teamId: z.number(), teamName: z.string(), shortName: z.string().optional() }),
  team2: z.object({ teamId: z.number(), teamName: z.string(), shortName: z.string().optional() }),
  matchResults: z.array(
    z.object({ resultTypeID: z.number(), pointsTeam1: z.number(), pointsTeam2: z.number() }),
  ),
  goals: z
    .array(
      z.object({
        goalGetterName: z.string().nullable(),
        matchMinute: z.number().nullable(),
        scoreTeam1: z.number(),
        scoreTeam2: z.number(),
      }),
    )
    .optional(),
});
export class OpenLigaProvider implements SportsProvider {
  id = 'openligadb';
  private latest = new Map<
    string,
    {
      changed: string;
      matches: Match[];
      season: number;
      group: number;
      nextCheck: number;
      loadedAt: number;
      dirty: boolean;
    }
  >();
  private pending = new Map<string, Promise<Match[]>>();
  constructor(private http: ProviderHttp) {}
  getProviderStatus() {
    return this.http.health.openligadb;
  }
  async getCompetitions(sport: Sport): Promise<Competition[]> {
    return sport === 'football'
      ? [
          { id: 'bl1', name: 'Bundesliga', sport, provider: 'openligadb' },
          { id: 'bl2', name: '2. Bundesliga', sport, provider: 'openligadb' },
        ]
      : [];
  }
  async getMatches(c: Competition, date?: string) {
    if (this.pending.has(c.id))
      return (await this.pending.get(c.id)!).filter((m) => !date || m.date.startsWith(date));
    const operation = this.load(c);
    this.pending.set(c.id, operation);
    try {
      return (await operation).filter((m) => !date || m.date.startsWith(date));
    } finally {
      this.pending.delete(c.id);
    }
  }
  private async load(c: Competition) {
    const cached = this.latest.get(c.id);
    const now = Date.now();
    if (cached && now < cached.nextCheck) return cached.matches;
    if (!cached || cached.dirty || now - cached.loadedAt > 6 * 3600000) {
      const raw = await this.http.get(`https://api.openligadb.de/getmatchdata/${c.id}`, 60000);
      const metadata = z
        .array(
          z.object({
            leagueSeason: z.number(),
            group: z.object({ groupOrderID: z.number() }),
            lastUpdateDateTime: z.string(),
          }),
        )
        .parse(raw);
      const matches = this.normalizeMatchData(raw, c);
      if (!metadata.length) return matches;
      const active = matches.some(
        (m) =>
          m.status === 'live' ||
          (m.status === 'upcoming' && new Date(m.date).getTime() - now < 30 * 60000),
      );
      const upcoming = matches
        .filter((m) => m.status === 'upcoming')
        .map((m) => new Date(m.date).getTime() - 5 * 60000)
        .filter((t) => t > now);
      const wait = active
        ? 60000
        : Math.max(60000, Math.min(6 * 3600000, ...upcoming.map((t) => t - now)));
      this.latest.set(c.id, {
        matches,
        season: metadata[0].leagueSeason,
        group: metadata[0].group.groupOrderID,
        changed: metadata
          .map((m) => m.lastUpdateDateTime)
          .sort()
          .at(-1)!,
        loadedAt: now,
        nextCheck: now + wait,
        dirty: false,
      });
      return matches;
    }
    const changed = z
      .string()
      .parse(
        await this.http.get(
          `https://api.openligadb.de/getlastchangedate/${c.id}/${cached.season}/${cached.group}`,
          60000,
        ),
      );
    // Alternate cheap change checks and full fetches, never exceeding one request/minute/league.
    cached.dirty = changed !== cached.changed;
    cached.nextCheck = now + 60000;
    return cached.matches;
  }
  async getMatchDetails(m: Match) {
    const all = await this.getMatches({
      id: m.competitionId,
      name: m.competition,
      sport: 'football',
      provider: 'openligadb',
    });
    const result = all.find((x) => x.id === m.id);
    if (!result) throw new Error('Match no longer in current matchweek');
    return result;
  }
  normalizeMatchData(raw: unknown, c: Competition): Match[] {
    return z
      .array(rawMatch)
      .parse(raw)
      .map((r) => {
        const m = createMatch('football');
        m.id = String(r.matchID);
        m.provider = 'openligadb';
        m.competitionId = c.id;
        m.competition = r.leagueName;
        m.date = r.matchDateTimeUTC;
        m.name = `${r.team1.teamName} vs ${r.team2.teamName}`;
        const score = r.matchResults.find((s) => s.resultTypeID === 2) ?? r.matchResults.at(-1);
        m.status = r.matchIsFinished
          ? 'completed'
          : new Date(r.matchDateTimeUTC).getTime() < Date.now() && score
            ? 'live'
            : 'upcoming';
        m.statusText = r.matchIsFinished
          ? 'Full time'
          : m.status === 'live'
            ? 'In progress'
            : 'Scheduled';
        [r.team1, r.team2].forEach((t, i) => {
          m.teams[i] = {
            ...m.teams[i],
            id: String(t.teamId),
            name: t.teamName,
            short: (t.shortName ?? t.teamName.slice(0, 3)).slice(0, 12),
            score: score ? (i === 0 ? score.pointsTeam1 : score.pointsTeam2) : 0,
          };
        });
        m.events = (r.goals ?? [])
          .map(
            (g) =>
              `${g.matchMinute ?? ''}′ ${g.goalGetterName ?? 'Goal'} · ${g.scoreTeam1}–${g.scoreTeam2}`,
          )
          .slice(-50);
        if (m.data.kind === 'football' && r.matchIsFinished) m.data.phase = 'Full time';
        return matchSchema.parse(m);
      });
  }
}

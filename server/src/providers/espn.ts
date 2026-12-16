import { z } from 'zod';
import { createMatch, parseOvers } from '../../../shared/scoring';
import { matchSchema, type Match, type Sport, type Competition } from '../../../shared/schema';
import { ProviderHttp } from './http';
import type { SportsProvider } from './types';
// Unofficial responses are confined to this adapter; normalized output is validated.
type Raw = Record<string, any>;
const payload = z.object({ events: z.array(z.record(z.string(), z.any())) });
const base = 'https://site.api.espn.com/apis/site/v2/sports/';
const paths: Record<Sport, string> = {
  cricket: 'cricket',
  football: 'soccer',
  basketball: 'basketball',
  tennis: 'tennis',
  f1: 'racing',
  'american-football': 'football',
  hockey: 'hockey',
  baseball: 'baseball',
};
const leagues: Partial<Record<Sport, [string, string][]>> = {
  football: [
    ['eng.1', 'Premier League'],
    ['esp.1', 'La Liga'],
    ['uefa.champions', 'UEFA Champions League'],
    ['fifa.world', 'FIFA World Cup'],
  ],
  basketball: [['nba', 'NBA']],
  tennis: [
    ['atp', 'ATP Tour'],
    ['wta', 'WTA Tour'],
  ],
  f1: [['f1', 'Formula 1']],
  hockey: [['nhl', 'NHL']],
  baseball: [['mlb', 'MLB']],
  'american-football': [['nfl', 'NFL']],
};
const clean = (v: unknown, max = 200) =>
  String(v ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .slice(0, max);
const number = (v: unknown, fallback = 0) =>
  Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : fallback;
const safeLogo = (v: unknown) =>
  typeof v === 'string' && /^https:\/\/a\.espncdn\.com\//.test(v) ? v : undefined;
const stat = (c: Raw, name: string) =>
  c.statistics?.find((s: Raw) => s.name === name)?.displayValue;
const statPair = (cs: Raw[], name: string): [number, number] | null =>
  cs.every((c) => stat(c, name) !== undefined)
    ? [number(stat(cs[0], name)), number(stat(cs[1], name))]
    : null;
export class EspnProvider implements SportsProvider {
  id = 'espn';
  constructor(private http: ProviderHttp) {}
  getProviderStatus() {
    return this.http.health.espn;
  }
  async getCompetitions(sport: Sport): Promise<Competition[]> {
    if (sport !== 'cricket')
      return (leagues[sport] ?? []).map(([id, name]) => ({ id, name, sport, provider: 'espn' }));
    const raw = z
      .object({
        sports: z.array(
          z.object({
            slug: z.string(),
            leagues: z.array(z.object({ id: z.string(), name: z.string() })),
          }),
        ),
      })
      .parse(
        await this.http.get(
          'https://site.web.api.espn.com/apis/personalized/v2/scoreboard/header?sport=cricket',
          300000,
        ),
      );
    return (raw.sports.find((s) => s.slug === 'cricket')?.leagues ?? [])
      .map((l) => ({ id: l.id, name: clean(l.name), sport, provider: 'espn' as const }))
      .sort(
        (a, b) =>
          Number(/Nepal|India|Premier League|World Cup|Asia Cup/i.test(b.name)) -
          Number(/Nepal|India|Premier League|World Cup|Asia Cup/i.test(a.name)),
      );
  }
  async getMatches(c: Competition, date?: string) {
    const url =
      base +
      paths[c.sport] +
      '/' +
      encodeURIComponent(c.id) +
      '/scoreboard' +
      (date ? '?dates=' + date.replaceAll('-', '') : '');
    return this.normalizeMatchData(await this.http.get(url), c);
  }
  async getMatchDetails(m: Match): Promise<Match> {
    const c: Competition = {
      id: m.competitionId,
      name: m.competition,
      sport: m.sport,
      provider: 'espn',
    };
    if (m.sport !== 'cricket') {
      const matches = await this.getMatches(
        c,
        m.sport === 'tennis' || m.sport === 'f1' ? undefined : m.date.slice(0, 10),
      );
      const found = matches.find((x) => x.id === m.id);
      if (!found) throw new Error('Match no longer in provider feed');
      return found;
    }
    const raw = z
      .object({ header: z.record(z.string(), z.any()) })
      .passthrough()
      .parse(
        await this.http.get(
          base +
            paths[m.sport] +
            '/' +
            encodeURIComponent(m.competitionId) +
            '/summary?event=' +
            encodeURIComponent(m.id),
        ),
      ) as Raw;
    const [result] = this.normalizeMatchData({ events: [raw.header] }, c);
    if (!result) throw new Error('Match details missing');
    result.venue = clean(raw.gameInfo?.venue?.fullName || m.venue);
    if (result.data.kind === 'cricket') {
      const d = result.data;
      d.striker = null;
      const roster = (raw.rosters ?? []).flatMap((team: Raw) => team.roster ?? []);
      const stats = (player: Raw) => {
        const period = (player.linescores ?? []).find((p: Raw) => Number(p.period) === d.innings);
        return (period?.linescores ?? [])
          .flatMap((line: Raw) => line.statistics?.categories ?? [])
          .flatMap((category: Raw) => category.stats ?? []);
      };
      const get = (player: Raw, key: string) =>
        stats(player).find((s: Raw) => s.name === key)?.value;
      const batters = roster
        .filter((p: Raw) => p.active && ['striker', 'non-striker'].includes(p.activeName))
        .sort((a: Raw, b: Raw) =>
          a.activeName === 'striker' ? -1 : b.activeName === 'striker' ? 1 : 0,
        );
      // Only explicit current-player markers are used; old matchcards can lag the score.
      if (result.status === 'live') {
        batters
          .filter((p: Raw) => get(p, 'runs') !== undefined && get(p, 'ballsFaced') !== undefined)
          .slice(0, 2)
          .forEach((p: Raw, i: number) => {
            d.batters[i] = {
              name: clean(p.athlete?.displayName),
              runs: number(get(p, 'runs')),
              balls: number(get(p, 'ballsFaced') ?? get(p, 'balls')),
            };
            if (p.activeName === 'striker') d.striker = i as 0 | 1;
          });
        const bowler = roster.find((p: Raw) => p.active && p.activeName === 'current bowler');
        if (bowler) {
          d.bowler = clean(bowler.athlete?.displayName);
          const wickets = get(bowler, 'wickets'),
            conceded = get(bowler, 'conceded'),
            o = get(bowler, 'overs');
          if (wickets !== undefined && conceded !== undefined)
            d.bowlerFigures = `${wickets}–${conceded}${o !== undefined ? ' (' + o + ')' : ''}`;
        }
      }
    }
    return matchSchema.parse(result);
  }
  normalizeMatchData(value: unknown, c: Competition): Match[] {
    const raw = payload.parse(value);
    const output: Match[] = [];
    for (const e of raw.events) {
      const competitions: Raw[] =
        e.competitions ?? e.groupings?.flatMap((g: Raw) => g.competitions ?? []) ?? [];
      const selected =
        c.sport === 'f1'
          ? [
              competitions.find(
                (x) => x.type?.abbreviation === 'Race' || x.type?.abbreviation === 'R',
              ) ?? competitions.at(-1),
            ]
          : competitions;
      for (const comp of selected) {
        if (!comp) continue;
        const cs: Raw[] = [...(comp.competitors ?? [])].sort((a, b) =>
          a.homeAway === 'home' ? -1 : b.homeAway === 'home' ? 1 : 0,
        );
        if (cs.length < 2) continue;
        const m = createMatch(c.sport);
        const status = comp.status ?? e.status ?? {};
        m.id = String(c.sport === 'tennis' ? comp.id : e.id);
        m.provider = 'espn';
        m.competitionId = c.id;
        m.competition = c.name;
        m.name = clean(e.name);
        m.date = clean(comp.date ?? e.date);
        m.venue = clean(comp.venue?.fullName);
        m.status =
          status.type?.state === 'in'
            ? 'live'
            : status.type?.state === 'post'
              ? 'completed'
              : 'upcoming';
        m.statusText = clean(
          status.summary ?? status.type?.detail ?? status.type?.description ?? 'Scheduled',
        );
        m.teams = cs.slice(0, 2).map((co, i) => {
          const t = co.team ?? co.athlete ?? co;
          let color = String(t.color ?? '').replace('#', '');
          return {
            id: clean(co.id),
            name: clean(t.displayName ?? t.fullName ?? t.name ?? 'Unknown team', 100),
            short: clean(t.abbreviation ?? t.shortName ?? (t.displayName ?? 'T').slice(0, 3), 12),
            color: /^[0-9a-f]{6}$/i.test(color) ? '#' + color : i === 0 ? '#FF681F' : '#1688FF',
            logo: safeLogo(t.logo ?? t.logos?.[0]?.href ?? t.flag?.href),
            score: number(typeof co.score === 'object' ? co.score?.value : co.score),
            ...(co.score !== undefined
              ? {
                  scoreText: clean(
                    typeof co.score === 'object' ? co.score?.displayValue : co.score,
                  ),
                }
              : {}),
          };
        }) as Match['teams'];
        const d = m.data;
        if (d.kind === 'cricket') {
          d.known = cs.slice(0, 2).every((t) => t.linescores?.some((s: Raw) => s.isBatting));
          d.format = clean(comp.class?.eventType ?? 'Cricket');
          d.innings = Math.min(4, Math.max(1, number(status.period, 1)));
          d.maxBalls = d.format === 'T20' ? 120 : d.format === 'ODI' ? 300 : null;
          d.partnership = null;
          cs.slice(0, 2).forEach((t, i) => {
            const lines = (t.linescores ?? []).filter((s: Raw) => s.isBatting);
            const line = lines.at(-1);
            if (line) {
              d.runs[i] = number(line.runs);
              d.wickets[i] = Math.min(10, number(line.wickets));
              try {
                d.balls[i] = parseOvers(String(line.overs ?? 0));
              } catch {
                d.known = false;
              }
              if (line.isCurrent) {
                d.batting = i as 0 | 1;
                d.target = number(line.target) || null;
                const stats = line.statistics?.categories?.flatMap((s: Raw) => s.stats ?? []) ?? [];
                const ballLimit = stats.find((s: Raw) => s.name === 'ballLimit');
                if (ballLimit) d.maxBalls = number(ballLimit.value) || null;
                d.extras = number(stats.find((s: Raw) => s.name === 'extras')?.value);
                const p = line.partnerships?.at(-1);
                if (p?.fowType === 'not out') d.partnership = number(p.runs);
              }
              m.teams[i].score = d.runs[i];
            }
          });
          const target = m.teams[d.batting].scoreText?.match(/target (\d+)/);
          if (!d.target && target) d.target = Number(target[1]);
        } else if (d.kind === 'football') {
          d.seconds = number(status.clock);
          d.running = false;
          d.phase =
            m.status === 'completed'
              ? 'Full time'
              : status.period === 2
                ? 'Second half'
                : 'First half';
          d.possession = statPair(cs, 'possessionPct');
          d.shots = statPair(cs, 'totalShots');
          d.onTarget = statPair(cs, 'shotsOnTarget');
          d.corners = statPair(cs, 'wonCorners');
          for (const detail of comp.details ?? []) {
            const index = cs.findIndex((t) => t.id === detail.team?.id);
            if (index >= 0 && index < 2) {
              if (detail.yellowCard) d.yellow[index]++;
              if (detail.redCard) d.red[index]++;
            }
            m.events.push(
              clean(
                `${detail.clock?.displayValue ?? ''} ${detail.type?.text ?? ''} ${(detail.athletesInvolved ?? []).map((a: Raw) => a.displayName).join(', ')}`,
              ),
            );
          }
        } else if (d.kind === 'basketball') {
          d.quarter = Math.max(1, number(status.period, 1));
          const parts = String(status.displayClock ?? '0:00').split(':');
          d.seconds = number(parts[0]) * 60 + number(parts[1]);
          d.periods = cs
            .slice(0, 2)
            .map((t) => (t.linescores ?? []).map((l: Raw) => number(l.value))) as [
            number[],
            number[],
          ];
          d.leaders = cs
            .flatMap((t) =>
              (t.leaders ?? []).flatMap((l: Raw) =>
                (l.leaders ?? []).map((p: Raw) =>
                  clean(`${p.athlete?.displayName ?? ''} · ${p.displayValue ?? ''}`),
                ),
              ),
            )
            .slice(0, 10);
        } else if (d.kind === 'tennis') {
          d.serving = null;
          d.setScores = cs
            .slice(0, 2)
            .map((t) => (t.linescores ?? []).map((l: Raw) => number(l.value))) as [
            number[],
            number[],
          ];
          d.sets = cs
            .slice(0, 2)
            .map((t) => (t.linescores ?? []).filter((l: Raw) => l.winner).length) as [
            number,
            number,
          ];
          d.games = d.setScores.map((s) => s.at(-1) ?? 0) as [number, number];
          d.points = cs.slice(0, 2).map((t) => clean(t.point ?? '—')) as [string, string];
          m.teams.forEach((t, i) => (t.score = d.sets[i]));
        } else if (d.kind === 'f1') {
          d.period = clean(comp.type?.abbreviation ?? 'Race');
          d.detail = clean(e.name);
          d.standings = cs
            .map((t) => ({
              name: clean(t.athlete?.displayName),
              position: number(t.order),
              value: clean(t.time ?? t.score ?? stat(t, 'time') ?? ''),
            }))
            .sort((a, b) => a.position - b.position)
            .slice(0, 30);
        } else {
          d.period = clean(status.type?.shortDetail ?? '');
          d.clock = clean(status.displayClock ?? '');
          d.detail = clean(
            comp.situation?.downDistanceText ?? comp.situation?.lastPlay?.text ?? '',
          );
        }
        m.events = m.events.slice(-50);
        const valid = matchSchema.safeParse(m);
        if (valid.success) output.push(valid.data);
        else throw new Error('Provider returned invalid match data');
      }
    }
    return output;
  }
}

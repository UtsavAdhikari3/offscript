import type { Cricket, Match } from '../../../shared/schema';
import { ballCode, formatLimit, isTest } from '../../../shared/cricket';
import { parseOvers } from '../../../shared/scoring';

type Raw = Record<string, any>;
type Side = 0 | 1;
const text = (value: unknown) =>
  String(value ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/ ,/g, ',')
    .slice(0, 200);
function integer(value: unknown) {
  return /^\d+$/.test(String(value)) && Number(value) <= 100000 ? Number(value) : undefined;
}
const stats = (line: Raw) =>
  Object.fromEntries(
    (line.statistics?.categories ?? []).flatMap((g: Raw) =>
      (g.stats ?? []).map((s: Raw) => [s.name, s.value]),
    ),
  );
function legalBalls(line: Raw) {
  try {
    return parseOvers(String(line.overs));
  } catch {
    return undefined;
  }
}
function wicket(f: Raw) {
  const runs = integer(f.runsScored),
    balls = integer(f.ballsFaced);
  return text(
    [f.athlete?.displayName, runs, balls != null ? '(' + balls + ')' : '']
      .filter((x) => x !== undefined)
      .join(' ')
      .trim(),
  );
}
export function readCricket(m: Match, d: Cricket, comp: Raw, cs: Raw[], status: Raw) {
  d.striker = null;
  d.known = false;
  d.extrasUnknown = true;
  d.partnership = null;
  d.format = text(comp.class?.eventType || 'Cricket');
  d.innings = integer(status.period) || 1;
  d.matchNumber = text(comp.description);
  d.phase = text(status.type?.description);
  d.session = text(status.session);
  d.superOver = /super over/i.test(d.phase + ' ' + m.statusText);
  d.reduced = comp.reducedOvers === true;
  d.revised = /DLS|D\/L|revised target/i.test(m.statusText);
  d.maxBalls = d.superOver ? 6 : d.reduced ? null : formatLimit(d.format);
  d.cards = [];
  const lines = cs
    .slice(0, 2)
    .flatMap((t, i) =>
      (t.linescores ?? [])
        .filter((l: Raw) => l.isBatting)
        .map((line: Raw) => ({ line, team: i as Side })),
    ) as { line: Raw; team: Side }[];
  lines.sort((a, b) => a.line.period - b.line.period);
  const active =
    lines.find(({ line }) => line.isCurrent) || lines.find(({ line }) => line.period === d.innings);
  d.batting =
    active?.team ??
    (cs.findIndex((c) => String(c.id) === String(status.battingTeamId)) === 1 ? 1 : 0);
  for (const { line, team } of lines) {
    const s = stats(line);
    const balls = integer(s.balls) ?? legalBalls(line),
      runs = integer(line.runs),
      wickets = integer(line.wickets),
      innings = integer(line.period);
    if (balls == null || runs == null || wickets == null || wickets > 10 || !innings) continue;
    const extras = integer(s.extras);
    const declared = /declar/i.test(line.description);
    const followOn = Number(line.followOn) === 1;
    const fall = (line.fow ?? [])
      .filter((f: Raw) => f.fowType === 'out')
      .map((f: Raw) => text(f.runs + '/' + f.wicketNumber + ' ' + wicket(f)));
    const partnerships = (line.partnerships ?? [])
      .map((p: Raw) => integer(p.runs))
      .filter((v: unknown) => v != null);
    d.cards.push({
      innings,
      team,
      balls,
      runs,
      wickets,
      declared,
      followOn,
      extras,
      fall,
      partnerships,
    });
    d.runs[team] = m.teams[team].score = runs;
    d.wickets[team] = wickets;
    d.balls[team] = balls;
    if (line !== active?.line) continue;
    d.innings = innings;
    d.known = true;
    d.declared = declared;
    d.followOn = followOn;
    const score = m.teams[team].scoreText ?? '';
    d.target =
      integer(line.target) ||
      integer(s.target) ||
      integer(score.match(/target (\d+)/i)?.[1]) ||
      null;
    const limit = score.match(/\/([\d.]+) ov/i)?.[1];
    if (!isTest(d))
      d.maxBalls =
        integer(s.ballLimit) || (limit ? legalBalls({ overs: limit }) : undefined) || d.maxBalls;
    if (extras != null) {
      d.extras = extras;
      d.extrasUnknown = false;
    }
    if (isTest(d) && innings > 1 && /^-?\d+$/.test(s.lead)) d.lead = Number(s.lead);
    if (balls && Number(s.runRate) >= 0 && s.runRate !== '') d.crr = Number(s.runRate);
    if (d.target && Number(s.requiredRunRate) > 0) d.rrr = Number(s.requiredRunRate);
    const p = line.partnerships?.at(-1);
    if (
      m.status === 'live' &&
      p &&
      p.fowType !== 'out' &&
      p.end?.runs === runs &&
      p.end?.wickets === wickets &&
      wickets < 10
    )
      d.partnership = integer(p.runs) ?? null;
    d.lastWicket = fall.at(-1);
  }
  if (!d.known && m.status === 'completed' && lines.length)
    throw Error('Missing final innings totals');
}
export function enrichCricket(raw: Raw, m: Match, d: Cricket) {
  const comp = raw.header.competitions[0];
  d.toss = text(raw.notes?.find((n: Raw) => n.type === 'toss')?.text);
  const roster = m.teams.map(
    (t) => (raw.rosters ?? []).find((r: Raw) => String(r.team?.id) === t.id)?.roster ?? [],
  ) as Raw[][];
  d.xi = roster.map((players) => {
    const starters = players
      .filter((p) => p.starter)
      .map((p) => text(p.athlete?.displayName))
      .filter(Boolean);
    return starters.length === 11 ? starters : [];
  }) as Cricket['xi'];
  for (const card of d.cards ?? []) {
    card.batting = [];
    card.bowling = [];
    roster.forEach((players, i) => {
      for (const player of players) {
        const period = (player.linescores ?? []).find(
          (l: Raw) => Number(l.period) === card.innings,
        );
        if (!period) continue;
        const s = Object.assign({}, ...(period.linescores ?? []).map(stats));
        const name = text(player.athlete?.displayName);
        const current =
          m.status === 'live' && d.known && card.innings === d.innings && player.active;
        const runs = integer(s.runs),
          balls = integer(s.ballsFaced);
        if (i === card.team && runs != null && balls != null) {
          const b = { name, runs, balls, fours: integer(s.fours), sixes: integer(s.sixes) };
          if (Number(s.batted)) card.batting!.push({ ...b, dismissal: text(s.dismissalCard) });
          if (current && ['striker', 'non-striker'].includes(player.activeName)) {
            const slot = player.activeName === 'striker' ? 0 : 1;
            d.batters[slot] = b;
            if (!slot) d.striker = 0;
          }
        } else if (i !== card.team) {
          const b = {
            balls: integer(s.balls),
            maidens: integer(s.maidens),
            conceded: integer(s.conceded),
            wickets: integer(s.wickets),
          };
          if (Number(s.bowled)) card.bowling!.push({ name, ...b });
          if (current && player.activeName === 'current bowler') {
            d.bowler = name;
            d.bowling = b;
          }
        }
      }
    });
  }
  // Some summaries contain stale matchcards. Only use a window that ends at the header score.
  const plays = (Object.values(comp.commentaries ?? {}) as Raw[])
    .filter(
      (p) => Number(p.period) === d.innings && p.innings && p.over && integer(p.scoreValue) != null,
    )
    .sort((a, b) => a.sequence - b.sequence)
    .slice(-24);
  const last = plays.at(-1);
  if (
    !last ||
    !d.known ||
    last.innings.balls !== d.balls[d.batting] ||
    last.innings.runs !== d.runs[d.batting]
  )
    return;
  d.deliveryId = text(last.id);
  d.overRuns = integer(last.over.runs);
  d.recent = plays.map((p) =>
    ballCode(
      Number(p.scoreValue),
      p.innings.wides > 0,
      p.innings.noBalls > 0,
      p.innings.legByes ? 'Lb' : p.innings.byes ? 'B' : '',
      p.dismissal?.dismissal === true,
    ),
  );
  if (isTest(d)) {
    const { day, session } = last.innings;
    if (day > 0) d.session = 'Day ' + day + (session > 0 ? ' · Session ' + session : '');
  }
}

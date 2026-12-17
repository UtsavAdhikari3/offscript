import type { Action, Cricket, Match } from './schema';

export const isTest = (d: Cricket) => /test|first[ -]class/i.test(d.format) && !d.superOver;
export const formatLimit = (format: string) =>
  /t10/i.test(format)
    ? 60
    : /t20/i.test(format)
      ? 120
      : /odi|one[ -]day/i.test(format)
        ? 300
        : null;
export const strikeRate = (runs: number, balls: number) =>
  balls > 0 ? ((runs * 100) / balls).toFixed(2) : '—';
export const rate = (runs: number, balls: number) =>
  balls > 0 ? ((runs * 6) / balls).toFixed(2) : '—';
export function chase(d: Cricket) {
  const t = d.batting;
  const left =
    d.known && !isTest(d) && d.maxBalls != null ? Math.max(0, d.maxBalls - d.balls[t]) : null;
  const need =
    d.known && d.target != null && (!isTest(d) || d.innings === 4)
      ? Math.max(0, d.target - d.runs[t])
      : null;
  return {
    left,
    need,
    required: need != null && left ? (d.rrr?.toFixed(2) ?? rate(need, left)) : '—',
  };
}
export const newBatter = (name = '') => ({ name, balls: 0, runs: 0, fours: 0, sixes: 0 });
export const inningsDone = (d: Cricket) =>
  d.declared ||
  d.wickets[d.batting] >= (d.superOver ? 2 : 10) ||
  chase(d).left === 0 ||
  chase(d).need === 0;
export function ballCode(runs: number, wide = false, noBall = false, bye = '', wicket = false) {
  const penalty = wide ? 'Wd' : noBall ? 'Nb' : '';
  const extra = runs - (penalty ? 1 : 0);
  const code = [penalty, extra > 0 ? bye + extra : '', wicket ? 'W' : ''].filter(Boolean).join('+');
  return code || '0';
}
export function deliveryOvers(d: Cricket) {
  // Walk backwards from the actual legal count. An illegal delivery on 6.0 belongs to over 7.
  let balls = d.balls[d.batting];
  const groups = new Map<number, string[]>();
  for (const token of d.recent.slice().reverse()) {
    if (!token.trim()) continue;
    if (!/wd|nb/i.test(token)) balls--;
    if (balls < 0) break;
    const over = Math.floor(balls / 6) + 1;
    if (!groups.has(over)) groups.set(over, []);
    groups.get(over)!.unshift(token);
  }
  const [
    [number, current = []] = [Math.floor(d.balls[d.batting] / 6) + 1, []],
    [, previous = []] = [],
  ] = groups;
  const legal = current.filter((x) => !/wd|nb/i.test(x)).length;
  const complete =
    current.length > 0 &&
    legal === (d.balls[d.batting] % 6 || (/wd|nb/i.test(current.at(-1)!) ? 0 : 6)) &&
    (d.recent.length < 24 || groups.size > 1);
  const runs =
    complete &&
    current.every((x) => /^(?:(?:Wd|Nb)(?:\+)?|(?:Lb|B))?(?:Lb|B)?\d?(?:\+?W)?$/i.test(x))
      ? current.reduce(
          (total, x) => total + (/wd|nb/i.test(x) ? 1 : 0) + Number(x.match(/\d+/)?.[0] ?? 0),
          0,
        )
      : undefined;
  return { number, current, previous, runs: d.overRuns ?? runs };
}
export function startInnings(m: Match, d: Cricket, a: Extract<Action, { type: 'innings' }>) {
  const t = d.batting;
  if (!d.known) throw Error('Confirm the current innings totals first.');
  const cards = (d.cards ?? []).filter((c) => c.innings < d.innings);
  cards.push({
    team: t,
    innings: d.innings,
    runs: d.runs[t],
    wickets: d.wickets[t],
    balls: d.balls[t],
    declared: a.declared,
    followOn: d.followOn,
    extras: d.extrasUnknown ? undefined : d.extras,
  });
  d.cards = cards;
  d.innings++;
  d.batting = a.batting;
  d.runs[a.batting] = d.balls[a.batting] = d.wickets[a.batting] = 0;
  d.superOver = a.superOver;
  d.followOn = a.followOn;
  d.maxBalls = a.superOver ? 6 : isTest(d) ? null : a.maxBalls;
  d.target = a.target;
  d.batters = [newBatter(), newBatter()];
  d.striker = 0;
  d.bowler = d.bowlerFigures = '';
  d.bowling = undefined;
  d.nextBowler = false;
  d.recent = [];
  d.deliveryId = d.lastWicket = d.powerplay = d.phase = undefined;
  d.lead = d.crr = d.rrr = d.overRuns = d.overConceded = undefined;
  d.extras = d.partnership = 0;
  d.extrasUnknown = d.declared = d.revised = false;
  d.reduced = d.maxBalls != null && !d.superOver && d.maxBalls !== formatLimit(d.format);
  m.status = 'live';
  m.events = [];
  m.statusText = m.teams[a.batting].name + ' batting';
  m.teams[a.batting].score = 0;
  delete m.teams[a.batting].scoreText;
}
export function scoreBall(m: Match, d: Cricket, a: Extract<Action, { type: 'ball' }>) {
  if (!d.known) throw Error('Confirm the batting team and totals in Edit details first.');
  if (d.striker === null) throw Error('Choose the striker in Edit details before scoring');
  if (m.status === 'completed' || inningsDone(d))
    throw Error('Innings complete. Start the next innings before scoring.');
  if (d.nextBowler)
    throw Error('Enter the new bowler in Edit details, or clear the name if unknown.');
  const t = d.batting,
    o = a.outcome,
    wide = o === 'Wd',
    nb = o === 'Nb',
    wicket = o === 'W',
    legal = !wide && !nb;
  const bye = o === 'B' || o === 'Lb';
  if (bye && !a.additional) throw Error('Enter the number of byes or leg byes.');
  if (nb && a.additional && !a.source) throw Error('Select the source of the no-ball runs.');
  if (wicket && d.bowler && a.credited == null)
    throw Error('Confirm whether to credit the bowler.');
  if (
    wicket &&
    a.credited &&
    (a.additional || (a.dismissed !== undefined && a.dismissed !== d.striker))
  )
    throw Error('Check the dismissal and bowler credit. Use Edit details for unusual dismissals.');
  const otherRuns = wide || nb || bye || wicket ? (a.additional ?? 0) : Number(o);
  const offBat = !wide && !bye && (!a.source || a.source === 'bat');
  const bat = offBat ? otherRuns : 0;
  const runs = otherRuns + (legal ? 0 : 1);
  const charged = wide ? runs : bat + (nb ? 1 : 0);
  const code = ballCode(
    runs,
    wide,
    nb,
    bye ? o : a.source === 'byes' ? 'B' : a.source === 'leg byes' ? 'Lb' : '',
    wicket,
  );
  const striker = d.batters[d.striker];
  const startOver = d.balls[t] % 6 === 0 && !/wd|nb/i.test(d.recent.at(-1) ?? '');
  if (startOver) {
    d.overConceded = 0;
    d.overRuns = 0;
  }
  if (d.overRuns != null) d.overRuns += runs;
  if (d.overConceded != null) d.overConceded += charged;
  d.runs[t] += runs;
  d.extras += runs - bat;
  if (legal) d.balls[t]++;
  if (!wide) striker.balls++;
  striker.runs += bat;
  if (bat === 4 && striker.fours != null) striker.fours++;
  if (bat === 6 && striker.sixes != null) striker.sixes++;
  const end = legal && d.balls[t] % 6 === 0;
  if (d.bowling) {
    const b = d.bowling;
    if (b.balls != null && legal) b.balls++;
    if (b.conceded != null) b.conceded += charged;
    if (b.wickets != null && wicket && a.credited) b.wickets++;
    if (end && b.maidens != null) {
      if (d.overConceded === 0) b.maidens++;
      else if (d.overConceded == null) b.maidens = undefined;
    }
  }
  d.bowlerFigures = '';
  if (wicket) {
    const out = a.dismissed ?? d.striker;
    d.wickets[t]++;
    const player = d.batters[out];
    d.lastWicket = player.name
      ? player.name + ' ' + player.runs + ' (' + player.balls + ')'
      : d.runs[t] + '/' + d.wickets[t];
    d.batters[out] = newBatter(a.incoming);
    d.partnership = 0;
  } else if (d.partnership !== null) d.partnership += runs;
  if ((otherRuns % 2 === 1) !== end) d.striker = d.striker === 0 ? 1 : 0;
  d.recent = [...d.recent.filter(Boolean), code].slice(-24);
  d.deliveryId = [d.innings, d.balls[t], d.runs[t], d.wickets[t], code].join('-');
  d.crr = d.rrr = undefined;
  if (d.lead != null) d.lead += runs;
  d.cards = d.cards?.filter((c) => c.innings < d.innings);
  m.teams[t].score = d.runs[t];
  delete m.teams[t].scoreText;
  m.status = 'live';
  d.phase = inningsDone(d) ? 'Innings complete' : '';
  m.statusText = chase(d).need === 0 ? 'Target reached' : d.phase || m.teams[t].name + ' batting';
  d.nextBowler = end && !d.phase && !!d.bowler;
}

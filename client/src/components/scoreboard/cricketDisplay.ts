import type { Cricket, Match, Settings } from '../../../../shared/schema';
import { chase, isTest, rate } from '../../../../shared/cricket';
import { overs } from '../../../../shared/scoring';

export const cameraFrames: Record<Settings['cameras'], number[][]> = {
  dual: [
    [64, 275, 560, 315],
    [1296, 275, 560, 315],
  ],
  large: [
    [256, 248, 640, 360],
    [1024, 248, 640, 360],
  ],
  single: [[640, 248, 640, 360]],
  none: [],
};
export function phase(m: Match, d: Cricket) {
  const special = (d.phase + ' ' + m.statusText).match(
    /abandoned|no result|stumps|lunch|tea\b|drinks|rain(?: delay)?|interrupted|suspended|innings (?:break|complete)|delayed|bad light/i,
  );
  if (m.status === 'completed')
    return /abandoned|no result/i.test(m.statusText) ? (special?.[0] ?? 'Final') : 'Final';
  if (special) return special[0];
  return m.status;
}
export function scoreText(m: Match, d: Cricket, i: number) {
  if (m.status === 'upcoming' && !d.known) return 'Yet to bat';
  if (!d.known) return m.teams[i].scoreText?.split(' (')[0] || '—';
  if (
    i !== d.batting &&
    !d.cards?.some((c) => c.team === i) &&
    !d.runs[i] &&
    !d.balls[i] &&
    !d.wickets[i]
  )
    return 'Yet to bat';
  if (m.status === 'upcoming' && !d.runs[i] && !d.balls[i]) return 'Yet to bat';
  const declared =
    i === d.batting ? d.declared : d.cards?.filter((c) => c.team === i).at(-1)?.declared;
  return d.runs[i] + '/' + d.wickets[i] + (declared ? 'd' : '');
}
const outcomes = new Map([
  ['0', ['Dot ball', '#374458']],
  ['1', ['Single', '#64758c']],
  ['2', ['Two runs', '#ffbf37']],
  ['3', ['Three runs', '#ffbf37']],
  ['4', ['Four', '#167dff']],
  ['6', ['Six', '#00c987']],
]);
export function ballStyle(code: string) {
  if (/(^|\+)W$/i.test(code)) return ['Wicket', '#ff384d'];
  if (/wd/i.test(code)) return ['Wide', '#9653e7'];
  if (/nb/i.test(code)) return ['No ball', '#ff792e'];
  if (/lb/i.test(code)) return ['Leg bye', '#996de7'];
  if (/b/i.test(code)) return ['Bye', '#996de7'];
  return outcomes.get(code) ?? ['Last ball', '#465877'];
}
export function stats(m: Match, d: Cricket) {
  const t = d.batting,
    { need, left, required } = chase(d);
  const fields: [string, string | number][] = [];
  function put(label: string, value?: string | number | null) {
    if (value !== undefined && value !== null && value !== '') fields.push([label, value]);
  }
  if (d.known && m.status !== 'upcoming') {
    put('CRR', d.balls[t] ? (d.crr?.toFixed(2) ?? rate(d.runs[t], d.balls[t])) : '—');
    if (isTest(d)) {
      put('Play', d.session);
      if (d.innings > 1 && m.status !== 'completed') {
        let lead = d.lead;
        const past = d.cards?.filter((c) => c.innings < d.innings);
        if (lead == null && past?.length === d.innings - 1)
          lead = past.reduce((n, c) => n + (c.team === t ? 1 : -1) * c.runs, d.runs[t]);
        if (lead != null) put(lead < 0 ? 'Trail' : 'Lead', Math.abs(lead));
      }
      if (d.followOn) put('Innings', 'Follow-on');
    }
    if (need != null) {
      put(d.revised ? 'DLS target' : 'Target', d.target);
      if (m.status !== 'completed') {
        put('Need', need);
        if (!isTest(d)) {
          put('Balls left', left);
          put('RRR', required);
        }
      }
    } else if (!isTest(d) && m.status !== 'completed') put('Balls left', left);
    if (m.status !== 'completed') put('Partnership', d.partnership);
    put('Powerplay', d.powerplay);
    if (!d.extrasUnknown) put('Extras', d.extras);
    put('Last wicket', d.lastWicket);
  }
  put('Toss', d.toss);
  if (fields.length < 3) put('Match', m.statusText);
  return fields.slice(0, 7);
}
export function context(m: Match, d: Cricket) {
  if (m.status === 'completed') return m.venue || m.competition;
  if (!d.known) return m.statusText;
  if (isTest(d) && d.cards?.length)
    return d.cards
      .map((c) => m.teams[c.team].short + ' ' + c.runs + '/' + c.wickets + (c.declared ? 'd' : ''))
      .join('   •   ');
  const { need, left } = chase(d);
  if (
    need != null &&
    need > 0 &&
    left != null &&
    left > 0 &&
    d.wickets[d.batting] < (d.superOver ? 2 : 10)
  )
    return 'Need ' + need + ' from ' + left + ' balls';
  return d.toss || (d.lastWicket && 'Last wicket · ' + d.lastWicket) || m.statusText;
}
export function oversText(d: Cricket, i: number) {
  const max =
    i === d.batting && !isTest(d) && d.maxBalls ? '/' + overs(d.maxBalls).replace(/\.0$/, '') : '';
  return overs(d.balls[i]) + max + ' OV';
}
export function highlight(previous: Match | null, m: Match) {
  const d = m.data,
    old = previous?.data;
  if (d.kind !== 'cricket' || old?.kind !== 'cricket' || previous?.id !== m.id || !d.known) return;
  if (
    m.status === 'completed' &&
    previous.status !== 'completed' &&
    /\b(?:won|wins?)\b/i.test(m.statusText)
  )
    return 'Match won';
  if (
    d.innings > old.innings ||
    (/innings (complete|break)/i.test(d.phase + ' ' + m.statusText) &&
      !/innings (complete|break)/i.test(old.phase + ' ' + previous.statusText))
  )
    return 'Innings complete';
  const t = d.batting;
  if (
    d.innings !== old.innings ||
    t !== old.batting ||
    d.balls[t] < old.balls[t] ||
    d.runs[t] < old.runs[t] ||
    d.wickets[t] < old.wickets[t]
  )
    return;
  for (const b of d.batters) {
    const before = b.name && old.batters.find((o) => o.name === b.name);
    if (!before) continue;
    if (before.runs < 100 && b.runs >= 100) return 'Century';
    if (before.runs < 50 && b.runs >= 50) return 'Fifty';
  }
  if (
    d.bowler &&
    d.bowler === old.bowler &&
    (old.bowling?.wickets ?? 10) < 5 &&
    (d.bowling?.wickets ?? 0) >= 5
  )
    return 'Five-wicket haul';
  if (
    !d.deliveryId ||
    d.deliveryId === old.deliveryId ||
    (d.balls[t] === old.balls[t] && d.runs[t] === old.runs[t] && d.wickets[t] === old.wickets[t])
  )
    return;
  const code = d.recent.at(-1);
  if (code) return ballStyle(code)[0];
}

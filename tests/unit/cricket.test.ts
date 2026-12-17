import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ProviderHttp } from '../../server/src/providers/http';
import { EspnProvider } from '../../server/src/providers/espn';
import { chase, deliveryOvers, formatLimit, rate, strikeRate } from '../../shared/cricket';
import { applyAction, createMatch, overs, parseOvers } from '../../shared/scoring';
import { defaultSettings, settingsSchema, type Match, type Action } from '../../shared/schema';
import {
  highlight,
  scoreText,
  phase,
  stats,
} from '../../client/src/components/scoreboard/cricketDisplay';

function data(m: Match) {
  if (m.data.kind !== 'cricket') throw Error();
  return m.data;
}
const ball = (m: Match, outcome: Extract<Action, { type: 'ball' }>['outcome'], extra = {}) =>
  applyAction(m, { type: 'ball', outcome, ...extra });
function sample(key: string) {
  return JSON.parse(readFileSync('docs/provider-samples/cricket-' + key + '.json', 'utf8'));
}
function summary(raw: ReturnType<typeof sample>, source = createMatch('cricket')) {
  const p = new EspnProvider(new ProviderHttp(async () => new Response(JSON.stringify(raw))));
  return p.getMatchDetails({ ...source, id: raw.header.id });
}
describe('ESPN recorded summaries', () => {
  it('includes verified active players, extras, recent balls and only explicit XIs', async () => {
    const m = await summary(sample('t20-excerpt')),
      d = data(m);
    expect(d.striker).toBe(0);
    expect(d.batting).toBe(1);
    expect(d.batters[0]).toMatchObject({
      name: 'Marnus Labuschagne',
      sixes: 1,
      runs: 15,
      balls: 11,
    });
    expect(d.bowling).toEqual({ balls: 12, maidens: 0, conceded: 17, wickets: 1 });
    expect(d.partnership).toBe(31);
    expect(d.xi?.map((x) => x.length)).toEqual([11, 0]);
    expect(d.toss).toContain('elected to field');
    expect(d.cards?.[0].batting?.length).toBeGreaterThan(0);
    expect(d.cards?.[1].fall).toHaveLength(4);
    expect(d.extras).toBe(11);
    expect(chase(d)).toEqual({ need: 78, left: 60, required: '7.80' });
    expect(deliveryOvers(d).previous).toHaveLength(7);
    expect(deliveryOvers(d).runs).toBe(12);
  });
  it('uses final ODI figures and combined deliveries without promoting residual current players', async () => {
    const m = await summary(sample('odi-excerpt')),
      d = data(m);
    expect([d.format, d.maxBalls, d.target, m.status]).toEqual(['ODI', 300, 270, 'completed']);
    expect(d.bowler).toBe('');
    expect(d.recent).toContain('Lb1');
    expect(deliveryOvers(d).previous).toHaveLength(7);
    expect(stats(m, d).map((x) => x[0])).not.toContain('RRR');
    expect(data(await summary(sample('19990-summary'))).recent.at(-1)).toBe('1+W');
  });
  it('supports first-innings Test stumps and four innings without limited-overs projections', async () => {
    const m = await summary(sample('test-excerpt')),
      d = data(m);
    expect(phase(m, d)).toBe('Stumps');
    expect(d.session).toBe('Day 1 · Session 3');
    expect(d.known).toBe(true);
    expect(scoreText(m, d, 0)).toBe('Yet to bat');
    expect(d.balls[1]).toBe(516);
    const final = await summary(sample('1561011-summary')),
      f = data(final);
    expect(f.cards?.map((x) => x.runs)).toEqual([248, 115, 206, 217]);
    expect(f.lead).toBe(-122);
    expect(stats(final, f).map((x) => x[0])).not.toContain('Balls left');
  });
  it('rejects regressing live snapshots and suppresses missing or stale details', async () => {
    const raw = sample('t20-excerpt');
    const live = await summary(raw);
    delete raw.rosters;
    delete raw.header.competitions[0].commentaries;
    const d = data(await summary(raw, live));
    expect(d.striker).toBeNull();
    expect(d.recent).toEqual([]);
    raw.header.competitions[0].competitors[1].linescores = [];
    await expect(summary(raw, live)).rejects.toThrow('Incomplete');
  });
});
describe('operator scoring', () => {
  it('keeps the last bowler figures through the end of a maiden and requests a change', () => {
    let m = createMatch('cricket');
    data(m).bowler = 'Bowler';
    data(m).bowling = { balls: 0, maidens: 0, conceded: 0, wickets: 0 };
    for (let i = 0; i < 6; i++) m = ball(m, '0');
    expect(data(m).bowling).toMatchObject({ balls: 6, maidens: 1 });
    expect(() => ball(m, '0')).toThrow('new bowler');
  });
  it('rounds rates only at display and handles revised limits, Test and zero denominators', () => {
    expect(parseOvers('29.1')).toBe(175);
    expect(parseOvers('29.5')).toBe(179);
    expect(overs(180)).toBe('30.0');
    expect(strikeRate(24, 20)).toBe('120.00');
    expect(strikeRate(0, 0)).toBe('—');
    expect(rate(61, 49)).toBe('7.47');
    expect(rate(17, 0)).toBe('—');
    expect(formatLimit('T10')).toBe(60);
    const m = createMatch('cricket'),
      d = data(m);
    Object.assign(d, { target: 89, revised: true, maxBalls: 60 });
    d.runs[0] = 81;
    d.balls[0] = 57;
    expect(chase(d)).toEqual({ left: 3, need: 8, required: '16.00' });
    d.format = 'Test';
    expect(chase(d)).toEqual({ left: null, need: null, required: '—' });
  });
  it('keeps illegal balls in their over and charges byes, boundaries and wides correctly', () => {
    let m = createMatch('cricket');
    data(m).bowling = { maidens: 0, wickets: 0, balls: 0, conceded: 0 };
    m = ball(m, 'Nb', { additional: 4, source: 'bat' });
    m = ball(m, 'B', { additional: 1 });
    m = ball(m, 'Lb', { additional: 2 });
    m = ball(m, 'Wd', { additional: 1 });
    expect(data(m).batters[0]).toMatchObject({ runs: 4, balls: 2, fours: 1 });
    expect(data(m).bowling).toMatchObject({ conceded: 7, balls: 2 });
    expect(data(m).striker).toBe(0);
    expect(data(m).extras).toBe(6);
    for (let i = 0; i < 4; i++) m = ball(m, '0');
    expect(deliveryOvers(data(m))).toMatchObject({ number: 1, runs: 10 });
    m = ball(m, 'Wd');
    expect(deliveryOvers(data(m))).toMatchObject({ number: 2, current: ['Wd'], runs: 1 });
    expect(deliveryOvers(data(m)).previous).toHaveLength(8);
    expect(() => ball(m, 'B')).toThrow();
  });
  it('allows non-striker run outs and archives innings on a follow-on or a super over', () => {
    let m = createMatch('cricket');
    data(m).format = 'Test';
    data(m).maxBalls = null;
    data(m).bowler = 'Bowler';
    data(m).bowling = { wickets: 0, balls: 0, conceded: 0 };
    expect(() => ball(m, 'W')).toThrow('credit');
    m = ball(m, 'W', { dismissed: 1, credited: false, additional: 1, incoming: 'Next' });
    expect(data(m).batters[1].name).toBe('Next');
    expect(data(m).bowling?.wickets).toBe(0);
    const next = {
      type: 'innings',
      batting: 1,
      target: null,
      maxBalls: null,
      declared: true,
      followOn: false,
      superOver: false,
    } as const;
    m = applyAction(m, next);
    m = ball(m, '6');
    m = applyAction(m, { ...next, followOn: true, declared: false });
    expect(data(m).cards?.[0].declared).toBe(true);
    expect(data(m).cards?.[1].runs).toBe(6);
    expect(data(m).runs[1]).toBe(0);
    expect(data(m).batting).toBe(1);
    m = applyAction(m, { ...next, batting: 0, superOver: true, declared: false });
    expect(data(m).maxBalls).toBe(6);
    m = ball(ball(m, 'W'), 'W');
    expect(() => ball(m, '1')).toThrow('Innings complete');
  });
  it('only announces new, evidenced events and restores old settings', () => {
    const m = createMatch('cricket');
    data(m).batters[0].name = 'Striker';
    data(m).batters[0].runs = 48;
    const four = ball(m, '4');
    expect(highlight(m, four)).toBe('Fifty');
    expect(highlight(null, four)).toBeUndefined();
    expect(highlight(four, structuredClone(four))).toBeUndefined();
    expect(highlight(four, ball(four, '6'))).toBe('Six');
    data(four).batters[0].runs = 98;
    expect(highlight(four, ball(four, '4'))).toBe('Century');
    data(four).bowling = { wickets: 4 };
    data(four).bowler = 'Bowler';
    expect(highlight(four, ball(four, 'W', { credited: true }))).toBe('Five-wicket haul');
    expect(
      highlight(four, { ...four, status: 'completed', statusText: 'Home won by an innings' }),
    ).toBe('Match won');
    expect(settingsSchema.parse({ ...defaultSettings, cameras: undefined }).cameras).toBe('dual');
  });
});

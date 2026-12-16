import { describe, it, expect } from 'vitest';
import {
  applyAction,
  createMatch,
  overs,
  parseOvers,
  rate,
  clockSeconds,
} from '../../shared/scoring';
describe('cricket legal deliveries', () => {
  it('represents overs without floating point arithmetic', () => {
    expect(overs(119)).toBe('19.5');
    expect(overs(120)).toBe('20.0');
    expect(parseOvers('19.5')).toBe(119);
    expect(() => parseOvers('4.6')).toThrow();
    expect(rate(120, 90)).toBe('8.00');
  });
  it('does not count wides or no-balls as legal balls', () => {
    let m = createMatch('cricket');
    m = applyAction(m, { type: 'ball', outcome: 'Wd' });
    m = applyAction(m, { type: 'ball', outcome: 'Nb' });
    expect(m.data.kind === 'cricket' && m.data.balls[0]).toBe(0);
    expect(m.data.kind === 'cricket' && m.data.runs[0]).toBe(2);
    expect(m.data.kind === 'cricket' && m.data.extras).toBe(2);
  });
  it('rolls the over and changes striker', () => {
    let m = createMatch('cricket');
    for (let i = 0; i < 6; i++) m = applyAction(m, { type: 'ball', outcome: '0' });
    if (m.data.kind !== 'cricket') throw Error();
    expect(overs(m.data.balls[0])).toBe('1.0');
    expect(m.data.striker).toBe(1);
    expect(m.data.batters[0].balls).toBe(6);
  });
  it('handles boundaries, wickets and innings limits', () => {
    let m = createMatch('cricket');
    m = applyAction(m, { type: 'ball', outcome: '4' });
    m = applyAction(m, { type: 'ball', outcome: 'W' });
    if (m.data.kind !== 'cricket') throw Error();
    expect(m.data.runs[0]).toBe(4);
    expect(m.data.wickets[0]).toBe(1);
    expect(m.data.balls[0]).toBe(2);
    m.data.wickets[0] = 10;
    expect(() => applyAction(m, { type: 'ball', outcome: '1' })).toThrow('Innings complete');
  });
});
describe('other manual sports', () => {
  it('increments football goals, prevents negative scores and preserves source', () => {
    const m = createMatch('football');
    const next = applyAction(m, { type: 'score', team: 0, amount: 1 });
    expect(next.teams[0].score).toBe(1);
    expect(m.teams[0].score).toBe(0);
    expect(applyAction(m, { type: 'score', team: 0, amount: -1 }).teams[0].score).toBe(0);
  });
  it('tracks basketball periods and clocks', () => {
    const m = applyAction(createMatch('basketball'), { type: 'score', team: 1, amount: 3 });
    expect(m.data.kind === 'basketball' && m.data.periods[1][0]).toBe(3);
    expect(clockSeconds({ seconds: 30, running: true, clockAt: 1000 }, true, 11000)).toBe(20);
    expect(clockSeconds({ seconds: 30, running: true, clockAt: 1000 }, false, 11000)).toBe(40);
  });
  it('validates incompatible operations', () =>
    expect(() => applyAction(createMatch('tennis'), { type: 'ball', outcome: '4' })).toThrow());
});

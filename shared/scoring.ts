import { type Action, type Match, type Sport, matchSchema } from './schema';
export const overs = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;
export function parseOvers(value: string): number {
  if (!/^\d+(\.[0-5])?$/.test(value))
    throw new Error('Overs must be whole overs plus 0–5 legal balls');
  const [o, b = '0'] = value.split('.');
  return Number(o) * 6 + Number(b);
}
export const rate = (runs: number, balls: number) =>
  balls > 0 ? ((runs * 6) / balls).toFixed(2) : '—';
export function clockSeconds(
  data: { seconds: number; running: boolean; clockAt: number },
  countdown = false,
  now = Date.now(),
) {
  return Math.max(
    0,
    data.seconds +
      (data.running ? Math.floor((now - data.clockAt) / 1000) * (countdown ? -1 : 1) : 0),
  );
}
export const clockText = (s: number) =>
  `${Math.floor(s / 60)
    .toString()
    .padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
export function createMatch(sport: Sport, demo = false): Match {
  const now = Date.now();
  const teams: [Match['teams'][0], Match['teams'][0]] = [
    {
      id: 'home',
      name: demo ? 'Nepal' : 'Home team',
      short: demo ? 'NEP' : 'HOM',
      color: '#FF681F',
      score: 0,
    },
    {
      id: 'away',
      name: demo ? 'India' : 'Away team',
      short: demo ? 'IND' : 'AWY',
      color: '#1688FF',
      score: 0,
    },
  ];
  let data: Match['data'];
  switch (sport) {
    case 'cricket':
      data = {
        kind: sport,
        format: 'T20',
        innings: 1,
        batting: 0,
        runs: [0, 0],
        wickets: [0, 0],
        balls: [0, 0],
        maxBalls: 120,
        target: null,
        batters: [
          { name: '', runs: 0, balls: 0 },
          { name: '', runs: 0, balls: 0 },
        ],
        striker: 0,
        bowler: '',
        bowlerFigures: '',
        extras: 0,
        recent: [],
        partnership: 0,
        known: true,
      };
      break;
    case 'football':
      data = {
        kind: sport,
        seconds: 0,
        running: false,
        clockAt: now,
        phase: 'First half',
        yellow: [0, 0],
        red: [0, 0],
        possession: null,
        shots: null,
        onTarget: null,
        corners: null,
      };
      break;
    case 'basketball':
      data = {
        kind: sport,
        quarter: 1,
        seconds: 720,
        running: false,
        clockAt: now,
        periods: [[], []],
        leaders: [],
      };
      break;
    case 'tennis':
      data = {
        kind: sport,
        points: ['0', '0'],
        games: [0, 0],
        sets: [0, 0],
        setScores: [[], []],
        serving: 0,
        tiebreak: false,
        duration: '',
      };
      break;
    default:
      data = {
        kind: sport,
        period: sport === 'baseball' ? 'Top 1' : sport === 'f1' ? 'Race' : 'Period 1',
        clock: '',
        detail: '',
        standings: [],
      };
  }
  const m: Match = {
    id: `${demo ? 'demo' : 'manual'}-${now}`,
    provider: demo ? 'demo' : 'manual',
    competitionId: 'manual',
    competition: demo ? 'OffScript demo • Sample match' : 'Custom competition',
    sport,
    name: `${teams[0].name} vs ${teams[1].name}`,
    date: new Date(now).toISOString(),
    status: 'upcoming',
    statusText: 'Ready to begin',
    venue: '',
    teams,
    data,
    events: [],
    updatedAt: now,
    demo,
  };
  if (demo && m.data.kind === 'cricket') {
    m.data.runs = [142, 0];
    m.data.wickets = [3, 0];
    m.data.balls = [96, 0];
    m.data.batters = [
      { name: 'A. Sharma', runs: 58, balls: 36 },
      { name: 'R. Karki', runs: 24, balls: 18 },
    ];
    m.data.bowler = 'S. Kumar';
    m.data.bowlerFigures = '2–22 (3.0)';
    m.data.recent = ['1', '4', '0', '6', '1', '2'];
    m.data.partnership = 42;
    m.teams[0].score = 142;
    m.status = 'live';
    m.statusText = 'DEMO • Nepal batting';
  }
  return m;
}
export function applyAction(source: Match, action: Action): Match {
  const m = structuredClone(source);
  const d = m.data;
  if (action.type === 'edit') {
    if (
      action.match.id !== m.id ||
      action.match.provider !== m.provider ||
      action.match.sport !== m.sport
    )
      throw new Error('Cannot change match identity');
    return matchSchema.parse({ ...action.match, updatedAt: Date.now() });
  }
  if (action.type === 'event') m.events = [...m.events, action.text].slice(-50);
  if (action.type === 'ball') {
    if (d.kind !== 'cricket') throw new Error('Cricket action requires a cricket match');
    if (d.striker === null) throw new Error('Choose the striker in Edit details before scoring');
    const t = d.batting;
    if (d.wickets[t] >= 10 || (d.maxBalls !== null && d.balls[t] >= d.maxBalls))
      throw new Error('Innings complete. Start the next innings before scoring.');
    if (d.target !== null && d.runs[t] >= d.target) throw new Error('Target reached');
    const o = action.outcome;
    const extra = o === 'Wd' || o === 'Nb';
    const runs = extra ? 1 : o === 'W' ? 0 : Number(o);
    const striker = d.batters[d.striker];
    d.runs[t] += runs;
    if (!extra) {
      d.balls[t]++;
      striker.balls++;
    } else d.extras++;
    if (o === 'W') {
      d.wickets[t]++;
      d.partnership = 0;
      d.batters[d.striker] = { name: '', runs: 0, balls: 0 };
    } else {
      if (!extra) striker.runs += runs;
      if (d.partnership !== null) d.partnership += runs;
    }
    if (!extra && runs % 2 === 1) d.striker = d.striker === 0 ? 1 : 0;
    if (!extra && d.balls[t] % 6 === 0) d.striker = d.striker === 0 ? 1 : 0;
    d.recent = [...d.recent, o].slice(-24);
    d.known = true;
    m.teams[t].score = d.runs[t];
    delete m.teams[t].scoreText;
    m.status = 'live';
    m.statusText = `${m.teams[t].name} batting`;
  }
  if (action.type === 'score') {
    if (d.kind === 'cricket' || d.kind === 'tennis' || d.kind === 'f1')
      throw new Error('Use the sport-specific score editor');
    m.teams[action.team].score = Math.max(0, m.teams[action.team].score + action.amount);
    delete m.teams[action.team].scoreText;
    if (d.kind === 'basketball') {
      while (d.periods[action.team].length < d.quarter) d.periods[action.team].push(0);
      d.periods[action.team][d.quarter - 1] = Math.max(
        0,
        d.periods[action.team][d.quarter - 1] + action.amount,
      );
    }
  }
  if (action.type === 'clock') {
    if (d.kind !== 'football' && d.kind !== 'basketball')
      throw new Error('This sport has no running clock');
    d.seconds = clockSeconds(d, d.kind === 'basketball');
    d.clockAt = Date.now();
    d.running = action.running;
  }
  m.updatedAt = Date.now();
  return matchSchema.parse(m);
}

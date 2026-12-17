import { z } from 'zod';
export const sportSchema = z.enum([
  'cricket',
  'football',
  'basketball',
  'tennis',
  'f1',
  'american-football',
  'hockey',
  'baseball',
]);
export type Sport = z.infer<typeof sportSchema>;
export const sports: Record<Sport, string> = {
  cricket: 'Cricket',
  football: 'Football',
  basketball: 'Basketball',
  tennis: 'Tennis',
  f1: 'Formula 1',
  'american-football': 'American football',
  hockey: 'Ice hockey',
  baseball: 'Baseball',
};
const text = z.string().max(200);
const count = z.number().int().min(0).max(100000);
const pair = <T extends z.ZodTypeAny>(schema: T) => z.tuple([schema, schema]);
const teamSchema = z.object({
  id: text,
  name: z.string().min(1).max(100),
  short: z.string().max(12),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  logo: z.string().url().optional(),
  score: count,
  scoreText: text.optional(),
});
const side = z.union([z.literal(0), z.literal(1)]);
const batter = z.object({
  name: text,
  runs: count,
  balls: count,
  fours: count.optional(),
  sixes: count.optional(),
});
const bowling = z.object({
  balls: count.optional(),
  maidens: count.optional(),
  conceded: count.optional(),
  wickets: count.optional(),
});
const inningsCard = z.object({
  innings: count,
  team: side,
  runs: count,
  wickets: count,
  balls: count,
  declared: z.boolean().optional(),
  extras: count.optional(),
  followOn: z.boolean().optional(),
  partnerships: z.array(count).max(30).optional(),
  fall: z.array(text).max(20).optional(),
  batting: z
    .array(batter.extend({ dismissal: text.optional() }))
    .max(30)
    .optional(),
  bowling: z
    .array(bowling.extend({ name: text }))
    .max(30)
    .optional(),
});
const cricket = z.object({
  kind: z.literal('cricket'),
  format: text,
  innings: z.number().int().min(1).max(100),
  batting: z.union([z.literal(0), z.literal(1)]),
  runs: pair(count),
  wickets: pair(z.number().int().min(0).max(10)),
  balls: pair(count),
  maxBalls: count.nullable(),
  target: count.nullable(),
  batters: pair(batter),
  striker: z.union([z.literal(0), z.literal(1)]).nullable(),
  bowler: text,
  bowlerFigures: text,
  bowling: bowling.optional(),
  overConceded: count.optional(),
  nextBowler: z.boolean().optional(),
  cards: z.array(inningsCard).max(100).optional(),
  xi: pair(z.array(text).max(11)).optional(),
  phase: text.optional(),
  toss: text.optional(),
  matchNumber: text.optional(),
  session: text.optional(),
  lastWicket: text.optional(),
  powerplay: text.optional(),
  lead: z.number().int().min(-100000).max(100000).optional(),
  reduced: z.boolean().optional(),
  superOver: z.boolean().optional(),
  revised: z.boolean().optional(),
  followOn: z.boolean().optional(),
  declared: z.boolean().optional(),
  deliveryId: text.optional(),
  overRuns: count.optional(),
  crr: z.number().nonnegative().optional(),
  rrr: z.number().nonnegative().optional(),
  // Old saved matches always had a numeric extras field.
  extrasUnknown: z.boolean().optional(),
  extras: count,
  recent: z.array(text).max(24),
  partnership: count.nullable(),
  known: z.boolean(),
});
export type Cricket = z.infer<typeof cricket>;
const football = z.object({
  kind: z.literal('football'),
  seconds: count,
  running: z.boolean(),
  clockAt: z.number(),
  phase: z.enum(['First half', 'Halftime', 'Second half', 'Extra time', 'Penalties', 'Full time']),
  yellow: pair(count),
  red: pair(count),
  possession: pair(z.number().min(0).max(100)).nullable(),
  shots: pair(count).nullable(),
  onTarget: pair(count).nullable(),
  corners: pair(count).nullable(),
});
const basketball = z.object({
  kind: z.literal('basketball'),
  quarter: z.number().int().min(1).max(20),
  seconds: count,
  running: z.boolean(),
  clockAt: z.number(),
  periods: pair(z.array(count).max(20)),
  leaders: z.array(text).max(10),
});
const tennis = z.object({
  kind: z.literal('tennis'),
  points: pair(text),
  games: pair(count),
  sets: pair(count),
  setScores: pair(z.array(count).max(5)),
  serving: z.union([z.literal(0), z.literal(1)]).nullable(),
  tiebreak: z.boolean(),
  duration: text,
});
const generic = z.object({
  kind: z.enum(['f1', 'american-football', 'hockey', 'baseball']),
  period: text,
  clock: text,
  detail: text,
  standings: z.array(z.object({ name: text, position: count, value: text })).max(30),
});
export const matchSchema = z
  .object({
    id: text,
    provider: z.enum(['espn', 'openligadb', 'manual', 'demo']),
    competitionId: text,
    competition: text,
    sport: sportSchema,
    name: text,
    date: z.string(),
    status: z.enum(['upcoming', 'live', 'completed']),
    statusText: text,
    venue: text,
    teams: pair(teamSchema),
    data: z.discriminatedUnion('kind', [cricket, football, basketball, tennis, generic]),
    events: z.array(text).max(50),
    updatedAt: z.number(),
    demo: z.boolean().default(false),
  })
  .refine((m) => m.sport === m.data.kind, { message: 'Sport and score data must agree' });
export type Match = z.infer<typeof matchSchema>;
export const settingsSchema = z.object({
  mode: z.enum(['auto', 'manual', 'hybrid']),
  autoUpdate: z.boolean(),
  interval: z.number().int().min(15).max(300),
  layout: z.enum(['full', 'compact', 'lower-third']),
  transparent: z.boolean(),
  colors: pair(z.string().regex(/^#[0-9a-fA-F]{6}$/)),
  scale: z.number().min(0.5).max(1),
  logos: z.boolean(),
  statistics: z.boolean(),
  players: z.boolean(),
  events: z.boolean(),
  branding: z.boolean(),
  delay: z.number().int().min(0).max(180),
  hosts: pair(z.string().max(42)).default(['Host 1', 'Host 2']),
  cameras: z.enum(['dual', 'large', 'single', 'none']).default('dual'),
  stadium: z.enum(['floodlights', 'twilight', 'studio']).default('floodlights'),
  theme: z.enum(['midnight', 'carbon']).default('midnight'),
  guides: z.boolean().default(false),
  portraits: z.boolean().default(true),
  animations: z.boolean().default(true),
});
export type Settings = z.infer<typeof settingsSchema>;
export const defaultSettings: Settings = settingsSchema.parse({
  mode: 'auto',
  autoUpdate: true,
  interval: 30,
  layout: 'full',
  transparent: false,
  colors: ['#FF681F', '#1688FF'],
  scale: 1,
  logos: false,
  statistics: true,
  players: true,
  events: true,
  branding: true,
  delay: 0,
});
export type Competition = {
  id: string;
  name: string;
  sport: Sport;
  provider: 'espn' | 'openligadb';
};
export const broadcastSchema = z.object({
  revision: count,
  match: matchSchema.nullable(),
  settings: settingsSchema,
  visible: z.boolean(),
  frozen: z.boolean(),
  delayed: z.boolean(),
  lastSuccess: z.number().nullable(),
  publishedAt: z.number().nullable(),
});
export type Broadcast = z.infer<typeof broadcastSchema>;
export const controlSchema = z.object({
  revision: count,
  draft: matchSchema.nullable(),
  settings: settingsSchema,
  overrides: z.array(
    z.enum(['teams', 'data', 'status', 'statusText', 'events', 'venue', 'competition']),
  ),
  selectedSport: sportSchema,
  undoCount: count,
});
export type Control = z.infer<typeof controlSchema>;
export type Health = {
  id: string;
  status: 'healthy' | 'delayed' | 'idle';
  lastSuccess: number | null;
  error: string | null;
};
export const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('ball'),
    outcome: z.enum(['0', '1', '2', '3', '4', '6', 'W', 'Wd', 'Nb', 'B', 'Lb']),
    additional: z.number().int().min(0).max(9).optional(),
    source: z.enum(['bat', 'byes', 'leg byes']).optional(),
    dismissed: side.optional(),
    credited: z.boolean().optional(),
    incoming: text.optional(),
  }),
  z.object({
    type: z.literal('innings'),
    batting: side,
    target: count.nullable(),
    maxBalls: count.nullable(),
    superOver: z.boolean(),
    followOn: z.boolean(),
    declared: z.boolean(),
  }),
  z.object({
    type: z.literal('score'),
    team: z.union([z.literal(0), z.literal(1)]),
    amount: z.number().int().min(-3).max(6),
  }),
  z.object({ type: z.literal('clock'), running: z.boolean() }),
  z.object({ type: z.literal('edit'), match: matchSchema }),
  z.object({ type: z.literal('event'), text: z.string().min(1).max(200) }),
]);
export type Action = z.infer<typeof actionSchema>;

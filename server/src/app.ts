import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Server } from 'socket.io';
import { z, ZodError } from 'zod';
import {
  actionSchema,
  matchSchema,
  settingsSchema,
  sportSchema,
  sports,
} from '../../shared/schema';
import { createMatch } from '../../shared/scoring';
import { BroadcastService } from './services/broadcast';
import { JsonStore } from './storage/jsonStore';
import { providers } from './providers';
export function createApp(options: { dataFile?: string; password?: string; host?: string } = {}) {
  const app = express();
  const server = createServer(app);
  const host = options.host ?? '127.0.0.1';
  const password = options.password;
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(host);
  if (!loopback && (!password || password.length < 16))
    throw new Error('LAN mode requires CONTROL_PASSWORD with at least 16 characters');
  const service = new BroadcastService(
    new JsonStore(options.dataFile ?? 'data/state.json'),
    providers,
  );
  const csrf = randomBytes(32).toString('hex');
  app.disable('x-powered-by');
  app.use(express.json({ limit: '96kb' }));
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    next();
  });
  function authenticated(req: Request) {
    if (!password) return true;
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Basic ')) return false;
    const value = Buffer.from(header.slice(6), 'base64').toString();
    const received = Buffer.from(value.slice(value.indexOf(':') + 1));
    const expected = Buffer.from(password);
    return received.length === expected.length && timingSafeEqual(received, expected);
  }
  function privateRoute(req: Request, res: Response, next: NextFunction) {
    if (!authenticated(req)) {
      res.setHeader('WWW-Authenticate', 'Basic realm="OffScript control", charset="UTF-8"');
      res.status(401).json({ ok: false, error: 'Control authentication required' });
      return;
    }
    next();
  }
  function sameOrigin(req: Request) {
    const origin = req.headers.origin;
    return !origin || origin === `${req.protocol}://${req.headers.host}`;
  }
  app.use((req, res, next) => {
    if (loopback && !['127.0.0.1', 'localhost', '::1'].includes(req.hostname)) {
      res.status(403).json({ ok: false, error: 'Host not permitted' });
      return;
    }
    next();
  });
  app.get('/api/health', (_req, res) =>
    res.json({ ok: true, data: { status: 'ok', version: '1.0.0' } }),
  );
  app.get('/api/broadcast/state', (_req, res) => res.json({ ok: true, data: service.broadcast }));
  app.use('/control', privateRoute);
  app.use('/api', privateRoute);
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!sameOrigin(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin control is forbidden' });
      return;
    }
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      req.headers['x-offscript-token'] !== csrf
    ) {
      res.status(403).json({ ok: false, error: 'Invalid control token' });
      return;
    }
    next();
  });
  app.get('/api/session', (_req, res) =>
    res.json({ ok: true, data: { token: csrf, control: service.control } }),
  );
  app.get('/api/sports', (_req, res) => res.json({ ok: true, data: sports }));
  app.get('/api/providers/status', (_req, res) =>
    res.json({ ok: true, data: Object.values(providers).map((p) => p.getProviderStatus()) }),
  );
  const selection = z.object({
    sport: sportSchema,
    provider: z.enum(['espn', 'openligadb']).default('espn'),
    competition: z
      .string()
      .regex(/^[a-zA-Z0-9.-]{1,60}$/)
      .optional(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  });
  app.get('/api/competitions', async (req, res) => {
    const q = selection.parse(req.query);
    res.json({ ok: true, data: await providers[q.provider].getCompetitions(q.sport) });
  });
  app.get('/api/matches', async (req, res) => {
    const q = selection.parse(req.query);
    const competitions = await providers[q.provider].getCompetitions(q.sport);
    const c = competitions.find((x) => x.id === q.competition);
    if (!c) {
      res.status(400).json({ ok: false, error: 'Choose a discovered competition' });
      return;
    }
    res.json({ ok: true, data: await providers[q.provider].getMatches(c, q.date) });
  });
  app.get('/api/matches/:provider/:matchId', async (req, res) => {
    const q = selection.parse({ ...req.query, provider: req.params.provider });
    const id = z
      .string()
      .regex(/^[\w-]{1,80}$/)
      .parse(req.params.matchId);
    const c = (await providers[q.provider].getCompetitions(q.sport)).find(
      (x) => x.id === q.competition,
    );
    if (!c) {
      res.status(404).json({ ok: false, error: 'Unknown competition' });
      return;
    }
    const m = (await providers[q.provider].getMatches(c, q.date)).find((x) => x.id === id);
    if (!m) {
      res.status(404).json({ ok: false, error: 'Match not found in this feed' });
      return;
    }
    res.json({ ok: true, data: await providers[q.provider].getMatchDetails(m) });
  });
  app.use('/api/broadcast', (req, _res, next) => {
    if (req.method !== 'GET') {
      const revision = z.number().int().min(0).parse(req.body.revision);
      service.assertRevision(revision);
    }
    next();
  });
  const reply = (res: Response) =>
    res.json({
      ok: true,
      data: { control: service.control, broadcast: service.broadcast, pending: service.pending },
    });
  app.post('/api/broadcast/select', (req, res) => {
    service.select(matchSchema.nullable().parse(req.body.match));
    reply(res);
  });
  app.post('/api/broadcast/create', (req, res) => {
    const { sport, demo } = z
      .object({ sport: sportSchema, demo: z.boolean().default(false) })
      .parse(req.body);
    service.select(createMatch(sport, demo));
    reply(res);
  });
  app.patch('/api/broadcast/settings', (req, res) => {
    // Validate the merged object so migration defaults never reset omitted toggles.
    service.settings(
      settingsSchema.parse({
        ...service.control.settings,
        ...z.record(z.string(), z.unknown()).parse(req.body.settings),
      }),
    );
    reply(res);
  });
  app.post('/api/broadcast/publish', (_req, res) => {
    service.publish();
    reply(res);
  });
  app.post('/api/broadcast/manual-update', (req, res) => {
    service.manual(actionSchema.parse(req.body.action));
    reply(res);
  });
  app.post('/api/broadcast/undo', (_req, res) => {
    service.undo();
    reply(res);
  });
  app.post('/api/broadcast/clear-overrides', (_req, res) => {
    service.clearOverrides();
    reply(res);
  });
  app.post('/api/broadcast/freeze', (_req, res) => {
    service.freeze();
    reply(res);
  });
  app.post('/api/broadcast/resume', (_req, res) => {
    service.resume();
    reply(res);
  });
  app.post('/api/broadcast/visibility', (req, res) => {
    service.visibility(z.boolean().parse(req.body.visible));
    reply(res);
  });
  app.post('/api/broadcast/reset', (_req, res) => {
    service.reset();
    reply(res);
  });
  app.post('/api/broadcast/refresh', async (req, res) => {
    if (req.body.target === 'preview') await service.refreshDraft();
    else await service.refresh(true);
    reply(res);
  });
  app.use('/api', (_req, res) => res.status(404).json({ ok: false, error: 'API route not found' }));
  const io = new Server(server, {
    maxHttpBufferSize: 100000,
    allowRequest: (req, cb) => {
      const origin = req.headers.origin;
      cb(
        null,
        !origin ||
          origin === `http://${req.headers.host}` ||
          origin === `https://${req.headers.host}`,
      );
    },
  });
  io.on('connection', (socket) => {
    socket.emit('broadcast:state', service.broadcast);
  });
  const controlIo = io.of('/control');
  controlIo.use((socket, next) => {
    if (socket.handshake.auth.token !== csrf) return next(new Error('Control token required'));
    next();
  });
  controlIo.on('connection', (socket) => socket.emit('control:state', service.control));
  service.on('broadcast', (state) => io.emit('broadcast:state', state));
  service.on('control', (state) => controlIo.emit('control:state', state));
  const timer = setInterval(() => service.tick(), 1000);
  timer.unref();
  const errorHandler = (err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      err instanceof ZodError ? 400 : ((err as Error & { status?: number }).status ?? 400);
    res.status(status).json({
      ok: false,
      error:
        err instanceof ZodError
          ? err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
          : err.message,
    });
  };
  return {
    app,
    server,
    io,
    service,
    errorHandler,
    close: () => {
      clearInterval(timer);
      io.close();
      server.close();
    },
  };
}

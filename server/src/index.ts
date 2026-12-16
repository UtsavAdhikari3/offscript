import { resolve } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import express from 'express';
import { createApp } from './app';
if (existsSync('.env')) process.loadEnvFile('.env');
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
const { app, server, errorHandler } = createApp({
  dataFile: process.env.DATA_FILE,
  password: process.env.CONTROL_PASSWORD,
  host,
});
app.get('/', (_req, res) => res.redirect('/control'));
const production = process.argv[1]?.replaceAll('\\', '/').endsWith('dist/server.js');
if (production) {
  const dir = resolve('dist/client');
  app.use(express.static(dir, { index: false }));
  app.get(['/control', '/scoreboard'], (_req, res) => res.sendFile(resolve(dir, 'index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  app.use(vite.middlewares);
  app.get(['/control', '/scoreboard'], async (req, res, next) => {
    try {
      const html = await vite.transformIndexHtml(
        req.url,
        readFileSync(resolve('client/index.html'), 'utf8'),
      );
      res.type('html').send(html);
    } catch (e) {
      next(e);
    }
  });
}
app.use((_req, res) => res.status(404).send('Not found'));
app.use(errorHandler);
server.listen(port, host, () =>
  console.log(
    `OffScript ready: http://${host}:${port}/control\nOBS: http://${host}:${port}/scoreboard`,
  ),
);

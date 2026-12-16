import { it, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import { createApp } from '../../server/src/app';
it('protects writes and synchronizes only published state to public sockets', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'offscript-api-'));
  const app = createApp({ dataFile: join(dir, 'state.json') });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  const address = app.server.address();
  if (!address || typeof address === 'string') throw Error();
  const url = `http://127.0.0.1:${address.port}`;
  const socket = io(url);
  try {
    const initial = await new Promise<any>((r) => socket.once('broadcast:state', r));
    expect(initial.match).toBeNull();
    expect(initial.draft).toBeUndefined();
    const denied = await fetch(url + '/api/broadcast/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sport: 'cricket', revision: 0 }),
    });
    expect(denied.status).toBe(403);
    const session = await fetch(url + '/api/session').then((r) => r.json());
    const headers = { 'Content-Type': 'application/json', 'X-Offscript-Token': session.data.token };
    const selection = await fetch(url + '/api/broadcast/create', {
      method: 'POST',
      headers,
      body: JSON.stringify({ sport: 'cricket', revision: 0 }),
    }).then((r) => r.json());
    expect(selection.data.control.draft.sport).toBe('cricket');
    expect(selection.data.broadcast.match).toBeNull();
    const update = new Promise<any>((r) => socket.once('broadcast:state', r));
    await fetch(url + '/api/broadcast/publish', {
      method: 'POST',
      headers,
      body: JSON.stringify({ revision: selection.data.control.revision }),
    });
    expect((await update).match.sport).toBe('cricket');
    socket.disconnect();
    socket.connect();
    const restored = await new Promise<any>((r) => socket.once('broadcast:state', r));
    expect(restored.match.sport).toBe('cricket');
  } finally {
    socket.disconnect();
    app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
it('requires a strong password for LAN binding', () =>
  expect(() => createApp({ host: '0.0.0.0' })).toThrow('CONTROL_PASSWORD'));

it('protects LAN control sessions while published state stays public', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'offscript-auth-'));
  const app = createApp({
    host: '0.0.0.0',
    password: 'test-only-password-12345',
    dataFile: join(dir, 'state.json'),
  });
  app.app.use(app.errorHandler);
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const address = app.server.address();
  if (!address || typeof address === 'string') throw Error();
  const base = `http://127.0.0.1:${address.port}`;
  try {
    expect((await fetch(base + '/api/session')).status).toBe(401);
    expect((await fetch(base + '/api/broadcast/state')).status).toBe(200);
    const authorization =
      'Basic ' + Buffer.from('operator:test-only-password-12345').toString('base64');
    const session = await fetch(base + '/api/session', { headers: { authorization } }).then((r) =>
      r.json(),
    );
    expect(session.ok).toBe(true);
    const rejected = await fetch(base + '/api/broadcast/reset', {
      method: 'POST',
      headers: {
        authorization,
        Origin: 'https://untrusted.example',
        'Content-Type': 'application/json',
        'X-Offscript-Token': session.data.token,
      },
      body: JSON.stringify({ revision: 0 }),
    });
    expect(rejected.status).toBe(403);
  } finally {
    app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

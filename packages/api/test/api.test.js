'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { once } = require('node:events');
const { WebSocket } = require('ws');
const { createApp } = require('../src/app.js');
const { parseConfig, readConfig } = require('../src/config.js');

async function start(t) {
  const config = readConfig(path.join(__dirname, '..', 'config', 'api.json5'));
  const server = createApp(config);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { server, config, base: `http://127.0.0.1:${port}`, ws: `ws://127.0.0.1:${port}${config.eventsPath}` };
}

test('parseConfig reads JSON5 with comments and trailing commas', () => {
  const config = parseConfig("// note\n{ port: 8080, greeting: 'hi', }");
  assert.deepEqual(config, { port: 8080, greeting: 'hi', eventsPath: '/events' });
});

test('parseConfig rejects broken input', () => {
  assert.throws(() => parseConfig('{ port: }'), SyntaxError);
});

test('GET /health answers with the configured greeting', async (t) => {
  const app = await start(t);
  const res = await fetch(`${app.base}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok', greeting: 'hello from the api' });
});

test('GET /greet/:name decodes the route parameter', async (t) => {
  const app = await start(t);
  const res = await fetch(`${app.base}/greet/Ada%20Lovelace`);
  assert.deepEqual(await res.json(), { message: 'hello from the api, Ada Lovelace' });
});

test('GET /greet without a name is not a route', async (t) => {
  const app = await start(t);
  const res = await fetch(`${app.base}/greet/`);
  assert.equal(res.status, 404);
});

test('GET /whoami reads the user from cookies', async (t) => {
  const app = await start(t);
  const res = await fetch(`${app.base}/whoami`, {
    headers: { cookie: 'user=ada; prefs=j%3A%7B%22lang%22%3A%22en%22%7D' },
  });
  assert.deepEqual(await res.json(), { user: 'ada', prefs: { lang: 'en' } });
});

test('GET /whoami without cookies has no user', async (t) => {
  const app = await start(t);
  const res = await fetch(`${app.base}/whoami`);
  assert.deepEqual(await res.json(), { user: null, prefs: null });
});

test('POST /logs/clean strips colour codes and pushes the lines to WebSocket clients', async (t) => {
  const app = await start(t);
  const socket = new WebSocket(app.ws);
  t.after(() => socket.close());
  const messages = [];
  const hello = new Promise((resolve) => {
    socket.on('message', (data) => {
      messages.push(JSON.parse(data.toString()));
      if (messages.length === 1) resolve();
    });
  });
  await hello;
  assert.deepEqual(messages[0], { type: 'hello', greeting: 'hello from the api' });

  const pushed = new Promise((resolve) => socket.once('message', (data) => resolve(JSON.parse(data.toString()))));
  const res = await fetch(`${app.base}/logs/clean`, {
    method: 'POST',
    body: '\u001b[32mbuild ok\u001b[39m\n\u001b[1;31merror:\u001b[0m disk full\n',
  });
  assert.deepEqual(await res.json(), { lines: ['build ok', 'error: disk full'] });
  assert.deepEqual(await pushed, { type: 'log', lines: ['build ok', 'error: disk full'] });
});

test('unknown routes and wrong methods are 404', async (t) => {
  const app = await start(t);
  assert.equal((await fetch(`${app.base}/nope`)).status, 404);
  assert.equal((await fetch(`${app.base}/health`, { method: 'POST' })).status, 404);
});

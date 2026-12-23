'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { once } = require('node:events');
const net = require('node:net');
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

test('parseConfig fills in defaults and rejects input that is not an object', () => {
  assert.deepEqual(parseConfig('{}'), { port: 3000, greeting: 'hello', eventsPath: '/events' });
  assert.deepEqual(parseConfig('{ greeting: null }').greeting, 'hello');
  assert.throws(() => parseConfig(''), SyntaxError);
  assert.throws(() => parseConfig('null'), TypeError);
});

test('routes match whole path segments, ignoring case and a trailing slash', async (t) => {
  const app = await start(t);
  const cases = [
    ['/health/', 200],
    ['/HEALTH', 200],
    ['/health?verbose=1', 200],
    ['/health/more', 404],
    ['/healthy', 404],
    ['/greet/ada/', 200],
    ['/greet/ada/lovelace', 404],
    ['/greet/ada%2Flovelace', 404],
    ['/', 404],
  ];
  for (const [url, status] of cases) {
    assert.equal((await fetch(`${app.base}${url}`)).status, status, url);
  }
});

test('GET /greet/:name keeps punctuation and accents in the parameter', async (t) => {
  const app = await start(t);
  for (const [url, name] of [['a.b-c', 'a.b-c'], ['%C3%A9mile', 'émile'], ['a_b~c', 'a_b~c']]) {
    const res = await fetch(`${app.base}/greet/${url}`);
    assert.deepEqual(await res.json(), { message: `hello from the api, ${name}` });
  }
});

// This records today's behavior. The input is the client's mistake, so a 400 would fit better than a 500.
test('a malformed escape in the path is an error, and the next request works', async (t) => {
  const app = await start(t);
  const res = await fetch(`${app.base}/greet/%E0%A4%A`);
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: 'URI malformed' });
  assert.equal((await fetch(`${app.base}/health`)).status, 200);
});

test('GET /whoami keeps a broken JSON cookie as text', async (t) => {
  const app = await start(t);
  const res = await fetch(`${app.base}/whoami`, { headers: { cookie: 'user="ada"; prefs=j%3A%7B' } });
  assert.deepEqual(await res.json(), { user: 'ada', prefs: 'j:{' });
});

test('POST /logs/clean handles an empty body, plain text and other control sequences', async (t) => {
  const app = await start(t);
  const cases = [
    ['', []],
    ['plain\n\nlines', ['plain', 'lines']],
    ['\u001b[2Kcleared\n\u001b]0;title\u0007named\n\u009b32mgreen', ['cleared', 'named', 'green']],
  ];
  for (const [body, lines] of cases) {
    const res = await fetch(`${app.base}/logs/clean`, { method: 'POST', body });
    assert.deepEqual(await res.json(), { lines });
  }
});

test('a WebSocket on another path is refused', async (t) => {
  const app = await start(t);
  const socket = new WebSocket(app.ws.replace('/events', '/other'));
  const [err] = await once(socket, 'error');
  assert.match(err.message, /Unexpected server response: 400/);
});

test('a __proto__ key in the config sets nothing', () => {
  const config = parseConfig("{ '__proto__': { greeting: 'from the prototype', port: 1 }, eventsPath: '/live' }");
  assert.deepEqual(config, { port: 3000, greeting: 'hello', eventsPath: '/live' });
});

// rawUpgrade sends a WebSocket handshake by hand and resolves with the first answer.
async function rawUpgrade(t, app) {
  const { hostname, port, pathname } = new URL(app.ws);
  const socket = net.connect(Number(port), hostname);
  t.after(() => socket.destroy());
  socket.write([
    `GET ${pathname} HTTP/1.1`,
    'Host: localhost',
    'Connection: Upgrade',
    'Upgrade: websocket',
    `Sec-WebSocket-Key: ${Buffer.alloc(16).toString('base64')}`,
    'Sec-WebSocket-Version: 13',
    '',
    '',
  ].join('\r\n'));
  const [answer] = await once(socket, 'data');
  return { socket, answer: answer.toString('latin1') };
}

test('a malformed WebSocket frame closes only that connection', { timeout: 10_000 }, async (t) => {
  const app = await start(t);
  const { socket, answer } = await rawUpgrade(t, app);
  assert.match(answer, /^HTTP\/1\.1 101 /);
  const closed = once(socket, 'close');
  socket.resume();
  socket.write(Buffer.from([0x81, 0x01, 0x41])); // a client frame without the required mask
  await closed;
  assert.equal((await fetch(`${app.base}/health`)).status, 200);
});

test('a message in too many fragments closes only that connection', { timeout: 10_000 }, async (t) => {
  const app = await start(t);
  const socket = new WebSocket(app.ws);
  t.after(() => socket.terminate());
  await once(socket, 'open');
  const closed = once(socket, 'close');
  for (let i = 0; i <= 16 * 1024; i += 1) {
    socket.send('a', { fin: false });
  }
  const [code] = await closed;
  assert.equal(code, 1008);
  assert.equal((await fetch(`${app.base}/health`)).status, 200);
});

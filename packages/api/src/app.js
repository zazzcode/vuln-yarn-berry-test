'use strict';

const http = require('node:http');
const page = require('page');
const stripAnsi = require('strip-ansi');
const { WebSocketServer } = require('ws');
const { readCookies } = require('@harborview/shared');

function sendJSON(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// createRouter maps "<METHOD> <path>" to a handler. Each handler gets the route parameters and
// the request, and returns [status, body].
function createRouter(config, events) {
  const router = page.create();
  const route = (method, path, handler) => {
    router(`/${method}${path}`, (ctx) => {
      ctx.state.result = handler(ctx.params, ctx.state.req);
    });
  };
  route('GET', '/health', () => [200, { status: 'ok', greeting: config.greeting }]);
  route('GET', '/greet/:name', (params) => [200, { message: `${config.greeting}, ${params.name}` }]);
  route('GET', '/whoami', async (params, req) => {
    const cookies = await readCookies(req);
    return [200, { user: cookies.user ?? null, prefs: cookies.prefs ?? null }];
  });
  route('POST', '/logs/clean', async (params, req) => {
    const lines = stripAnsi(await readBody(req)).split('\n').filter(Boolean);
    for (const client of events.clients) {
      client.send(JSON.stringify({ type: 'log', lines }));
    }
    return [200, { lines }];
  });
  router('*', (ctx) => {
    ctx.state.result = [404, { error: 'not found' }];
  });
  return (req, pathname) => {
    const state = { req };
    router.show(`/${req.method}${pathname}`, state, true, false);
    return state.result;
  };
}

// createApp returns an HTTP server with a WebSocket endpoint that receives every cleaned log line.
function createApp(config) {
  const server = http.createServer();
  const events = new WebSocketServer({ server, path: config.eventsPath });
  const dispatch = createRouter(config, events);
  server.on('request', async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      const [status, body] = await dispatch(req, pathname);
      sendJSON(res, status, body);
    } catch (err) {
      sendJSON(res, 500, { error: err.message });
    }
  });
  events.on('connection', (socket) => {
    // ws reports a bad frame or an exceeded limit here and closes this connection itself.
    // Without a listener the error would end the process.
    socket.on('error', () => {});
    socket.send(JSON.stringify({ type: 'hello', greeting: config.greeting }));
  });
  server.on('close', () => events.close());
  return server;
}

module.exports = { createApp };

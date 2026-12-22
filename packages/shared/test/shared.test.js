'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readCookies, slugify } = require('../src/index.js');

test('readCookies parses plain and JSON cookies', async () => {
  const req = { headers: { cookie: 'session=abc123; prefs=j%3A%7B%22theme%22%3A%22dark%22%7D' } };
  const cookies = await readCookies(req);
  assert.equal(cookies.session, 'abc123');
  assert.deepEqual(cookies.prefs, { theme: 'dark' });
});

test('readCookies gives an empty object without a Cookie header', async () => {
  const cookies = await readCookies({ headers: {} });
  assert.deepEqual(cookies, {});
});

test('slugify makes URL segments', () => {
  assert.equal(slugify('Hello, Wörld!'), 'hello-world');
  assert.equal(slugify('  Release notes 2.0  '), 'release-notes-2-0');
});

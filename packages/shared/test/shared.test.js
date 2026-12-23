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

test('readCookies handles quotes, duplicates, spaces and malformed values', async () => {
  const cases = [
    ['a="quoted"', { a: 'quoted' }],
    ['a=1; a=2', { a: '1' }],
    [' a = 1 ;b=2', { a: '1', b: '2' }],
    ['a=b=c', { a: 'b=c' }],
    ['a=', { a: '' }],
    ['no-value', {}],
    ['a=%zz', { a: '%zz' }],
    ['a=j%3A%7B', { a: 'j:{' }],
  ];
  for (const [cookie, expected] of cases) {
    assert.deepEqual(await readCookies({ headers: { cookie } }), expected, cookie);
  }
});

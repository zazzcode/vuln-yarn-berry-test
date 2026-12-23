'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { readSite, renderPage, renderSite } = require('../src/render.js');
const { options, build } = require('../scripts/build.js');

const pkg = path.join(__dirname, '..');

test('readSite parses JSON5 and checks the shape', () => {
  const site = readSite("{ title: 'T', pages: [{ title: 'A', body: 'b' },], }");
  assert.equal(site.pages.length, 1);
  assert.throws(() => readSite('{ title: 1 }'), /title and a list of pages/);
  assert.throws(() => readSite('{ title: '), SyntaxError);
});

test('renderPage escapes markup in titles and bodies', () => {
  const site = { title: 'S & Co', pages: [{ title: '<b>x</b>', body: 'say "hi" `now`' }] };
  const html = renderPage(site, site.pages[0]);
  assert.match(html, /<h1>&lt;b&gt;x&lt;\/b&gt;<\/h1>/);
  assert.match(html, /<title>&lt;b&gt;x&lt;\/b&gt; · S &amp; Co<\/title>/);
  assert.match(html, /<p>say &quot;hi&quot; &#96;now&#96;<\/p>/);
});

test('renderSite names files by slug', () => {
  const files = renderSite({ title: 'S', pages: [{ title: 'Tide tables', body: '' }, { title: 'Home', body: '' }] });
  assert.deepEqual(Object.keys(files).sort(), ['home.html', 'tide-tables.html']);
  assert.match(files['home.html'], /href="tide-tables.html"/);
});

test('build options come from the command line', () => {
  assert.deepEqual(options([]), { site: 'content/site.json5', out: 'dist', dryRun: false });
  assert.deepEqual(options(['--out', 'public', '--dry-run']), { site: 'content/site.json5', out: 'public', dryRun: true });
});

test('build writes one file per page', (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'web-build-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const result = build(['--out', out], pkg);
  assert.deepEqual(result.files, ['home.html', 'tide-tables.html']);
  assert.match(fs.readFileSync(path.join(out, 'tide-tables.html'), 'utf8'), /06:12 &amp; 18:40/);
});

test('build --dry-run writes nothing', (t) => {
  const out = path.join(os.tmpdir(), `web-dry-${process.pid}`);
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  build(['--out', out, '--dry-run'], pkg);
  assert.equal(fs.existsSync(out), false);
});

test('readSite rejects input of the wrong type', () => {
  assert.throws(() => readSite(''), SyntaxError);
  assert.throws(() => readSite("{ title: 'T', pages: {} }"), /title and a list of pages/);
  assert.throws(() => readSite('{ pages: [] }'), /title and a list of pages/);
});

test('build options keep strings as text and accept both spellings', () => {
  assert.equal(options(['--out=a=b']).out, 'a=b');
  assert.equal(options(['--site', '007']).site, '007');
  assert.equal(options(['--out']).out, '');
  assert.equal(options(['--dry-run=false']).dryRun, false);
  assert.equal(options(['--no-dry-run']).dryRun, false);
  assert.deepEqual(options(['--', '--out', 'z']), options([]));
});

test('build fails when the site file is missing', () => {
  assert.throws(() => build(['--site', 'content/none.json5', '--dry-run'], pkg), { code: 'ENOENT' });
});

test('a __proto__ key in the site description does not count as its content', () => {
  assert.throws(() => readSite("{ '__proto__': { title: 'T', pages: [] } }"), /title and a list of pages/);
});

test('command line options cannot reach a prototype', (t) => {
  t.after(() => delete Function.prototype.fromArgv);
  const opts = options(['--_.concat.constructor.prototype.fromArgv', '1', '--out', 'x']);
  assert.equal(opts.out, 'x');
  assert.equal((() => {}).fromArgv, undefined);
});

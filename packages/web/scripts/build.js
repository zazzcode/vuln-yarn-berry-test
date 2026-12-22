#!/usr/bin/env node
'use strict';

// Renders the site into static HTML files: node scripts/build.js --site content/site.json5 --out dist
const fs = require('node:fs');
const path = require('node:path');
const parseArgs = require('minimist');
const { readSite, renderSite } = require('../src/render.js');

function options(argv) {
  const args = parseArgs(argv, {
    string: ['site', 'out'],
    boolean: ['dry-run'],
    default: { site: 'content/site.json5', out: 'dist' },
  });
  return { site: args.site, out: args.out, dryRun: args['dry-run'] };
}

function build(argv, cwd = process.cwd()) {
  const opts = options(argv);
  const site = readSite(fs.readFileSync(path.resolve(cwd, opts.site), 'utf8'));
  const files = renderSite(site);
  if (!opts.dryRun) {
    const out = path.resolve(cwd, opts.out);
    fs.mkdirSync(out, { recursive: true });
    for (const [name, html] of Object.entries(files)) {
      fs.writeFileSync(path.join(out, name), html);
    }
  }
  return { opts, files: Object.keys(files) };
}

if (require.main === module) {
  const { opts, files } = build(process.argv.slice(2));
  console.log(`${opts.dryRun ? 'would write' : 'wrote'} ${files.length} pages to ${opts.out}`);
}

module.exports = { options, build };

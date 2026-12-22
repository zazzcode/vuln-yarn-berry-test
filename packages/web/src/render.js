'use strict';

const escapeHtml = require('escape-html');
const JSON5 = require('json5');
const { slugify } = require('@harborview/shared');

// readSite parses the site description, written in JSON5.
function readSite(text) {
  const site = JSON5.parse(text);
  if (!site.title || !Array.isArray(site.pages)) {
    throw new Error('a site needs a title and a list of pages');
  }
  return site;
}

function renderPage(site, page) {
  const nav = site.pages
    .map((p) => `<li><a href="${slugify(p.title)}.html">${escapeHtml(p.title)}</a></li>`)
    .join('');
  return [
    '<!doctype html>',
    `<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(page.title)} · ${escapeHtml(site.title)}</title></head>`,
    `<body><nav><ul>${nav}</ul></nav>`,
    `<main><h1>${escapeHtml(page.title)}</h1><p>${escapeHtml(page.body)}</p></main>`,
    '</body></html>',
  ].join('\n');
}

// renderSite returns one HTML file per page, keyed by file name.
function renderSite(site) {
  const files = {};
  for (const page of site.pages) {
    files[`${slugify(page.title)}.html`] = renderPage(site, page);
  }
  return files;
}

module.exports = { readSite, renderPage, renderSite };

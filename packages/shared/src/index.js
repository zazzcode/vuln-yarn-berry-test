'use strict';

const cookieParser = require('cookie-parser');

const parseCookies = cookieParser();

// readCookies parses the Cookie header of a Node.js request. Plain values come back as
// strings; values written as `j:<json>` come back parsed.
function readCookies(req) {
  return new Promise((resolve, reject) => {
    parseCookies(req, null, (err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve({ ...req.cookies });
    });
  });
}

// slugify turns a title into a URL path segment.
function slugify(title) {
  return String(title)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

module.exports = { readCookies, slugify };

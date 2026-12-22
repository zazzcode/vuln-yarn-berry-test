'use strict';

const fs = require('node:fs');
const path = require('node:path');
const JSON5 = require('json5');

const defaultFile = path.join(__dirname, '..', 'config', 'api.json5');

// parseConfig reads the API settings, written in JSON5 so the file can carry comments.
function parseConfig(text) {
  const config = JSON5.parse(text);
  return {
    port: Number(config.port ?? 3000),
    greeting: String(config.greeting ?? 'hello'),
    eventsPath: String(config.eventsPath ?? '/events'),
  };
}

function readConfig(file = defaultFile) {
  return parseConfig(fs.readFileSync(file, 'utf8'));
}

module.exports = { parseConfig, readConfig };

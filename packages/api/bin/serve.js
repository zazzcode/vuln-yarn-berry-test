#!/usr/bin/env node
'use strict';

const { createApp } = require('../src/app.js');
const { readConfig } = require('../src/config.js');

const config = readConfig(process.env.API_CONFIG);
createApp(config).listen(config.port, () => {
  console.log(`api listening on http://localhost:${config.port}`);
});

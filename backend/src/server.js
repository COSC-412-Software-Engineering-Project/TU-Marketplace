'use strict';

const os = require('os');
const { loadConfig, assertConfig } = require('./config');
const { createApp } = require('./app');
const { createAnonClient, createUserClient } = require('./lib/supabase');
const { createSupabaseRepo } = require('./services/supabaseRepo');
const { createImageChecker } = require('./services/imageCheck');

const config = loadConfig();
try {
  assertConfig(config);
} catch (err) {
  console.error(`\n${err.message}\n`);
  process.exit(1);
}

const anon = createAnonClient(config);

const app = createApp({
  supabaseUrl: config.supabaseUrl,
  bucket: config.bucket,
  maxImageBytes: config.maxImageBytes,
  async getUser(token) {
    const { data, error } = await anon.auth.getUser(token);
    if (error || !data || !data.user) return null;
    return data.user;
  },
  // One supabase-js client per request, carrying the student's JWT (D1). Exposed as req.db.
  makeDb(token) {
    return createUserClient(config, token);
  },
  makeRepo(db) {
    return createSupabaseRepo(db, { bucket: config.bucket });
  },
  checkImage: createImageChecker({ timeoutMs: config.imageHeadTimeoutMs }),
});

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

app.listen(config.port, '0.0.0.0', () => {
  console.log(`TU Marketplace API listening on port ${config.port}`);
  console.log(`  Local:   http://localhost:${config.port}/api/v1/health`);
  for (const ip of lanAddresses()) {
    console.log(`  Network: http://${ip}:${config.port}/api/v1   ← use this in EXPO_PUBLIC_API_URL`);
  }
});

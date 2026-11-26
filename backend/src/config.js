'use strict';

require('dotenv').config({ quiet: true });

/**
 * Backend configuration, read from backend/.env (git-ignored).
 * Only the project URL and the publishable (anon) key are needed (D1):
 * Express forwards each student's own JWT, so RLS applies. No service-role key.
 */
function loadConfig(env = process.env) {
  const supabaseUrl = (env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (env.SUPABASE_ANON_KEY || '').trim();
  const port = Number(env.PORT) || 3000;

  return {
    port,
    supabaseUrl,
    supabaseAnonKey,
    bucket: 'listing-images',
    imageHeadTimeoutMs: 5000,
    maxImageBytes: 5 * 1024 * 1024, // FL-1: 5 MB = 5,242,880 bytes
  };
}

function assertConfig(config) {
  const missing = [];
  if (!config.supabaseUrl) missing.push('SUPABASE_URL');
  if (!config.supabaseAnonKey) missing.push('SUPABASE_ANON_KEY');
  if (missing.length) {
    throw new Error(
      `Missing ${missing.join(', ')} in backend/.env. Copy backend/.env.example to backend/.env and fill it in.`
    );
  }
}

module.exports = { loadConfig, assertConfig };

'use strict';

const { createClient } = require('@supabase/supabase-js');

const NO_SESSION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/** Plain client with only the publishable key. Used to validate tokens (auth.getUser). */
function createAnonClient(config) {
  return createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: NO_SESSION });
}

/**
 * Per-request client that forwards the student's JWT (D1).
 * Every query through it runs as that student, so RLS applies.
 */
function createUserClient(config, accessToken) {
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: NO_SESSION,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

module.exports = { createAnonClient, createUserClient };

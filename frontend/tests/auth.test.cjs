// Unit tests for frontend authentication logic (api-integration-contract.md §4; REQ-01, 02, 12).
// MOCKED: no Supabase project is contacted. Supabase errors and sessions are plain objects shaped
// like the ones @supabase/auth-js returns. Run with: npm test
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
require('./support/register-ts.cjs');

const {
  AUTH_MESSAGES, MIN_PASSWORD_LENGTH, checkSessionUser, isExistingAccountSignUp, isTowsonEmail,
  loginErrorMessage, normalizeEmail, resendErrorMessage, signUpErrorMessage, validateAuthForm,
} = require('../src/auth/rules.ts');
const { createSupabaseSessionProvider } = require('../src/auth/sessionProvider.ts');
const { setAuthSessionProvider } = require('../src/api/auth.ts');
const { httpApi } = require('../src/api/http.ts');
const { getSupabaseConfig, isSupabaseConfigured } = require('../src/api/config.ts');

const good = 'jdoe12@students.towson.edu';

test('only @students.towson.edu addresses are accepted, case-insensitively and trimmed', () => {
  assert.equal(isTowsonEmail(good), true);
  assert.equal(isTowsonEmail('  JDoe12@Students.Towson.EDU '), true);
  for (const bad of ['jdoe@towson.edu', 'jdoe@gmail.com', 'jdoe@students.towson.edu.evil.com',
    'a b@students.towson.edu', '@students.towson.edu', 'jdoe@students-towson.edu']) {
    assert.equal(isTowsonEmail(bad), false, bad);
  }
  assert.equal(normalizeEmail('  A@Students.Towson.edu '), 'a@students.towson.edu');
});

test('registration: Towson email, 8+ character password, matching confirmation', () => {
  assert.deepEqual(validateAuthForm('register', { email: good, password: '12345678', confirmPassword: '12345678' }), {});
  assert.equal(MIN_PASSWORD_LENGTH, 8);
  const empty = validateAuthForm('register', { email: '', password: '', confirmPassword: '' });
  assert.equal(empty.email, AUTH_MESSAGES.emailRequired);
  assert.equal(empty.password, AUTH_MESSAGES.passwordRequired);
  assert.equal(validateAuthForm('register', { email: 'x@gmail.com', password: '12345678', confirmPassword: '12345678' }).email,
    AUTH_MESSAGES.emailNotTowson);
  assert.equal(validateAuthForm('register', { email: good, password: '1234567', confirmPassword: '1234567' }).password,
    AUTH_MESSAGES.passwordTooShort); // D2: 7 characters refused
  assert.equal(validateAuthForm('register', { email: good, password: 'a'.repeat(73), confirmPassword: 'a'.repeat(73) }).password,
    AUTH_MESSAGES.passwordTooLong);
  assert.equal(validateAuthForm('register', { email: good, password: '12345678', confirmPassword: '12345679' }).confirmPassword,
    AUTH_MESSAGES.passwordMismatch);
});

test('login checks the email domain and presence of a password, but not the password length', () => {
  assert.deepEqual(validateAuthForm('login', { email: good, password: 'short' }), {});
  assert.equal(validateAuthForm('login', { email: 'x@towson.edu', password: 'whatever1' }).email, AUTH_MESSAGES.emailNotTowson);
  assert.equal(validateAuthForm('login', { email: good, password: '' }).password, AUTH_MESSAGES.passwordRequired);
});

test('login errors: unverified, wrong credentials (without saying which), network, rate limit', () => {
  assert.equal(loginErrorMessage({ name: 'AuthApiError', code: 'email_not_confirmed', status: 400 }), AUTH_MESSAGES.notVerified);
  assert.equal(loginErrorMessage({ name: 'AuthApiError', code: 'invalid_credentials', status: 400 }), AUTH_MESSAGES.badCredentials);
  assert.equal(loginErrorMessage({ name: 'AuthApiError', status: 400 }), AUTH_MESSAGES.badCredentials);
  assert.equal(AUTH_MESSAGES.badCredentials, 'Incorrect email or password.'); // REQ-02.5
  assert.equal(loginErrorMessage({ name: 'AuthRetryableFetchError', status: 0 }), AUTH_MESSAGES.network);
  assert.equal(loginErrorMessage({ name: 'AuthApiError', code: 'over_request_rate_limit', status: 429 }), AUTH_MESSAGES.rateLimited);
  assert.equal(loginErrorMessage({ name: 'AuthApiError', status: 500 }), AUTH_MESSAGES.loginFailed);
  assert.equal(loginErrorMessage(undefined), AUTH_MESSAGES.loginFailed);
});

test('sign-up errors: existing account, weak password, email limit, trigger rejection, network', () => {
  assert.equal(signUpErrorMessage({ code: 'user_already_exists', status: 422 }), AUTH_MESSAGES.alreadyRegistered);
  assert.equal(signUpErrorMessage({ code: 'email_exists', status: 422 }), AUTH_MESSAGES.alreadyRegistered);
  assert.equal(signUpErrorMessage({ name: 'AuthWeakPasswordError', code: 'weak_password', status: 422 }), AUTH_MESSAGES.weakPassword);
  assert.equal(signUpErrorMessage({ code: 'over_email_send_rate_limit', status: 429 }), AUTH_MESSAGES.emailRateLimited);
  assert.equal(signUpErrorMessage({ code: 'signup_disabled', status: 422 }), AUTH_MESSAGES.signupDisabled);
  // The profiles trigger rejects a non-Towson insert as "Database error saving new user".
  assert.equal(signUpErrorMessage({ code: 'unexpected_failure', status: 500, message: 'Database error saving new user' }),
    AUTH_MESSAGES.signupFailed);
  assert.equal(signUpErrorMessage({ name: 'AuthRetryableFetchError', status: 0 }), AUTH_MESSAGES.network);
  assert.equal(resendErrorMessage({ code: 'over_email_send_rate_limit', status: 429 }), AUTH_MESSAGES.emailRateLimited);
  assert.equal(resendErrorMessage({ status: 500 }), AUTH_MESSAGES.resendFailed);
});

test('an already-registered address is detected from an empty identities array (V1)', () => {
  assert.equal(isExistingAccountSignUp({ id: 'u', identities: [] }), true);
  assert.equal(isExistingAccountSignUp({ id: 'u', identities: [{ id: 'i' }] }), false);
  assert.equal(isExistingAccountSignUp({ id: 'u' }), false);
  assert.equal(isExistingAccountSignUp(null), false);
});

test('only verified Towson sessions may enter the app (REQ-01.6, REQ-02.3)', () => {
  assert.equal(checkSessionUser(null), 'none');
  assert.equal(checkSessionUser({ email: good, email_confirmed_at: null }), 'unverified');
  assert.equal(checkSessionUser({ email: good }), 'unverified');
  assert.equal(checkSessionUser({ email: 'x@gmail.com', email_confirmed_at: '2026-11-25T00:00:00Z' }), 'not_towson');
  assert.equal(checkSessionUser({ email: good, email_confirmed_at: '2026-11-25T00:00:00Z' }), 'ok');
});

// ---- session → Express Bearer token ----------------------------------------------------
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  setAuthSessionProvider(null);
  delete process.env.EXPO_PUBLIC_API_URL;
  delete process.env.EXPO_PUBLIC_USE_MOCK_API;
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
});

function fakeAuth(sessions) {
  let calls = 0;
  return {
    get calls() { return calls; },
    async getSession() {
      const next = sessions[Math.min(calls, sessions.length - 1)];
      calls += 1;
      if (next instanceof Error) throw next;
      return { data: { session: next } };
    },
  };
}

test('the Supabase session token is attached to Express requests, refreshed tokens included', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.23:3000/api/v1';
  process.env.EXPO_PUBLIC_USE_MOCK_API = 'false';
  const auth = fakeAuth([{ access_token: 'jwt-1' }, { access_token: 'jwt-2-refreshed' }]);
  setAuthSessionProvider(createSupabaseSessionProvider(auth, () => 'user-uuid'));
  const seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push(init.headers.Authorization);
    return new Response(JSON.stringify({ items: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  await httpApi.getMyListings();
  await httpApi.getListings({});
  assert.deepEqual(seen, ['Bearer jwt-1', 'Bearer jwt-2-refreshed']);
  assert.equal(httpApi.currentUserId(), 'user-uuid');
});

test('no session (or a failing session read) sends no Authorization header', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.23:3000/api/v1';
  process.env.EXPO_PUBLIC_USE_MOCK_API = 'false';
  setAuthSessionProvider(createSupabaseSessionProvider(fakeAuth([null, new Error('storage failed')]), () => null));
  const headers = [];
  globalThis.fetch = async (url, init) => {
    headers.push(init.headers);
    return new Response(JSON.stringify({ items: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  await httpApi.getMyListings();
  await httpApi.getMyListings();
  assert.equal('Authorization' in headers[0], false);
  assert.equal('Authorization' in headers[1], false);
});

test('Supabase config is read from EXPO_PUBLIC_* variables and trimmed', () => {
  assert.equal(isSupabaseConfigured(), false);
  process.env.EXPO_PUBLIC_SUPABASE_URL = ' https://abcd1234.supabase.co/ ';
  assert.equal(isSupabaseConfigured(), false);
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = ' publishable-key ';
  assert.equal(isSupabaseConfigured(), true);
  assert.deepEqual(getSupabaseConfig(), { url: 'https://abcd1234.supabase.co', anonKey: 'publishable-key' });
});

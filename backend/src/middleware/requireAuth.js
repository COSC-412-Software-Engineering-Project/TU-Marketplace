'use strict';

const { unauthenticated, emailNotVerified } = require('../lib/errors');

/**
 * requireAuth (contract §4.1).
 * 1. Read "Authorization: Bearer <token>" → 401 if missing.
 * 2. Ask Supabase whether the token is valid → 401 if invalid/expired.
 * 3. Email not confirmed → 403 EMAIL_NOT_VERIFIED.
 * 4. Set req.user = { id, email }, req.accessToken, req.db (supabase-js client that sends the
 *    student's token, so RLS applies) and req.repo (listings data access built on req.db).
 *
 * @param {object} deps
 * @param {(token: string) => Promise<object|null>} deps.getUser   returns the Supabase user or null
 * @param {(token: string) => object} [deps.makeDb]                 per-request supabase-js client
 * @param {(db: object, token: string) => object} deps.makeRepo     repository for that client/token
 */
function requireAuth({ getUser, makeDb, makeRepo }) {
  return async function requireAuthMiddleware(req, res, next) {
    const header = req.get('authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    if (!match || !match[1].trim()) {
      return next(unauthenticated('Missing access token. Log in again.'));
    }
    const token = match[1].trim();

    let user;
    try {
      user = await getUser(token);
    } catch (err) {
      console.warn('[auth] token check failed:', err && err.message);
      user = null;
    }
    if (!user || !user.id) {
      return next(unauthenticated('Your session has expired. Log in again.'));
    }
    if (!user.email_confirmed_at) {
      return next(emailNotVerified());
    }

    req.user = { id: user.id, email: user.email };
    req.accessToken = token;
    req.db = makeDb ? makeDb(token) : null;
    req.repo = makeRepo(req.db, token);
    return next();
  };
}

module.exports = { requireAuth };

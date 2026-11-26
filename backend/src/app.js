'use strict';

const express = require('express');
const cors = require('cors');

const { errorHandler, notFoundHandler } = require('./lib/errors');
const { requireAuth } = require('./middleware/requireAuth');
const { meRouter } = require('./routes/me');
const { lookupsRouter } = require('./routes/lookups');
const { listingsRouter } = require('./routes/listings');
const { createListingsService } = require('./services/listingsService');

/**
 * require() a route module that may not exist yet on this branch. Only a missing file is
 * tolerated; any other error inside the module (syntax error, missing package) is thrown.
 */
function optionalRoute(modulePath) {
  let resolved;
  try {
    resolved = require.resolve(modulePath);
  } catch (err) {
    if (err.code === 'MODULE_NOT_FOUND') return null; // file not on this branch yet
    throw err;
  }
  const mod = require(resolved);
  return mod && (mod.router || mod.default || mod);
}

/**
 * Build the Express app. Everything that talks to the network is injected, so tests
 * can run the real routes against fakes (no Supabase project needed).
 *
 * @param {object} deps
 * @param {string} deps.supabaseUrl
 * @param {(token: string) => Promise<object|null>} deps.getUser       validate a Supabase JWT
 * @param {(token: string) => object} deps.makeDb                      per-request supabase-js client (req.db)
 * @param {(db: object, token: string) => object} deps.makeRepo        RLS-scoped repository (req.repo)
 * @param {(url: string) => Promise<{exists:boolean,size:number|null}>} deps.checkImage
 * @param {(protectedRouter: import('express').Router) => void} [deps.registerExtraRoutes]
 *        Hook for R4 (search history, recommendations): mount routes that need auth.
 */
function createApp(deps) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors()); // only matters for Expo web; Expo Go on a phone ignores CORS
  app.use(express.json({ limit: '100kb' }));

  const api = express.Router();

  // 0. GET /health: no auth. Open http://<laptop-IP>:3000/api/v1/health in Safari on the iPhone.
  api.get('/health', (req, res) => res.json({ status: 'ok' }));

  // Everything below requires "Authorization: Bearer <Supabase access token>".
  const authed = express.Router();
  authed.use(requireAuth({ getUser: deps.getUser, makeDb: deps.makeDb, makeRepo: deps.makeRepo }));

  const listingsService = createListingsService({
    supabaseUrl: deps.supabaseUrl,
    bucket: deps.bucket,
    maxImageBytes: deps.maxImageBytes,
    checkImage: deps.checkImage,
  });

  authed.use('/me', meRouter());
  authed.use('/', lookupsRouter());
  authed.use('/listings', listingsRouter({ listingsService }));

  // R4 (Bahram): 11. POST /search-history, 12. GET /recommendations.
  // Loaded automatically once his files are in src/routes/ (branch feature/r4-search-ai).
  // His routes use req.db and req.user, which requireAuth sets.
  const searchHistory = optionalRoute('./routes/searchHistory');
  const recommendations = optionalRoute('./routes/recommendations');
  if (searchHistory) authed.use('/search-history', searchHistory);
  if (recommendations) authed.use('/recommendations', recommendations);

  // Extra hook (tests, future routes).
  if (typeof deps.registerExtraRoutes === 'function') deps.registerExtraRoutes(authed, deps);

  api.use(authed);
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };

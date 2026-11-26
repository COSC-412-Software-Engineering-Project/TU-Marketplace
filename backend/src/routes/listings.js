'use strict';

const express = require('express');
const { validationError, notFound } = require('../lib/errors');
const { toApiListing, parseListingId } = require('../mappers/listing');
const { CATEGORIES } = require('../validation/listing');

/** Strip characters that have special meaning in the PostgREST .or() filter (contract §7, endpoint 4). */
function sanitizeSearch(q) {
  return q.replace(/[,()%_\\*"]/g, ' ').replace(/\s+/g, ' ').trim();
}

const single = (v) => (Array.isArray(v) ? v[0] : v);

function parseListQuery(query) {
  const fields = {};

  let q = single(query.q);
  q = typeof q === 'string' ? q.trim() : '';
  if (q.length > 200) fields.q = 'Search text must be 200 characters or fewer.';

  let category = single(query.category);
  if (category === undefined || category === '') category = null;
  else if (!CATEGORIES.includes(category)) fields.category = 'Select a category.';

  let limit = single(query.limit);
  if (limit === undefined || limit === '') limit = 50;
  else if (!/^\d+$/.test(String(limit)) || Number(limit) < 1 || Number(limit) > 100) {
    fields.limit = 'limit must be an integer from 1 to 100.';
  } else limit = Number(limit);

  if (Object.keys(fields).length) throw validationError(fields);
  return { q: q ? sanitizeSearch(q) : '', category, limit };
}

function listingsRouter({ listingsService }) {
  const router = express.Router();

  // 4. GET /listings: browse, search, filter Available listings. Never records history.
  router.get('/', async (req, res) => {
    const { q, category, limit } = parseListQuery(req.query);
    const rows = await req.repo.listAvailable({ q, category, limit });
    res.json({ items: rows.map(toApiListing) });
  });

  // 5. GET /listings/:id: Sold listings are visible only to their owner (RLS → null → 404).
  router.get('/:id', async (req, res) => {
    const id = parseListingId(req.params.id);
    const row = await req.repo.getListing(id);
    if (!row) throw notFound('This listing is no longer available.');
    res.json(toApiListing(row));
  });

  // 7. POST /listings
  router.post('/', async (req, res) => {
    const listing = await listingsService.create(req.repo, req.user, req.body);
    res.status(201).json(listing);
  });

  // 8. PUT /listings/:id
  router.put('/:id', async (req, res) => {
    const id = parseListingId(req.params.id);
    const listing = await listingsService.update(req.repo, req.user, id, req.body);
    res.json(listing);
  });

  // 9. PATCH /listings/:id/status
  router.patch('/:id/status', async (req, res) => {
    const id = parseListingId(req.params.id);
    const listing = await listingsService.markSold(req.repo, req.user, id, req.body);
    res.json(listing);
  });

  // 10. DELETE /listings/:id
  router.delete('/:id', async (req, res) => {
    const id = parseListingId(req.params.id);
    await listingsService.remove(req.repo, req.user, id);
    res.status(204).end();
  });

  return router;
}

module.exports = { listingsRouter, sanitizeSearch, parseListQuery };

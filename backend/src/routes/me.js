'use strict';

const express = require('express');
const { validationError, notFound } = require('../lib/errors');
const { toApiListing, toApiProfile } = require('../mappers/listing');
const { STATUSES } = require('../validation/listing');

function meRouter() {
  const router = express.Router();

  // 1. GET /me
  router.get('/', async (req, res) => {
    const row = await req.repo.getProfile(req.user.id);
    if (!row) throw notFound('Profile not found.');
    res.json(toApiProfile(row));
  });

  // 6. GET /me/listings: Available + Sold, newest first (REQ-10.5)
  router.get('/listings', async (req, res) => {
    let status = Array.isArray(req.query.status) ? req.query.status[0] : req.query.status;
    if (status === undefined || status === '') status = null;
    else if (!STATUSES.includes(status)) {
      throw validationError({ status: 'status must be "Available" or "Sold".' });
    }
    const rows = await req.repo.listBySeller(req.user.id, status);
    res.json({ items: rows.map(toApiListing) });
  });

  return router;
}

module.exports = { meRouter };

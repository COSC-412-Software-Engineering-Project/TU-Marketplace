'use strict';

const express = require('express');

function lookupsRouter() {
  const router = express.Router();

  // 2. GET /categories
  router.get('/categories', async (req, res) => {
    const rows = await req.repo.listCategories();
    res.json({ items: rows.map((r) => ({ id: r.category_id, name: r.name })) });
  });

  // 3. GET /meetup-locations
  router.get('/meetup-locations', async (req, res) => {
    const rows = await req.repo.listMeetupLocations();
    res.json({
      items: rows.map((r) => ({ id: r.location_id, name: r.name, description: r.description ?? null })),
    });
  });

  return router;
}

module.exports = { lookupsRouter };

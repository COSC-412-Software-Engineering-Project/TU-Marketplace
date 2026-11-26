# TU Marketplace

TU Marketplace is a mobile marketplace application designed for the Towson University community. This application will connect Towson-affiliated buyers and sellers by allowing users to create, browse, and search local marketplace listings and contact other members of the university community.

## Team Members

- Muhammad Abdullah Zia
- Franklin Bolanos Llerena
- Bahram Faisal Rahmani
- Alana Walsh
- Joel Kezaala

## Course

COSC 412 - Software Engineering  
Fall 2026

---

## Backend (Express API)

**Language (T3): JavaScript (CommonJS), Node 22.**
Owners: R3 Muhammad (listings core, endpoints 0–10), R4 Bahram (search history, recommendations, AI, tests).
Contract: `docs/api-integration-contract.md` (the source of truth for every URL, field and status code).

### Run it

```bash
cd backend
npm install
cp .env.example .env        # then fill in SUPABASE_URL and SUPABASE_ANON_KEY (from Joel / R2)
npm run dev                 # restarts on file changes; use `npm start` for the demo
```

The server prints its network address, for example `http://192.168.1.23:3000/api/v1`.
Put that in `frontend/.env` as `EXPO_PUBLIC_API_URL`, then restart Expo with `npx expo start -c`.

Check that the phone can reach the laptop: open `http://<laptop-IP>:3000/api/v1/health` in Safari on the iPhone. You should see `{"status":"ok"}`.
On Windows, allow Node.js through the firewall on *Private* networks.

### Tests

```bash
npm test
```

The tests run the real routes against an in-memory fake of Supabase + RLS (`tests/helpers.js`), so they need no `.env`, no network and no Supabase project.

### Get a token for Postman / curl

```bash
npm run get-token -- demo.seller@students.towson.edu    # asks for the password
curl -H "Authorization: Bearer <token>" http://localhost:3000/api/v1/listings
```

Tokens expire after about an hour. The Postman collection is `api/r3-listings.postman_collection.json` (endpoints 0–10; R4 can merge it into the team collection). Set its `baseUrl` and `token` variables.

### Endpoints

| # | Method | Path | Notes |
|---|---|---|---|
| 0 | GET | `/api/v1/health` | no auth |
| 1 | GET | `/api/v1/me` | profile |
| 2 | GET | `/api/v1/categories` | `model.ts` order |
| 3 | GET | `/api/v1/meetup-locations` | `model.ts` order |
| 4 | GET | `/api/v1/listings?q=&category=&limit=` | Available only, newest first; never records history |
| 5 | GET | `/api/v1/listings/:id` | Sold → only the owner, others get 404 |
| 6 | GET | `/api/v1/me/listings?status=` | Available + Sold |
| 7 | POST | `/api/v1/listings` | 201; 1–4 uploaded photos, each ≤ 5 MB |
| 8 | PUT | `/api/v1/listings/:id` | full replacement; status never changes (FL-3) |
| 9 | PATCH | `/api/v1/listings/:id/status` | body `{ "status": "Sold" }`; 409 if already Sold |
| 10 | DELETE | `/api/v1/listings/:id` | 204; deletes uploaded photo files too |
| 11 | POST | `/api/v1/search-history` | R4; records a submitted search |
| 12 | GET | `/api/v1/recommendations` | R4; AI "Suggested for You" |

All errors use `{ "error": { "code", "message", "fields?" } }`.

### How it's built

```
src/
  server.js                 starts the server (reads .env, wires Supabase)
  app.js                    createApp(deps): routes + middleware; everything external is injected
  config.js                 env vars
  lib/errors.js             ApiError, error helpers, global error handler
  lib/supabase.js           anon client (token check) + per-request client with the student's JWT (D1)
  middleware/requireAuth.js 401 / 403 EMAIL_NOT_VERIFIED; sets req.user and req.repo
  mappers/listing.js        view row → API Listing (id as string, D11); path-ID validator
  validation/listing.js     mirrors frontend validateDraft with identical messages
  services/supabaseRepo.js  every Supabase query (RLS applies; reads go through the listing_details view)
  services/listingsService.js create / edit / mark Sold / delete + image rules (contract §8.3)
  services/imageCheck.js    HEAD request to confirm an upload exists and read its size
  routes/                   health, me, lookups, listings
```

- **No service-role key anywhere.** Express only has the project URL and publishable key, and forwards each student's token so RLS applies.
- **Image rules (§8.3):** on edit, a URL that exactly matches one of the listing's current photos is kept (rule B, so seeded Unsplash photos survive). Anything else must be `<SUPABASE_URL>/storage/v1/object/public/listing-images/<your user id>/<uuid>.<ext>`, must exist (HEAD 200) and be ≤ 5 MB (rule A).
- If `Content-Length` is missing on the HEAD response (check V6), the photo is accepted with `size_bytes = NULL`, and the bucket's own 5 MB limit still applies. A warning is logged.

### Search history and recommendations (R4, Bahram)

`src/app.js` loads `src/routes/searchHistory.js` and `src/routes/recommendations.js` automatically when they exist, and mounts them at `/search-history` and `/recommendations`. `requireAuth` gives every protected route:

- `req.user` = `{ id, email }`
- `req.db` = a supabase-js client that sends the student's token, so RLS applies (D1)
- `req.accessToken` and `req.repo` (the listings data layer)

The `openai` package is already in `package.json`. Search sanitizing for `.or()` filters: `sanitizeSearch()` in `src/routes/listings.js`.

### Verification checks owned by R3

- **V5:** `supabase.rpc('replace_listing_images', …)` with an integer ID and `NULL` entries in `p_paths` / `p_sizes`. Test this by editing the seeded "Office Chair".
- **V6:** HEAD on a public Storage URL returns `Content-Length`.

// Unit tests for the API layer in src/api (api-integration-contract.md §3–§10).
// Run with: node --test tests/listings.test.cjs tests/api.test.cjs
const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
require('./support/register-ts.cjs');

const { buildUrl } = require('../src/api/client.ts');
const { ApiError, parseErrorResponse, userMessage } = require('../src/api/errors.ts');
const { fromApiListing, toApiListingInput, fromApiRecommendations } = require('../src/api/mappers.ts');
const { httpApi } = require('../src/api/http.ts');
const { createMockApi } = require('../src/api/mock.ts');
const { prepareImagesForSave } = require('../src/api/uploads.ts');
const { setAuthSessionProvider } = require('../src/api/auth.ts');
const { isMockApi } = require('../src/api/config.ts');
const { initialListings } = require('../src/listings/mock-data.ts');
const { MOCK_USER_ID, parseDraft, toDraft } = require('../src/listings/model.ts');

const BASE = 'http://192.168.1.23:3000/api/v1';
const sellerId = '7f9d2c1e-3b4a-4c8e-9a51-2f0e6d7b8c90';

function apiListing(overrides = {}) {
  return {
    id: '42', sellerId, title: 'Study Laptop', description: 'Works great.', price: 240,
    category: 'Electronics', condition: 'Good',
    images: ['https://example.supabase.co/storage/v1/object/public/listing-images/u/a.jpg'],
    preferredMeetupLocation: 'University Union', contactEmail: 'jdoe12@students.towson.edu',
    contactPhone: null, status: 'Available', createdAt: '2026-11-20T15:04:05Z', updatedAt: '2026-11-20T15:04:05Z',
    ...overrides,
  };
}

// ---- fake fetch -------------------------------------------------------------------------
let calls;
let replies;
const realFetch = globalThis.fetch;
function reply(status, body) {
  replies.push(() => new Response(body === undefined ? null : JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json' },
  }));
}
beforeEach(() => {
  calls = [];
  replies = [];
  process.env.EXPO_PUBLIC_API_URL = `${BASE}/`;
  process.env.EXPO_PUBLIC_USE_MOCK_API = 'false';
  setAuthSessionProvider({ getAccessToken: async () => 'test-jwt', getUserId: () => sellerId });
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body ? JSON.parse(init.body) : undefined });
    const next = replies.shift();
    if (!next) throw new Error('unexpected fetch');
    return next();
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  setAuthSessionProvider(null);
  delete process.env.EXPO_PUBLIC_API_URL;
  delete process.env.EXPO_PUBLIC_USE_MOCK_API;
});

// ---- config / URL building --------------------------------------------------------------
test('mock mode: explicit flag wins; otherwise mock only when no API URL is configured', () => {
  process.env.EXPO_PUBLIC_USE_MOCK_API = 'true';
  assert.equal(isMockApi(), true);
  process.env.EXPO_PUBLIC_USE_MOCK_API = 'false';
  assert.equal(isMockApi(), false);
  delete process.env.EXPO_PUBLIC_USE_MOCK_API;
  assert.equal(isMockApi(), false); // URL is set in beforeEach
  delete process.env.EXPO_PUBLIC_API_URL;
  assert.equal(isMockApi(), true);
});

test('buildUrl encodes values and omits empty query parameters', () => {
  assert.equal(buildUrl(BASE, '/listings', { q: 'desk lamp', category: 'Dorm Supplies', limit: undefined, x: '' }),
    `${BASE}/listings?q=desk%20lamp&category=Dorm%20Supplies`);
  assert.equal(buildUrl(BASE, 'health'), `${BASE}/health`);
});

// ---- mapping ----------------------------------------------------------------------------
test('fromApiListing keeps the frontend Listing shape: string ids, numeric price, null contacts removed', () => {
  const listing = fromApiListing(apiListing({ id: 42, price: '14.50', contactEmail: null, contactPhone: '202-555-0101' }));
  assert.equal(listing.id, '42');
  assert.equal(listing.price, 14.5);
  assert.equal('contactEmail' in listing, false);
  assert.equal(listing.contactPhone, '202-555-0101');
  assert.equal('updatedAt' in listing, false);
});

test('toApiListingInput sends cleared contacts as null (full replacement) and trims text', () => {
  const body = toApiListingInput({ ...parseDraft(toDraft(initialListings[0])), title: '  Laptop  ', contactPhone: undefined, contactEmail: '  a@b.co ' });
  assert.equal(body.title, 'Laptop');
  assert.equal(body.contactEmail, 'a@b.co');
  assert.equal(body.contactPhone, null);
  assert.ok('contactPhone' in JSON.parse(JSON.stringify(body)));
  for (const field of ['id', 'sellerId', 'status', 'createdAt']) assert.equal(field in body, false);
});

test('fromApiRecommendations maps listing items', () => {
  const result = fromApiRecommendations({ state: 'ok', basedOn: ['lamp'], expandedTerms: ['lamp', 'light'], items: [apiListing()], message: null });
  assert.equal(result.items[0].id, '42');
  assert.deepEqual(result.expandedTerms, ['lamp', 'light']);
});

// ---- error parsing ----------------------------------------------------------------------
test('parseErrorResponse reads the contract error shape and keeps only known form fields', () => {
  const error = parseErrorResponse(400, { error: { code: 'VALIDATION_ERROR', message: 'One or more fields are invalid.', fields: { price: 'Bad price', hacker: 'x' } } });
  assert.ok(error instanceof ApiError);
  assert.equal(error.status, 400);
  assert.equal(error.code, 'VALIDATION_ERROR');
  assert.deepEqual(error.fields, { price: 'Bad price' });
});

test('parseErrorResponse falls back to the status code when the body is not standard', () => {
  const error = parseErrorResponse(404, 'Not Found');
  assert.equal(error.code, 'NOT_FOUND');
  assert.equal(error.message, 'This listing is no longer available.');
  assert.equal(parseErrorResponse(503, null).code, 'INTERNAL');
  assert.equal(userMessage(new Error('boom'), 'fallback'), 'fallback');
});

// ---- HTTP endpoints ---------------------------------------------------------------------
test('GET /listings sends the Bearer token, trimmed q, omits "All" and maps items', async () => {
  reply(200, { items: [apiListing()] });
  const items = await httpApi.getListings({ q: '  laptop  ', category: 'All' });
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url, `${BASE}/listings?q=laptop`);
  assert.equal(calls[0].headers.Authorization, 'Bearer test-jwt');
  assert.equal(items[0].id, '42');
});

test('GET /listings with a category and no search text', async () => {
  reply(200, { items: [] });
  await httpApi.getListings({ q: '', category: 'Textbooks' });
  assert.equal(calls[0].url, `${BASE}/listings?category=Textbooks`);
});

test('no Authorization header when signed out; /health never sends one', async () => {
  setAuthSessionProvider(null);
  reply(200, { items: [] });
  await httpApi.getMyListings();
  assert.equal('Authorization' in calls[0].headers, false);
  setAuthSessionProvider({ getAccessToken: async () => 'test-jwt', getUserId: () => sellerId });
  reply(200, { status: 'ok' });
  await httpApi.health();
  assert.equal('Authorization' in calls[1].headers, false);
  assert.equal(calls[1].url, `${BASE}/health`);
});

test('GET /listings/:id and GET /me/listings?status=', async () => {
  reply(200, apiListing({ id: '7' }));
  reply(200, { items: [apiListing({ status: 'Sold' })] });
  assert.equal((await httpApi.getListing('7')).id, '7');
  const mine = await httpApi.getMyListings('Sold');
  assert.equal(calls[0].url, `${BASE}/listings/7`);
  assert.equal(calls[1].url, `${BASE}/me/listings?status=Sold`);
  assert.equal(mine[0].status, 'Sold');
});

test('POST /listings and PUT /listings/:id send the ListingInput body', async () => {
  const input = parseDraft(toDraft({ ...initialListings[0], images: ['https://x.test/a.jpg'] }));
  reply(201, apiListing({ id: '43' }));
  reply(200, apiListing({ id: '43', title: 'Edited' }));
  assert.equal((await httpApi.createListing(input)).id, '43');
  assert.equal((await httpApi.updateListing('43', { ...input, title: 'Edited' })).title, 'Edited');
  assert.deepEqual([calls[0].method, calls[0].url], ['POST', `${BASE}/listings`]);
  assert.deepEqual([calls[1].method, calls[1].url], ['PUT', `${BASE}/listings/43`]);
  assert.equal(calls[1].headers['Content-Type'], 'application/json');
  assert.equal(calls[1].body.contactPhone, null);
  assert.equal('status' in calls[1].body, false);
});

test('PATCH /listings/:id/status sends {"status":"Sold"}', async () => {
  reply(200, apiListing({ status: 'Sold' }));
  const listing = await httpApi.markSold('42');
  assert.deepEqual([calls[0].method, calls[0].url, calls[0].body], ['PATCH', `${BASE}/listings/42/status`, { status: 'Sold' }]);
  assert.equal(listing.status, 'Sold');
});

test('DELETE /listings/:id resolves on 204 and on 404 (already deleted), rejects on 403', async () => {
  reply(204);
  reply(404, { error: { code: 'NOT_FOUND', message: 'Gone' } });
  reply(403, { error: { code: 'FORBIDDEN', message: "You can't modify this listing." } });
  await httpApi.deleteListing('42');
  await httpApi.deleteListing('42');
  await assert.rejects(httpApi.deleteListing('42'), error => error.code === 'FORBIDDEN' && error.status === 403);
  assert.equal(calls[0].method, 'DELETE');
});

test('validation errors surface as ApiError with form fields', async () => {
  reply(400, { error: { code: 'VALIDATION_ERROR', message: 'One or more fields are invalid.', fields: { images: 'Add at least one photo.' } } });
  await assert.rejects(httpApi.createListing(parseDraft(toDraft(initialListings[0]))),
    error => error instanceof ApiError && error.fields.images === 'Add at least one photo.');
});

test('409 ALREADY_SOLD is reported with its code', async () => {
  reply(409, { error: { code: 'ALREADY_SOLD', message: 'This listing is already marked as sold.' } });
  await assert.rejects(httpApi.markSold('42'), error => error.code === 'ALREADY_SOLD');
});

test('POST /search-history: records trimmed queries, sends null for "All", skips short queries without a request', async () => {
  reply(201, { recorded: true });
  assert.equal(await httpApi.recordSearch('  desk lamp ', 'All'), true);
  assert.deepEqual(calls[0].body, { query: 'desk lamp', category: null });
  assert.equal(await httpApi.recordSearch(' a ', 'Textbooks'), false);
  assert.equal(calls.length, 1);
});

test('GET /recommendations, /me, /categories and /meetup-locations', async () => {
  reply(200, { state: 'fallback', basedOn: ['lamp'], expandedTerms: ['lamp'], items: [apiListing()], message: 'Showing results for your recent searches.' });
  reply(200, { id: sellerId, email: 'jdoe12@students.towson.edu', displayName: 'jdoe12', createdAt: '2026-11-17T14:00:00Z' });
  reply(200, { items: [{ id: 1, name: 'Electronics' }] });
  reply(200, { items: [{ id: 1, name: 'University Union', description: null }] });
  const recs = await httpApi.getRecommendations(10);
  assert.equal(calls[0].url, `${BASE}/recommendations?limit=10`);
  assert.equal(recs.state, 'fallback');
  assert.equal((await httpApi.getMe()).displayName, 'jdoe12');
  assert.equal((await httpApi.getCategories())[0].name, 'Electronics');
  assert.equal((await httpApi.getMeetupLocations())[0].name, 'University Union');
});

test('network failures and missing configuration become ApiErrors', async () => {
  globalThis.fetch = async () => { throw new TypeError('Network request failed'); };
  await assert.rejects(httpApi.getListings(), error => error.code === 'NETWORK_ERROR' && error.status === 0);
  delete process.env.EXPO_PUBLIC_API_URL;
  await assert.rejects(httpApi.getListings(), error => error.code === 'CONFIG_ERROR');
});

test('prepareImagesForSave: HTTP mode keeps https photos and refuses local URIs under "images"', async () => {
  assert.deepEqual(await prepareImagesForSave(['https://images.unsplash.com/a.jpg']), ['https://images.unsplash.com/a.jpg']);
  await assert.rejects(prepareImagesForSave(['file:///photo.jpg']), error => error.code === 'UPLOAD_NOT_AVAILABLE' && Boolean(error.fields.images));
  process.env.EXPO_PUBLIC_USE_MOCK_API = 'true';
  assert.deepEqual(await prepareImagesForSave(['file:///photo.jpg']), ['file:///photo.jpg']);
});

// ---- mock mode --------------------------------------------------------------------------
test('mock feed: Available only, newest first, title/description search, category filter', async () => {
  const mock = createMockApi();
  const feed = await mock.getListings();
  assert.ok(feed.length > 0 && feed.every(item => item.status === 'Available'));
  assert.deepEqual(feed.map(item => item.createdAt), [...feed.map(item => item.createdAt)].sort().reverse());
  assert.deepEqual((await mock.getListings({ q: '  LAPTOP ' })).map(item => item.title), ['Study Laptop']);
  assert.equal((await mock.getListings({ q: 'electronics' })).length, 0); // category name is not searched (REQ-04.3)
  assert.ok((await mock.getListings({ category: 'Dorm Supplies' })).every(item => item.category === 'Dorm Supplies'));
  assert.equal((await mock.getListings({ q: 'hoodie' })).length, 0); // Sold
});

test('mock My Listings returns both statuses for the mock student', async () => {
  const mine = await createMockApi().getMyListings();
  assert.ok(mine.every(item => item.sellerId === MOCK_USER_ID));
  assert.deepEqual(new Set(mine.map(item => item.status)), new Set(['Available', 'Sold']));
});

test('mock create → visible in feed and My Listings; edit of a Sold listing keeps it Sold', async () => {
  const mock = createMockApi();
  const created = await mock.createListing(parseDraft(toDraft(initialListings[0])));
  assert.equal(created.status, 'Available');
  assert.equal(created.sellerId, MOCK_USER_ID);
  assert.ok((await mock.getListings()).some(item => item.id === created.id));
  const sold = initialListings.find(item => item.status === 'Sold');
  const edited = await mock.updateListing(sold.id, { ...parseDraft(toDraft(sold)), title: 'Renamed hoodie', contactPhone: undefined, contactEmail: 'me@example.com' });
  assert.equal(edited.status, 'Sold');
  assert.equal(edited.title, 'Renamed hoodie');
  assert.equal('contactPhone' in edited, false);
});

test('mock enforces 1–4 photos, ownership, and 409 when already sold', async () => {
  const mock = createMockApi();
  const input = parseDraft(toDraft(initialListings[0]));
  await assert.rejects(mock.createListing({ ...input, images: [] }), error => error.fields.images === 'Add at least one photo.');
  await assert.rejects(mock.createListing({ ...input, images: ['a', 'b', 'c', 'd', 'e'] }), error => error.fields.images === 'You can add up to 4 photos.');
  const other = initialListings.find(item => item.sellerId !== MOCK_USER_ID);
  await assert.rejects(mock.markSold(other.id), error => error.code === 'FORBIDDEN');
  const own = initialListings.find(item => item.sellerId === MOCK_USER_ID && item.status === 'Available');
  assert.equal((await mock.markSold(own.id)).status, 'Sold');
  await assert.rejects(mock.markSold(own.id), error => error.code === 'ALREADY_SOLD' && error.status === 409);
  assert.ok(!(await mock.getListings()).some(item => item.id === own.id));
});

test('mock delete removes the listing everywhere and treats a repeat as success', async () => {
  const mock = createMockApi();
  const own = initialListings.find(item => item.sellerId === MOCK_USER_ID);
  await mock.deleteListing(own.id);
  await mock.deleteListing(own.id);
  assert.ok(!(await mock.getMyListings()).some(item => item.id === own.id));
  await assert.rejects(mock.getListing(own.id), error => error.code === 'NOT_FOUND');
});

test('mock search history: only 2+ characters, duplicate submissions within 10 minutes ignored', async () => {
  let clock = Date.parse('2026-11-23T12:00:00Z');
  const mock = createMockApi({ now: () => clock });
  assert.equal(await mock.recordSearch('a', 'All'), false);
  assert.equal(await mock.recordSearch('Desk Lamp', 'All'), true);
  assert.equal(await mock.recordSearch('desk lamp', 'All'), false);
  clock += 11 * 60 * 1000;
  assert.equal(await mock.recordSearch('desk lamp', 'All'), true);
});

test('mock recommendations: no_history → matches from recent searches, never your own listings (D9)', async () => {
  const mock = createMockApi();
  assert.equal((await mock.getRecommendations()).state, 'no_history');
  await mock.recordSearch('lamp', 'All');
  const recs = await mock.getRecommendations();
  assert.equal(recs.state, 'fallback');
  assert.deepEqual(recs.items.map(item => item.title), ['Desk Lamp']);
  const own = createMockApi();
  await own.recordSearch('laptop', 'All'); // Study Laptop belongs to the mock student
  assert.equal((await own.getRecommendations()).state, 'no_matches');
});

test('mock returns copies, so callers cannot mutate its data', async () => {
  const mock = createMockApi();
  const [first] = await mock.getListings();
  first.title = 'changed';
  first.images.push('x');
  const again = await mock.getListing(first.id);
  assert.notEqual(again.title, 'changed');
  assert.ok(!again.images.includes('x'));
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { buildTestApp, USERS, validInput, upload, unsplash, PUBLIC_PREFIX } = require('./helpers');
const { MESSAGES } = require('../src/validation/listing');

const auth = (token = 'tok-seller') => ({ Authorization: `Bearer ${token}` });
const MB5 = 5 * 1024 * 1024;

// ---------- 0. health + auth ----------

test('GET /health needs no token', async () => {
  const { app } = buildTestApp();
  const res = await request(app).get('/api/v1/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { status: 'ok' });
});

test('401 without a token, with a bad token; 403 when unverified', async () => {
  const { app } = buildTestApp();
  let res = await request(app).get('/api/v1/listings');
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'UNAUTHENTICATED');
  res = await request(app).get('/api/v1/listings').set(auth('garbage'));
  assert.equal(res.status, 401);
  res = await request(app).get('/api/v1/me').set(auth('tok-unverified'));
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, 'EMAIL_NOT_VERIFIED');
});

test('unknown route and malformed JSON use the standard error shape', async () => {
  const { app } = buildTestApp();
  let res = await request(app).get('/api/v1/nope').set(auth());
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'NOT_FOUND');
  res = await request(app).post('/api/v1/listings').set(auth()).set('Content-Type', 'application/json').send('{bad');
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
});

// ---------- 1–3 ----------

test('GET /me', async () => {
  const { app } = buildTestApp();
  const res = await request(app).get('/api/v1/me').set(auth());
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['createdAt', 'displayName', 'email', 'id']);
  assert.equal(res.body.id, USERS.seller.id);
  assert.equal(res.body.displayName, 'demo.seller');
});

test('GET /categories and /meetup-locations in model.ts order', async () => {
  const { app } = buildTestApp();
  let res = await request(app).get('/api/v1/categories').set(auth());
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.items.map((i) => i.name), ['Electronics', 'Textbooks', 'Furniture', 'Dorm Supplies', 'Clothing', 'Other']);
  assert.equal(typeof res.body.items[0].id, 'number');
  res = await request(app).get('/api/v1/meetup-locations').set(auth());
  assert.equal(res.body.items[0].name, 'University Union');
  assert.ok('description' in res.body.items[0]);
});

// ---------- 4. GET /listings ----------

test('GET /listings: Available only, newest first, string ids, full objects', async () => {
  const { app } = buildTestApp();
  const res = await request(app).get('/api/v1/listings').set(auth('tok-buyer'));
  assert.equal(res.status, 200);
  assert.equal(res.body.items.length, 5);
  assert.ok(res.body.items.every((l) => l.status === 'Available'));
  assert.ok(res.body.items.every((l) => typeof l.id === 'string' && /^\d+$/.test(l.id)));
  assert.equal(res.body.items[0].title, 'Office Chair');
  const keys = ['id', 'sellerId', 'title', 'description', 'price', 'category', 'condition', 'images', 'preferredMeetupLocation', 'contactEmail', 'contactPhone', 'status', 'createdAt', 'updatedAt'];
  assert.deepEqual(Object.keys(res.body.items[0]).sort(), keys.sort());
});

test('GET /listings: owner does not see own Sold listing in the feed', async () => {
  const { app } = buildTestApp();
  const res = await request(app).get('/api/v1/listings').set(auth('tok-seller'));
  assert.ok(!res.body.items.some((l) => l.title === 'Campus Hoodie'));
});

test('GET /listings: search, category, combined, empty', async () => {
  const { app, repos } = buildTestApp();
  let res = await request(app).get('/api/v1/listings').query({ q: 'lamp' }).set(auth('tok-buyer'));
  assert.deepEqual(res.body.items.map((l) => l.title), ['Desk Lamp']);
  res = await request(app).get('/api/v1/listings').query({ q: 'coursework' }).set(auth('tok-buyer'));
  assert.deepEqual(res.body.items.map((l) => l.title), ['Study Laptop']); // description match
  res = await request(app).get('/api/v1/listings').query({ category: 'Dorm Supplies' }).set(auth('tok-buyer'));
  assert.equal(res.body.items.length, 2);
  res = await request(app).get('/api/v1/listings').query({ category: 'Dorm Supplies', q: 'plant' }).set(auth('tok-buyer'));
  assert.deepEqual(res.body.items.map((l) => l.title), ['Dorm Plant']);
  res = await request(app).get('/api/v1/listings').query({ q: 'zzzz' }).set(auth('tok-buyer'));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.items, []);
  res = await request(app).get('/api/v1/listings').query({ q: 'lamp%,(x)' }).set(auth('tok-buyer'));
  assert.equal(repos['tok-buyer'].calls.at(-1).q, 'lamp x');
});

test('GET /listings: bad category / limit → 400', async () => {
  const { app } = buildTestApp();
  let res = await request(app).get('/api/v1/listings').query({ category: 'All' }).set(auth());
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.category, 'Select a category.');
  res = await request(app).get('/api/v1/listings').query({ limit: '0' }).set(auth());
  assert.equal(res.status, 400);
  res = await request(app).get('/api/v1/listings').query({ limit: '101' }).set(auth());
  assert.equal(res.status, 400);
  res = await request(app).get('/api/v1/listings').query({ q: 'x'.repeat(201) }).set(auth());
  assert.equal(res.status, 400);
});

// ---------- 5. GET /listings/:id ----------

test('GET /listings/:id: found, bad id 400, unknown 404, Sold only for owner', async () => {
  const { app } = buildTestApp();
  let res = await request(app).get('/api/v1/listings/2').set(auth('tok-buyer'));
  assert.equal(res.status, 200);
  assert.equal(res.body.id, '2');
  for (const bad of ['abc', '0', '-1', '1.5']) {
    res = await request(app).get(`/api/v1/listings/${bad}`).set(auth());
    assert.equal(res.status, 400, bad);
    assert.equal(res.body.error.message, 'Invalid listing id.');
  }
  res = await request(app).get('/api/v1/listings/999').set(auth());
  assert.equal(res.status, 404);
  res = await request(app).get('/api/v1/listings/6').set(auth('tok-buyer'));
  assert.equal(res.status, 404);
  assert.equal(res.body.error.message, 'This listing is no longer available.');
  res = await request(app).get('/api/v1/listings/6').set(auth('tok-seller'));
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'Sold');
});

// ---------- 6. GET /me/listings ----------

test('GET /me/listings: both statuses, only mine, status filter', async () => {
  const { app } = buildTestApp();
  let res = await request(app).get('/api/v1/me/listings').set(auth('tok-seller'));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.items.map((l) => l.title), ['Office Chair', 'Study Laptop', 'Campus Hoodie']);
  assert.ok(res.body.items.every((l) => l.sellerId === USERS.seller.id));
  res = await request(app).get('/api/v1/me/listings').query({ status: 'Sold' }).set(auth('tok-seller'));
  assert.deepEqual(res.body.items.map((l) => l.title), ['Campus Hoodie']);
  res = await request(app).get('/api/v1/me/listings').query({ status: 'Reserved' }).set(auth('tok-seller'));
  assert.equal(res.status, 400);
  res = await request(app).get('/api/v1/me/listings').set(auth('tok-buyer'));
  assert.deepEqual(res.body.items, []);
});

// ---------- 7. POST /listings ----------

test('POST /listings: 201 with server-set fields; ignores client id/sellerId/status', async () => {
  const { app, files, repos } = buildTestApp();
  const img = upload(USERS.seller.id);
  files.set(img, 123456);
  const res = await request(app).post('/api/v1/listings').set(auth())
    .send(validInput({ images: [img], id: '999', sellerId: USERS.other.id, status: 'Sold', contactPhone: '  ' }));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.id, '7');
  assert.equal(res.body.sellerId, USERS.seller.id);
  assert.equal(res.body.status, 'Available');
  assert.equal(res.body.price, 45.5);
  assert.equal(res.body.contactPhone, null);
  assert.deepEqual(res.body.images, [img]);
  const call = repos['tok-seller'].calls.find((c) => c.fn === 'replaceImages');
  assert.deepEqual(call.paths, [`${USERS.seller.id}/a1b2c3d4-0000-4000-8000-000000000001.jpg`]);
  assert.deepEqual(call.sizes, [123456]);
});

test('POST /listings: 4 photos keep order; field errors use frontend keys', async () => {
  const { app, files } = buildTestApp();
  const imgs = [1, 2, 3, 4].map((n) => upload(USERS.seller.id, `0000000${n}-aaaa.jpg`));
  imgs.forEach((u) => files.set(u, 1000));
  let res = await request(app).post('/api/v1/listings').set(auth()).send(validInput({ images: imgs }));
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.images, imgs);

  res = await request(app).post('/api/v1/listings').set(auth()).send(validInput({ title: ' ', price: -1, images: imgs, contactEmail: null }));
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  assert.equal(res.body.error.fields.title, 'Enter a title.');
  assert.equal(res.body.error.fields.price, MESSAGES.price);
  assert.equal(res.body.error.fields.contactEmail, MESSAGES.contactRequired);
});

test('POST /listings: image rejection cases (FL-1, §8.3)', async () => {
  const { app, files, store } = buildTestApp();
  const before = store.listings.length;
  const mine = (n) => upload(USERS.seller.id, `${n}.jpg`);
  files.set(mine('big'), MB5 + 1);
  files.set(mine('ok1'), 10); files.set(mine('ok2'), 10); files.set(mine('ok3'), 10); files.set(mine('ok4'), 10); files.set(mine('ok5'), 10);
  files.set(upload(USERS.other.id, 'theirs.jpg'), 10);
  files.set(mine('exact5mb'), MB5);

  const cases = [
    [[], MESSAGES.imagesMissing],
    [[mine('ok1'), mine('ok2'), mine('ok3'), mine('ok4'), mine('ok5')], MESSAGES.imagesTooMany],
    [[mine('big')], MESSAGES.imagesTooLarge],
    [['file:///var/mobile/photo.jpg'], MESSAGES.imagesNotUploaded],
    [['ph://ABC'], MESSAGES.imagesNotUploaded],
    [['https://evil.example.com/x.jpg'], MESSAGES.imagesNotUploaded],
    [[upload(USERS.other.id, 'theirs.jpg')], MESSAGES.imagesNotUploaded],
    [[`${PUBLIC_PREFIX}${USERS.seller.id}/../x.jpg`], MESSAGES.imagesNotUploaded],
    [[`${PUBLIC_PREFIX}${USERS.seller.id}/sub/x.jpg`], MESSAGES.imagesNotUploaded],
    [[`${mine('ok1')}?x=1`], MESSAGES.imagesNotUploaded],
    [[mine('never-uploaded')], MESSAGES.imagesUploadMissing],
    [[unsplash('photo-chair')], MESSAGES.imagesNotUploaded], // rule B never applies to create
  ];
  for (const [images, msg] of cases) {
    const res = await request(app).post('/api/v1/listings').set(auth()).send(validInput({ images }));
    assert.equal(res.status, 400, JSON.stringify(images));
    assert.equal(res.body.error.fields.images, msg, JSON.stringify(images));
  }
  assert.equal(store.listings.length, before, 'nothing saved');

  const ok = await request(app).post('/api/v1/listings').set(auth()).send(validInput({ images: [mine('exact5mb')] }));
  assert.equal(ok.status, 201, 'exactly 5 MB is allowed');
});

test('POST /listings: image insert failure rolls back the listing → 500', async () => {
  const { app, files, store } = buildTestApp();
  const img = upload(USERS.seller.id);
  files.set(img, 10);
  store.failReplaceImages = true;
  const before = store.listings.length;
  const res = await request(app).post('/api/v1/listings').set(auth()).send(validInput({ images: [img] }));
  assert.equal(res.status, 500);
  assert.equal(res.body.error.code, 'INTERNAL');
  assert.equal(store.listings.length, before);
});

// ---------- 8. PUT /listings/:id ----------

const chairInput = (images) => validInput({
  title: 'Office Chair', description: 'Comfortable chair, no tears.', price: 25, category: 'Furniture',
  preferredMeetupLocation: 'Science Complex', contactEmail: 'demo.seller@example.com', images,
});

test('PUT: editing seeded "Office Chair" keeps its Unsplash photo (rule B)', async () => {
  const { app, repos } = buildTestApp();
  const res = await request(app).put('/api/v1/listings/5').set(auth()).send(chairInput([unsplash('photo-chair')]));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.price, 25);
  assert.deepEqual(res.body.images, [unsplash('photo-chair')]);
  const call = repos['tok-seller'].calls.find((c) => c.fn === 'replaceImages');
  assert.deepEqual(call.paths, [null]);
  assert.deepEqual(call.sizes, [null]);
});

test('PUT: add a photo, replace a photo, remove all, 5 photos', async () => {
  const { app, files, store } = buildTestApp();
  const n1 = upload(USERS.seller.id, 'new1.jpg');
  files.set(n1, 2000);
  let res = await request(app).put('/api/v1/listings/5').set(auth()).send(chairInput([unsplash('photo-chair'), n1]));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.images, [unsplash('photo-chair'), n1]);

  // Replace: keep only n1 (now an existing photo with a storage path); nothing to delete for Unsplash.
  res = await request(app).put('/api/v1/listings/5').set(auth()).send(chairInput([n1]));
  assert.deepEqual(res.body.images, [n1]);
  assert.deepEqual(store.removedFiles, []);

  res = await request(app).put('/api/v1/listings/5').set(auth()).send(chairInput([]));
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.images, MESSAGES.imagesMissing);

  const more = [2, 3, 4, 5].map((i) => { const u = upload(USERS.seller.id, `n${i}.jpg`); files.set(u, 1); return u; });
  res = await request(app).put('/api/v1/listings/5').set(auth()).send(chairInput([n1, ...more]));
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.images, MESSAGES.imagesTooMany);
});

test('PUT: removed uploaded photo is deleted from Storage', async () => {
  const { app, files, store } = buildTestApp();
  const a = upload(USERS.seller.id, 'aaa.jpg'); const b = upload(USERS.seller.id, 'bbb.jpg');
  files.set(a, 1); files.set(b, 1);
  await request(app).put('/api/v1/listings/5').set(auth()).send(chairInput([a]));
  await request(app).put('/api/v1/listings/5').set(auth()).send(chairInput([b]));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(store.removedFiles, [`${USERS.seller.id}/aaa.jpg`]);
});

test('PUT: Sold listing stays Sold (FL-3); status in body ignored', async () => {
  const { app } = buildTestApp();
  const res = await request(app).put('/api/v1/listings/6').set(auth()).send(validInput({
    title: 'Campus Hoodie (M)', category: 'Clothing', images: [unsplash('photo-hoodie')], status: 'Available',
  }));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.status, 'Sold');
  assert.equal(res.body.title, 'Campus Hoodie (M)');
});

test('PUT: 403 for another user\'s listing, 404 unknown/hidden, 400 bad id', async () => {
  const { app } = buildTestApp();
  let res = await request(app).put('/api/v1/listings/2').set(auth('tok-seller')).send(validInput({ images: [unsplash('photo-lamp')] }));
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, 'FORBIDDEN');
  res = await request(app).put('/api/v1/listings/999').set(auth()).send(validInput());
  assert.equal(res.status, 404);
  res = await request(app).put('/api/v1/listings/6').set(auth('tok-buyer')).send(validInput());
  assert.equal(res.status, 404, 'someone else\'s Sold listing is invisible');
  res = await request(app).put('/api/v1/listings/abc').set(auth()).send(validInput());
  assert.equal(res.status, 400);
});

// ---------- 9. PATCH /listings/:id/status ----------

test('PATCH status: Sold → 200, again → 409, Available → 400, not owner → 403', async () => {
  const { app } = buildTestApp();
  let res = await request(app).patch('/api/v1/listings/1/status').set(auth()).send({ status: 'Available' });
  assert.equal(res.status, 400);
  res = await request(app).patch('/api/v1/listings/1/status').set(auth()).send({});
  assert.equal(res.status, 400);
  res = await request(app).patch('/api/v1/listings/2/status').set(auth()).send({ status: 'Sold' });
  assert.equal(res.status, 403);
  res = await request(app).patch('/api/v1/listings/1/status').set(auth()).send({ status: 'Sold' });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'Sold');
  assert.equal(res.body.id, '1');
  res = await request(app).patch('/api/v1/listings/1/status').set(auth()).send({ status: 'Sold' });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'ALREADY_SOLD');
  // Gone from the public feed, still in My Listings
  res = await request(app).get('/api/v1/listings').set(auth('tok-buyer'));
  assert.ok(!res.body.items.some((l) => l.id === '1'));
  res = await request(app).get('/api/v1/me/listings').set(auth());
  assert.ok(res.body.items.some((l) => l.id === '1' && l.status === 'Sold'));
});

// ---------- 10. DELETE /listings/:id ----------

test('DELETE: 204, then 404; 403 for others; seeded images skipped', async () => {
  const { app, store } = buildTestApp();
  let res = await request(app).delete('/api/v1/listings/2').set(auth('tok-seller'));
  assert.equal(res.status, 403);
  res = await request(app).delete('/api/v1/listings/5').set(auth());
  assert.equal(res.status, 204);
  assert.equal(res.text, '');
  assert.deepEqual(store.removedFiles, []);
  assert.ok(!store.images.some((i) => i.listing_id === 5));
  res = await request(app).delete('/api/v1/listings/5').set(auth());
  assert.equal(res.status, 404);
});

test('DELETE: uploaded photos are removed from Storage', async () => {
  const { app, files, store } = buildTestApp();
  const img = upload(USERS.seller.id, 'zzz.jpg');
  files.set(img, 10);
  const created = await request(app).post('/api/v1/listings').set(auth()).send(validInput({ images: [img] }));
  const res = await request(app).delete(`/api/v1/listings/${created.body.id}`).set(auth());
  assert.equal(res.status, 204);
  assert.deepEqual(store.removedFiles, [`${USERS.seller.id}/zzz.jpg`]);
});

// Unit tests for photo uploads (api-integration-contract.md §8.1–§8.3, FL-1).
// MOCKED: a fake Storage bucket and fake file reader stand in for Supabase Storage and the
// iPhone's photo library. No Supabase project or device is involved. Run with: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./support/register-ts.cjs');

const {
  MAX_PHOTO_BYTES, PHOTO_MESSAGES, PhotoUploadError, checkPickedPhoto, photoType, uploadListingPhotos,
} = require('../src/api/photoUpload.ts');
const { validateDraft, toDraft } = require('../src/listings/model.ts');
const { initialListings } = require('../src/listings/mock-data.ts');
const { createMockApi } = require('../src/api/mock.ts');

const USER = '7f9d2c1e-3b4a-4c8e-9a51-2f0e6d7b8c90';
const PUBLIC = 'https://abcd1234.supabase.co/storage/v1/object/public/listing-images/';
const SEEDED = 'https://images.unsplash.com/photo-1592789705501-f9ae4278a3c9?auto=format&fit=crop&w=900&q=80';

/** Fake `supabase.storage.from('listing-images')`. `failOn` = paths' upload order numbers that fail. */
function fakeBucket({ failOn = [], error = { message: 'network down' }, delays = {} } = {}) {
  const bucket = { uploads: [], removed: [], count: 0 };
  bucket.upload = async (path, body, options) => {
    const n = ++bucket.count;
    if (delays[n]) await new Promise(r => setTimeout(r, delays[n]));
    if (failOn.includes(n)) return { data: null, error };
    bucket.uploads.push({ path, bytes: body.byteLength, ...options });
    return { data: { path }, error: null };
  };
  bucket.getPublicUrl = path => ({ data: { publicUrl: PUBLIC + path } });
  bucket.remove = async paths => { bucket.removed.push(...paths); return { error: null }; };
  return bucket;
}

function deps(bucket, info = {}, overrides = {}) {
  let n = 0;
  return {
    bucket,
    userId: USER,
    readBytes: async () => new ArrayBuffer(1000),
    randomUUID: () => `0000000${++n}-AAAA-4000-8000-00000000000${n}`,
    photoInfo: uri => info[uri],
    ...overrides,
  };
}

const local = n => `file:///var/mobile/photo${n}.jpg`;

test('one valid photo: uploaded to <userId>/<uuid>.jpg and replaced by its public URL', async () => {
  const bucket = fakeBucket();
  const result = await uploadListingPhotos([local(1)], deps(bucket, { [local(1)]: { uri: local(1), mimeType: 'image/jpeg', fileSize: 2000 } }));
  assert.equal(bucket.uploads.length, 1);
  const { path, contentType, upsert } = bucket.uploads[0];
  assert.match(path, new RegExp(`^${USER}/[a-z0-9-]+\\.jpg$`)); // lowercase, the server's rule A name pattern
  assert.equal(contentType, 'image/jpeg');
  assert.equal(upsert, false);
  assert.deepEqual(result.urls, [PUBLIC + path]);
  assert.deepEqual(result.uploadedPaths, [path]);
});

test('four photos keep their order even when uploads finish out of order', async () => {
  // Upload #1 finishes last.
  const bucket = fakeBucket({ delays: { 1: 30 } });
  const images = [local(1), local(2), local(3), local(4)];
  const result = await uploadListingPhotos(images, deps(bucket));
  assert.equal(result.urls.length, 4);
  // randomUUID is called in input order, so URL i must carry UUID number i+1.
  result.urls.forEach((url, i) => assert.ok(url.includes(`0000000${i + 1}-aaaa`), url));
});

test('more than four photos are refused before anything is uploaded', async () => {
  const bucket = fakeBucket();
  await assert.rejects(uploadListingPhotos([1, 2, 3, 4, 5].map(local), deps(bucket)),
    e => e instanceof PhotoUploadError && e.message === PHOTO_MESSAGES.tooMany);
  assert.equal(bucket.count, 0);
});

test('photos over 5 MB are refused, from the picker size or from the bytes read', async () => {
  assert.equal(checkPickedPhoto({ uri: local(1), mimeType: 'image/jpeg', fileSize: MAX_PHOTO_BYTES + 1 }), PHOTO_MESSAGES.tooLarge);
  assert.equal(checkPickedPhoto({ uri: local(1), mimeType: 'image/jpeg', fileSize: MAX_PHOTO_BYTES }), null);
  const bucket = fakeBucket();
  await assert.rejects(uploadListingPhotos([local(1)], deps(bucket, {}, { readBytes: async () => new ArrayBuffer(MAX_PHOTO_BYTES + 1) })),
    e => e.message === PHOTO_MESSAGES.tooLarge);
  assert.equal(bucket.count, 0);
  // Storage's own 5 MB limit answers 413.
  const limited = fakeBucket({ failOn: [1], error: { statusCode: '413', message: 'The object exceeded the maximum allowed size' } });
  await assert.rejects(uploadListingPhotos([local(1)], deps(limited)), e => e.message === PHOTO_MESSAGES.tooLarge);
});

test('file types: bucket types get lowercase extensions; others are refused', () => {
  assert.deepEqual(photoType({ uri: 'x', mimeType: 'image/HEIC' }), { contentType: 'image/heic', ext: 'heic' });
  assert.deepEqual(photoType({ uri: 'x', mimeType: 'image/png' }), { contentType: 'image/png', ext: 'png' });
  assert.deepEqual(photoType({ uri: 'file:///a/IMG_1.JPEG' }), { contentType: 'image/jpeg', ext: 'jpg' });
  assert.deepEqual(photoType({ uri: 'file:///a/noext' }), { contentType: 'image/jpeg', ext: 'jpg' }); // contract fallback
  assert.equal(photoType({ uri: 'x', mimeType: 'image/gif' }), null);
  assert.equal(photoType({ uri: 'file:///a/clip.mov' }), null);
  assert.equal(checkPickedPhoto({ uri: 'x', mimeType: 'video/quicktime' }), PHOTO_MESSAGES.badType);
});

test('an upload failure stops the save and removes the photos this attempt already uploaded', async () => {
  const bucket = fakeBucket({ failOn: [3] });
  await assert.rejects(uploadListingPhotos([local(1), local(2), local(3)], deps(bucket)),
    e => e instanceof PhotoUploadError && e.message === PHOTO_MESSAGES.uploadFailed);
  assert.equal(bucket.uploads.length, 2);
  assert.deepEqual([...bucket.removed].sort(), bucket.uploads.map(u => u.path).sort());
  // A file that can't be read (e.g. iCloud photo offline) is an upload failure too.
  await assert.rejects(uploadListingPhotos([local(1)], deps(fakeBucket(), {}, { readBytes: async () => { throw new Error('io'); } })),
    e => e.message === PHOTO_MESSAGES.uploadFailed);
  // No session → nothing is uploaded.
  const none = fakeBucket();
  await assert.rejects(uploadListingPhotos([local(1)], deps(none, {}, { userId: '' })), e => e.message === PHOTO_MESSAGES.notSignedIn);
  assert.equal(none.count, 0);
});

test('editing: existing https photos (seeded Unsplash included) are kept exactly; only new ones upload', async () => {
  const bucket = fakeBucket();
  const existing = PUBLIC + `${USER}/old-photo.jpg`;
  const result = await uploadListingPhotos([SEEDED, local(1), existing], deps(bucket));
  assert.equal(bucket.uploads.length, 1);
  assert.equal(result.urls[0], SEEDED); // byte-for-byte, query string included (contract §8.3 rule B)
  assert.equal(result.urls[2], existing);
  assert.ok(result.urls[1].startsWith(PUBLIC + USER + '/'));
  assert.deepEqual(result.uploadedPaths, [bucket.uploads[0].path]);
});

test('form validation: zero photos and more than four photos are refused; one and four are fine', () => {
  const base = toDraft(initialListings[0]);
  assert.equal(validateDraft({ ...base, images: [] }).images, 'Add at least one photo.');
  assert.equal(validateDraft({ ...base, images: [local(1)] }).images, undefined);
  assert.equal(validateDraft({ ...base, images: [1, 2, 3, 4].map(local) }).images, undefined);
  assert.equal(validateDraft({ ...base, images: [1, 2, 3, 4, 5].map(local) }).images, 'You can add up to 4 photos.');
});

test('listing creation sends the uploaded URLs in order (mock API stands in for Express)', async () => {
  const bucket = fakeBucket();
  const { urls } = await uploadListingPhotos([local(1), local(2)], deps(bucket));
  const api = createMockApi({ seed: [] });
  const created = await api.createListing({
    title: 'Mini Fridge', description: 'Works.', price: 45, category: 'Dorm Supplies', condition: 'Good',
    preferredMeetupLocation: 'West Village', contactEmail: 'me@students.towson.edu', images: urls,
  });
  assert.deepEqual(created.images, urls);
  assert.equal(created.status, 'Available');
});

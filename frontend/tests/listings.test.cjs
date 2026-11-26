const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

// Compile the pure domain modules in memory using the existing TypeScript dependency.
require.extensions['.ts'] = (module, filename) => {
  const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  module._compile(result.outputText, filename);
};
const { toDraft, validateDraft, parseDraft, availableListings, updateOwnedListing, deleteOwnedListing, MOCK_USER_ID } = require('../src/listings/model.ts');
const { initialListings } = require('../src/listings/mock-data.ts');
const draft = () => toDraft(initialListings[0]);

test('all sample listings meet the form requirements and include photos and contact', () => {
  for (const listing of initialListings) assert.deepEqual(validateDraft(toDraft(listing)), {});
});
test('empty form reports each required field', () => {
  assert.deepEqual(Object.keys(validateDraft(toDraft())).sort(), ['title', 'description', 'price', 'category', 'condition', 'images', 'preferredMeetupLocation', 'contactEmail'].sort());
});
test('price accepts zero and decimals; rejects negative, nonfinite and malformed input', () => {
  for (const price of ['0', '0.00', '14.50', '.50']) assert.equal(validateDraft({ ...draft(), price }).price, undefined);
  for (const price of ['', ' ', '-1', 'NaN', 'Infinity', '1e3', '12usd', '1.234']) assert.ok(validateDraft({ ...draft(), price }).price);
});
test('dropdown fields reject arbitrary values and images cannot be empty', () => {
  const errors = validateDraft({ ...draft(), category: 'Dorm', condition: 'Broken', preferredMeetupLocation: 'Anywhere', images: [] });
  for (const field of ['category', 'condition', 'preferredMeetupLocation', 'images']) assert.ok(errors[field]);
  assert.equal(parseDraft({ ...draft(), images: [] }), null);
});
test('email-only, phone-only and both contacts work; malformed optional contacts still fail', () => {
  for (const contacts of [{ contactEmail: 'seller@example.com', contactPhone: '' }, { contactEmail: '', contactPhone: '+1 (202) 555-0101' }, { contactEmail: 'seller@example.com', contactPhone: '202-555-0101' }]) {
    assert.deepEqual(validateDraft({ ...draft(), ...contacts }), {});
  }
  assert.ok(validateDraft({ ...draft(), contactEmail: 'bad', contactPhone: '202-555-0101' }).contactEmail);
  assert.ok(validateDraft({ ...draft(), contactPhone: 'call me' }).contactPhone);
  assert.ok(validateDraft({ ...draft(), contactEmail: ' ', contactPhone: '' }).contactEmail);
});
test('create input normalizes text and does not expose editable identity/status fields', () => {
  const input = parseDraft({ ...draft(), title: '  My item  ', contactPhone: ' ' });
  assert.equal(input.title, 'My item');
  assert.equal(input.contactPhone, undefined);
  assert.equal(typeof input.price, 'number');
  for (const field of ['id', 'sellerId', 'createdAt', 'status']) assert.equal(field in input, false);
});
test('feed combines search/category filters and excludes sold items', () => {
  assert.ok(availableListings(initialListings, 'All', '').every(item => item.status === 'Available'));
  assert.equal(availableListings(initialListings, 'Electronics', '  STUDY  ').length, 1);
  assert.equal(availableListings(initialListings, 'Textbooks', 'study laptop').length, 0);
  assert.equal(availableListings(initialListings, 'All', 'campus hoodie').length, 0);
});
test('create/edit/sold/delete lifecycle keeps ownership and immutable metadata', () => {
  const listing = { ...parseDraft(draft()), id: 'new-item', sellerId: MOCK_USER_ID, status: 'Available', createdAt: '2026-11-05T12:00:00Z' };
  let listings = [listing, ...initialListings];
  assert.ok(availableListings(listings, 'All', '').some(item => item.id === listing.id));
  listings = updateOwnedListing(listings, listing.id, MOCK_USER_ID, { ...parseDraft(draft()), title: 'Updated item', images: ['file:///replacement.jpg'] });
  assert.equal(listings[0].title, 'Updated item');
  assert.equal(listings[0].createdAt, listing.createdAt);
  listings = updateOwnedListing(listings, listing.id, MOCK_USER_ID, { status: 'Sold' });
  assert.ok(!availableListings(listings, 'All', '').some(item => item.id === listing.id));
  assert.equal(listings.find(item => item.id === listing.id).status, 'Sold');
  listings = deleteOwnedListing(listings, listing.id, MOCK_USER_ID);
  assert.ok(!listings.some(item => item.id === listing.id));
});
test('another seller cannot mutate a listing; editing sold items preserves sold status', () => {
  assert.deepEqual(updateOwnedListing(initialListings, 'demo-2', MOCK_USER_ID, { status: 'Sold' }), initialListings);
  assert.deepEqual(deleteOwnedListing(initialListings, 'demo-2', MOCK_USER_ID), initialListings);
  const sold = initialListings.find(item => item.status === 'Sold');
  const changed = updateOwnedListing(initialListings, sold.id, MOCK_USER_ID, parseDraft(toDraft(sold)));
  assert.equal(changed.find(item => item.id === sold.id).status, 'Sold');
});

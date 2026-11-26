'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { toApiListing, parseListingId } = require('../src/mappers/listing');
const { validateListingInput, MESSAGES, CATEGORIES, MEETUP_LOCATIONS } = require('../src/validation/listing');
const { sanitizeSearch } = require('../src/routes/listings');
const { createImageChecker } = require('../src/services/imageCheck');

test('mapper: listing_id 42 → "42", snake_case → camelCase, nulls kept', () => {
  const api = toApiListing({
    listing_id: 42, seller_id: 'u-1', title: 'T', description: 'D', price: '14.50',
    category: 'Electronics', item_condition: 'Good', meetup_location: 'Cook Library',
    contact_email: null, contact_phone: '202-555-0101', status: 'Available',
    created_at: '2026-11-01T12:00:00+00:00', updated_at: '2026-11-01T12:00:00+00:00',
    images: ['https://x/a.jpg'],
  });
  assert.equal(api.id, '42');
  assert.equal(typeof api.id, 'string');
  assert.equal(api.price, 14.5);
  assert.equal(api.condition, 'Good');
  assert.equal(api.preferredMeetupLocation, 'Cook Library');
  assert.equal(api.contactEmail, null);
  assert.ok('contactEmail' in api);
  assert.equal(api.createdAt, '2026-11-01T12:00:00.000Z');
  assert.deepEqual(api.images, ['https://x/a.jpg']);
});

test('path id validator (D11)', () => {
  assert.equal(parseListingId('42'), 42);
  assert.equal(parseListingId('1'), 1);
  for (const bad of ['abc', '0', '-1', '1.5', '01', '', '1e3', ' 1', '1234567890123456789']) {
    assert.throws(() => parseListingId(bad), (e) => e.status === 400 && e.message === 'Invalid listing id.', bad);
  }
});

const valid = () => ({
  title: 'Lamp', description: 'Bright', price: 10, category: 'Dorm Supplies', condition: 'Good',
  images: ['https://x/a.jpg'], preferredMeetupLocation: 'Cook Library', contactEmail: 'a@b.co', contactPhone: null,
});

test('validation: a valid draft has no errors and trims text', () => {
  const { errors, value } = validateListingInput({ ...valid(), title: '  Lamp  ', contactPhone: '   ' });
  assert.deepEqual(errors, {});
  assert.equal(value.title, 'Lamp');
  assert.equal(value.contactPhone, null);
});

test('validation: exact frontend messages', () => {
  const { errors } = validateListingInput({});
  assert.equal(errors.title, 'Enter a title.');
  assert.equal(errors.description, 'Describe your item.');
  assert.equal(errors.price, 'Enter a nonnegative price with up to two decimal places.');
  assert.equal(errors.category, 'Select a category.');
  assert.equal(errors.condition, 'Select an item condition.');
  assert.equal(errors.preferredMeetupLocation, 'Select a preferred meetup location.');
  assert.equal(errors.contactEmail, 'Provide an email address or phone number.');
  assert.equal(errors.images, 'Add at least one photo.');
});

test('validation: price rules', () => {
  for (const p of [0, 240, 14.5, 0.29, 999999.99]) assert.equal(validateListingInput({ ...valid(), price: p }).errors.price, undefined, String(p));
  for (const p of [-1, 1.234, 1000000, NaN, Infinity, '10', null]) assert.equal(validateListingInput({ ...valid(), price: p }).errors.price, MESSAGES.price, String(p));
});

test('validation: contacts', () => {
  assert.equal(validateListingInput({ ...valid(), contactEmail: 'nope' }).errors.contactEmail, MESSAGES.contactEmail);
  assert.equal(validateListingInput({ ...valid(), contactEmail: null, contactPhone: '202-555-0101' }).errors.contactEmail, undefined);
  assert.equal(validateListingInput({ ...valid(), contactPhone: '12345' }).errors.contactPhone, MESSAGES.contactPhone);
  assert.equal(validateListingInput({ ...valid(), contactPhone: '+1 (202) 555-0101' }).errors.contactPhone, undefined);
  assert.equal(validateListingInput({ ...valid(), contactEmail: '', contactPhone: '' }).errors.contactEmail, MESSAGES.contactRequired);
});

test('validation: enums are exact and case-sensitive', () => {
  assert.equal(validateListingInput({ ...valid(), condition: 'like new' }).errors.condition, MESSAGES.condition);
  assert.equal(validateListingInput({ ...valid(), category: 'All' }).errors.category, MESSAGES.category);
});

test('validation: images 0, 1, 4, 5 and duplicates (FL-1)', () => {
  const imgs = (n) => Array.from({ length: n }, (_, i) => `https://x/${i}.jpg`);
  assert.equal(validateListingInput({ ...valid(), images: [] }).errors.images, MESSAGES.imagesMissing);
  assert.equal(validateListingInput({ ...valid(), images: imgs(1) }).errors.images, undefined);
  assert.equal(validateListingInput({ ...valid(), images: imgs(4) }).errors.images, undefined);
  assert.equal(validateListingInput({ ...valid(), images: imgs(5) }).errors.images, MESSAGES.imagesTooMany);
  assert.equal(validateListingInput({ ...valid(), images: ['https://x/a', 'https://x/a'] }).errors.images, MESSAGES.imagesDuplicate);
});

test('lookup order matches the frontend model.ts', () => {
  assert.deepEqual(CATEGORIES, ['Electronics', 'Textbooks', 'Furniture', 'Dorm Supplies', 'Clothing', 'Other']);
  assert.deepEqual(MEETUP_LOCATIONS, ['University Union', 'Cook Library', 'West Village', 'Science Complex', 'College of Liberal Arts', 'SECU Arena']);
});

test('search sanitizing strips filter-syntax characters', () => {
  assert.equal(sanitizeSearch('desk, lamp (50%)_*\\'), 'desk lamp 50');
  assert.equal(sanitizeSearch('calc textbook'), 'calc textbook');
});

test('image checker: 200 with Content-Length, 404, timeout', async () => {
  const fake = async (url) => {
    if (url.endsWith('ok')) return { status: 200, headers: new Map([['content-length', '1234']]) };
    if (url.endsWith('slow')) return new Promise(() => {});
    return { status: 400, headers: new Map() };
  };
  const check = createImageChecker({ timeoutMs: 50, fetchImpl: (url, opts) => {
    const p = fake(url);
    return new Promise((resolve, reject) => {
      opts.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      p.then(resolve);
    });
  } });
  assert.deepEqual(await check('https://x/ok'), { exists: true, size: 1234 });
  assert.deepEqual(await check('https://x/missing'), { exists: false, size: null });
  assert.deepEqual(await check('https://x/slow'), { exists: false, size: null });
});

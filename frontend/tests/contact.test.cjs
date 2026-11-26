// Unit tests for the automatic, read-only contact email (MOCKED: pure functions + the in-memory
// mock API standing in for Express; no Supabase or device). Run with: npm test
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./support/register-ts.cjs');

const { contactEmailFor, lockContactEmail, parseDraft, toDraft, validateDraft } = require('../src/listings/model.ts');
const { initialListings } = require('../src/listings/mock-data.ts');
const { createMockApi } = require('../src/api/mock.ts');
const { toApiListingInput } = require('../src/api/mappers.ts');

const ACCOUNT = 'jdoe12@students.towson.edu';
const PHOTO = 'https://abcd1234.supabase.co/storage/v1/object/public/listing-images/u/a.jpg';

/** A filled-in create form, as a student would leave it (no contact typed). */
function newDraft(overrides = {}) {
  return {
    ...toDraft(),
    title: 'Mini Fridge', description: 'Works.', price: '45', category: 'Dorm Supplies', condition: 'Good',
    preferredMeetupLocation: 'West Village', images: [PHOTO], ...overrides,
  };
}

test('a new listing uses the signed-in student\'s email', () => {
  assert.equal(contactEmailFor(undefined, ACCOUNT), ACCOUNT);
  const input = parseDraft(lockContactEmail(newDraft(), contactEmailFor(undefined, ACCOUNT)));
  assert.equal(input.contactEmail, ACCOUNT);
});

test('creating without a phone number is valid; the request sends contactPhone null', () => {
  const draft = lockContactEmail(newDraft({ contactPhone: '' }), ACCOUNT);
  assert.deepEqual(validateDraft(draft), {});
  const body = toApiListingInput(parseDraft(draft));
  assert.equal(body.contactEmail, ACCOUNT);
  assert.equal(body.contactPhone, null);
});

test('creating with a phone number is valid and keeps both contacts', () => {
  const body = toApiListingInput(parseDraft(lockContactEmail(newDraft({ contactPhone: '410-555-0123' }), ACCOUNT)));
  assert.equal(body.contactEmail, ACCOUNT);
  assert.equal(body.contactPhone, '410-555-0123');
  // A bad phone is still refused.
  assert.ok(validateDraft(lockContactEmail(newDraft({ contactPhone: '123' }), ACCOUNT)).contactPhone);
});

test('the email cannot be changed: anything typed into the draft is replaced by the locked email', () => {
  const tampered = newDraft({ contactEmail: 'someone.else@gmail.com' });
  assert.equal(parseDraft(lockContactEmail(tampered, ACCOUNT)).contactEmail, ACCOUNT);
  // Without a signed-in email (mock preview), the field stays as typed, as before.
  assert.equal(lockContactEmail(tampered, undefined).contactEmail, 'someone.else@gmail.com');
});

test('editing keeps the listing\'s saved contact information', () => {
  const emailOnly = initialListings.find(l => l.contactEmail && !l.contactPhone);
  const phoneOnly = initialListings.find(l => !l.contactEmail && l.contactPhone);
  const both = initialListings.find(l => l.contactEmail && l.contactPhone);
  for (const listing of [emailOnly, phoneOnly, both]) {
    const locked = contactEmailFor(listing, ACCOUNT);
    assert.equal(locked, listing.contactEmail ?? ''); // never the account email
    const input = parseDraft(lockContactEmail(toDraft(listing), locked));
    assert.equal(input.contactEmail, listing.contactEmail);
    assert.equal(input.contactPhone, listing.contactPhone);
  }
  // A phone-only listing still needs its phone, because its email can't be added here.
  const noPhone = lockContactEmail({ ...toDraft(phoneOnly), contactPhone: '' }, contactEmailFor(phoneOnly, ACCOUNT));
  assert.equal(validateDraft(noPhone).contactEmail, 'Provide an email address or phone number.');
});

test('create → edit round trip through the API keeps the account email and an optional phone', async () => {
  const api = createMockApi({ seed: [] });
  const created = await api.createListing(parseDraft(lockContactEmail(newDraft(), ACCOUNT)));
  assert.equal(created.contactEmail, ACCOUNT);
  assert.equal(created.contactPhone, undefined);
  const edited = await api.updateListing(created.id,
    parseDraft(lockContactEmail({ ...toDraft(created), title: 'Mini Fridge (cold)', contactPhone: '4105550123' }, contactEmailFor(created, ACCOUNT))));
  assert.equal(edited.contactEmail, ACCOUNT);
  assert.equal(edited.contactPhone, '4105550123');
  assert.equal(edited.title, 'Mini Fridge (cold)');
});

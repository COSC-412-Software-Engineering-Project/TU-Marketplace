'use strict';

const { validationError } = require('../lib/errors');

const toIso = (value) => (value == null ? null : new Date(value).toISOString());

/**
 * Row from the `listing_details` view (snake_case) → API Listing (camelCase), contract §5.1.
 * D11: listing_id (bigint) is sent as a string, e.g. "42". Optional values are null, never omitted.
 */
function toApiListing(row) {
  return {
    id: String(row.listing_id),
    sellerId: row.seller_id,
    title: row.title,
    description: row.description,
    price: Number(row.price),
    category: row.category,
    condition: row.item_condition,
    images: Array.isArray(row.images) ? row.images : [],
    preferredMeetupLocation: row.meetup_location,
    contactEmail: row.contact_email ?? null,
    contactPhone: row.contact_phone ?? null,
    status: row.status,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

const LISTING_ID_RE = /^[1-9][0-9]{0,17}$/;

/**
 * Path :id validator (D11). Accepts "1".."999999999999999999" and returns a Number.
 * Anything else ("abc", "0", "-1", "1.5", "01") → 400 "Invalid listing id."
 */
function parseListingId(raw) {
  const value = typeof raw === 'string' ? raw : String(raw ?? '');
  if (!LISTING_ID_RE.test(value)) {
    throw validationError(undefined, 'Invalid listing id.');
  }
  return Number(value);
}

function toApiProfile(row) {
  return {
    id: row.user_id,
    email: row.tu_email,
    displayName: row.display_name,
    createdAt: toIso(row.created_at),
  };
}

module.exports = { toApiListing, parseListingId, toApiProfile, LISTING_ID_RE };

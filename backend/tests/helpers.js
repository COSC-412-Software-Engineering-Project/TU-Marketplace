'use strict';

/**
 * Test doubles: an in-memory repository that behaves like Supabase + RLS for the
 * listings core, and a fake auth/image checker. No network, no Supabase project.
 */
const { createApp } = require('../src/app');
const { CATEGORIES, MEETUP_LOCATIONS } = require('../src/validation/listing');

const SUPABASE_URL = 'https://test-ref.supabase.co';
const PUBLIC_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/listing-images/`;

const USERS = {
  seller: { id: '11111111-1111-4111-8111-111111111111', email: 'demo.seller@students.towson.edu', email_confirmed_at: '2026-11-17T00:00:00Z' },
  other: { id: '22222222-2222-4222-8222-222222222222', email: 'demo.other@students.towson.edu', email_confirmed_at: '2026-11-17T00:00:00Z' },
  buyer: { id: '33333333-3333-4333-8333-333333333333', email: 'demo.buyer@students.towson.edu', email_confirmed_at: '2026-11-17T00:00:00Z' },
  unverified: { id: '44444444-4444-4444-8444-444444444444', email: 'new@students.towson.edu', email_confirmed_at: null },
};
const TOKENS = { 'tok-seller': USERS.seller, 'tok-other': USERS.other, 'tok-buyer': USERS.buyer, 'tok-unverified': USERS.unverified };

const unsplash = (p) => `https://images.unsplash.com/${p}?auto=format&fit=crop&w=900&q=80`;
const upload = (userId, name = 'a1b2c3d4-0000-4000-8000-000000000001.jpg') => `${PUBLIC_PREFIX}${userId}/${name}`;

function createStore() {
  const store = { listings: [], images: [], nextId: 1, removedFiles: [], failReplaceImages: false };
  const add = (seller, title, description, price, category, cond, loc, email, phone, status, createdAt, photos) => {
    const id = store.nextId++;
    store.listings.push({
      listing_id: id, seller_id: seller, title, description, price,
      category_id: CATEGORIES.indexOf(category) + 1, location_id: MEETUP_LOCATIONS.indexOf(loc) + 1,
      item_condition: cond, contact_email: email, contact_phone: phone, status,
      created_at: createdAt, updated_at: createdAt,
    });
    photos.forEach((p, i) => store.images.push({ listing_id: id, image_url: unsplash(p), storage_path: null, size_bytes: null, display_order: i }));
  };
  const S = USERS.seller.id, O = USERS.other.id;
  add(S, 'Study Laptop', 'Works great for coursework. Charging cable included.', 240, 'Electronics', 'Good', 'University Union', 'demo.seller@example.com', null, 'Available', '2026-11-01T12:00:00Z', ['photo-laptop1', 'photo-laptop2']);
  add(O, 'Desk Lamp', 'Desk lamp for late-night studying.', 15, 'Dorm Supplies', 'Like New', 'Cook Library', null, '202-555-0102', 'Available', '2026-11-02T12:00:00Z', ['photo-lamp']);
  add(O, 'Course Textbooks', 'Clean pages with a few highlighted sections.', 25, 'Textbooks', 'Good', 'College of Liberal Arts', 'books.demo@example.com', '202-555-0103', 'Available', '2026-11-03T12:00:00Z', ['photo-books']);
  add(O, 'Dorm Plant', 'Potted plant for your dorm. Pickup on campus.', 10, 'Dorm Supplies', 'Good', 'West Village', 'plant.demo@example.com', null, 'Available', '2026-11-03T13:00:00Z', ['photo-plant']);
  add(S, 'Office Chair', 'Comfortable chair, no tears.', 30, 'Furniture', 'Good', 'Science Complex', 'demo.seller@example.com', null, 'Available', '2026-11-04T12:00:00Z', ['photo-chair']);
  add(S, 'Campus Hoodie', 'Size medium, barely worn.', 20, 'Clothing', 'Like New', 'SECU Arena', null, '202-555-0101', 'Sold', '2026-11-01T10:00:00Z', ['photo-hoodie']);
  return store;
}

/** In-memory repo with RLS-like visibility (Sold visible only to its owner). */
function createFakeRepo(store, userId) {
  const visible = (l) => l.status === 'Available' || l.seller_id === userId;
  const toView = (l) => ({
    listing_id: l.listing_id, seller_id: l.seller_id, title: l.title, description: l.description,
    price: l.price, category: CATEGORIES[l.category_id - 1], item_condition: l.item_condition,
    meetup_location: MEETUP_LOCATIONS[l.location_id - 1], contact_email: l.contact_email,
    contact_phone: l.contact_phone, status: l.status, created_at: l.created_at, updated_at: l.updated_at,
    images: store.images.filter((i) => i.listing_id === l.listing_id).sort((a, b) => a.display_order - b.display_order).map((i) => i.image_url),
  });
  const newest = (a, b) => new Date(b.created_at) - new Date(a.created_at);

  return {
    calls: [],
    async getProfile(id) {
      const u = Object.values(USERS).find((x) => x.id === id);
      return u ? { user_id: u.id, tu_email: u.email, display_name: u.email.split('@')[0], created_at: '2026-11-17T14:00:00Z' } : null;
    },
    async listCategories() { return CATEGORIES.map((name, i) => ({ category_id: i + 1, name })); },
    async listMeetupLocations() { return MEETUP_LOCATIONS.map((name, i) => ({ location_id: i + 1, name, description: null })); },
    async getCategoryId(name) { const i = CATEGORIES.indexOf(name); return i < 0 ? null : i + 1; },
    async getLocationId(name) { const i = MEETUP_LOCATIONS.indexOf(name); return i < 0 ? null : i + 1; },
    async listAvailable({ q, category, limit }) {
      this.calls.push({ fn: 'listAvailable', q, category, limit });
      return store.listings.filter(visible).filter((l) => l.status === 'Available')
        .map(toView)
        .filter((v) => !category || v.category === category)
        .filter((v) => !q || v.title.toLowerCase().includes(q.toLowerCase()) || v.description.toLowerCase().includes(q.toLowerCase()))
        .sort(newest).slice(0, limit);
    },
    async getListing(id) { const l = store.listings.find((x) => x.listing_id === id); return l && visible(l) ? toView(l) : null; },
    async listBySeller(sellerId, status) {
      return store.listings.filter(visible).filter((l) => l.seller_id === sellerId && (!status || l.status === status)).map(toView).sort(newest);
    },
    async getListingRef(id) {
      const l = store.listings.find((x) => x.listing_id === id);
      return l && visible(l) ? { listing_id: l.listing_id, seller_id: l.seller_id, status: l.status } : null;
    },
    async getListingImages(id) {
      return store.images.filter((i) => i.listing_id === id).sort((a, b) => a.display_order - b.display_order).map((i) => ({ ...i }));
    },
    async insertListing(fields) {
      if (fields.seller_id !== userId) throw new Error('RLS: seller_id must equal auth.uid()');
      const id = store.nextId++;
      const now = new Date().toISOString();
      store.listings.push({ ...fields, listing_id: id, status: 'Available', created_at: now, updated_at: now });
      return id;
    },
    async updateListing(id, fields) {
      if ('status' in fields || 'seller_id' in fields) throw new Error('must not write status/seller_id on edit');
      const l = store.listings.find((x) => x.listing_id === id && x.seller_id === userId);
      if (l) Object.assign(l, fields, { updated_at: new Date().toISOString() });
    },
    async setStatusSold(id) {
      const l = store.listings.find((x) => x.listing_id === id && x.seller_id === userId);
      if (l) l.status = 'Sold';
    },
    async replaceImages(id, urls, paths, sizes) {
      this.calls.push({ fn: 'replaceImages', id, urls, paths, sizes });
      if (store.failReplaceImages) throw new Error('simulated rpc failure');
      if (urls.length < 1 || urls.length > 4) throw new Error('A listing must have between 1 and 4 photos');
      store.images = store.images.filter((i) => i.listing_id !== id);
      urls.forEach((u, i) => store.images.push({ listing_id: id, image_url: u, storage_path: paths[i], size_bytes: sizes[i], display_order: i }));
    },
    async deleteListing(id) {
      store.listings = store.listings.filter((x) => !(x.listing_id === id && x.seller_id === userId));
      store.images = store.images.filter((i) => store.listings.some((l) => l.listing_id === i.listing_id));
    },
    async removeStorageFiles(paths) { store.removedFiles.push(...paths); },
  };
}

/** Fake Storage: files that "exist", with their sizes. */
function createFakeImageChecker(files) {
  return async (url) => (files.has(url) ? { exists: true, size: files.get(url) } : { exists: false, size: null });
}

function buildTestApp() {
  const store = createStore();
  const files = new Map();
  const repos = {};
  const app = createApp({
    supabaseUrl: SUPABASE_URL,
    getUser: async (token) => TOKENS[token] || null,
    makeDb: (token) => ({ fakeDbFor: token }),
    makeRepo: (db, token) => (repos[token] = createFakeRepo(store, TOKENS[token].id)),
    checkImage: createFakeImageChecker(files),
  });
  return { app, store, files, repos };
}

const validInput = (overrides = {}) => ({
  title: 'Mini Fridge',
  description: 'Works perfectly, fits under a desk.',
  price: 45.5,
  category: 'Dorm Supplies',
  condition: 'Good',
  images: [],
  preferredMeetupLocation: 'West Village',
  contactEmail: 'seller@students.towson.edu',
  contactPhone: null,
  ...overrides,
});

module.exports = { SUPABASE_URL, PUBLIC_PREFIX, USERS, buildTestApp, validInput, upload, unsplash, createFakeRepo, createStore };

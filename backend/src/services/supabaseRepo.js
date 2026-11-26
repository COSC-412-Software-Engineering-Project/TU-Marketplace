'use strict';

const { throwIfDbError } = require('../lib/errors');

const VIEW = 'listing_details';
const VIEW_COLUMNS =
  'listing_id, seller_id, title, description, price, category, item_condition, meetup_location, ' +
  'contact_email, contact_phone, status, created_at, updated_at, images';

/**
 * All database/Storage access for the listings core, through a supabase-js client that
 * carries the student's JWT (D1), so RLS applies to every call.
 * Routes and services only talk to this interface, so tests can replace it with a fake.
 */
function createSupabaseRepo(db, { bucket = 'listing-images' } = {}) {
  return {
    async getProfile(userId) {
      const { data, error } = await db
        .from('profiles')
        .select('user_id, tu_email, display_name, created_at')
        .eq('user_id', userId)
        .maybeSingle();
      throwIfDbError(error, 'getProfile');
      return data;
    },

    async listCategories() {
      const { data, error } = await db
        .from('categories')
        .select('category_id, name')
        .order('sort_order', { ascending: true })
        .order('category_id', { ascending: true });
      throwIfDbError(error, 'listCategories');
      return data || [];
    },

    async listMeetupLocations() {
      const { data, error } = await db
        .from('meetup_locations')
        .select('location_id, name, description')
        .order('sort_order', { ascending: true })
        .order('location_id', { ascending: true });
      throwIfDbError(error, 'listMeetupLocations');
      return data || [];
    },

    async getCategoryId(name) {
      const { data, error } = await db.from('categories').select('category_id').eq('name', name).maybeSingle();
      throwIfDbError(error, 'getCategoryId');
      return data ? data.category_id : null;
    },

    async getLocationId(name) {
      const { data, error } = await db
        .from('meetup_locations')
        .select('location_id')
        .eq('name', name)
        .maybeSingle();
      throwIfDbError(error, 'getLocationId');
      return data ? data.location_id : null;
    },

    /** Available listings, newest first, with optional search term (already sanitized) and category. */
    async listAvailable({ q, category, limit }) {
      let query = db.from(VIEW).select(VIEW_COLUMNS).eq('status', 'Available');
      if (category) query = query.eq('category', category);
      if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
      const { data, error } = await query.order('created_at', { ascending: false }).limit(limit);
      throwIfDbError(error, 'listAvailable');
      return data || [];
    },

    /** One listing from the view, or null if it doesn't exist or RLS hides it. */
    async getListing(id) {
      const { data, error } = await db.from(VIEW).select(VIEW_COLUMNS).eq('listing_id', id).maybeSingle();
      throwIfDbError(error, 'getListing');
      return data;
    },

    async listBySeller(sellerId, status) {
      let query = db.from(VIEW).select(VIEW_COLUMNS).eq('seller_id', sellerId);
      if (status) query = query.eq('status', status);
      const { data, error } = await query.order('created_at', { ascending: false });
      throwIfDbError(error, 'listBySeller');
      return data || [];
    },

    /** Minimal row for ownership checks: { listing_id, seller_id, status } or null. */
    async getListingRef(id) {
      const { data, error } = await db
        .from('listings')
        .select('listing_id, seller_id, status')
        .eq('listing_id', id)
        .maybeSingle();
      throwIfDbError(error, 'getListingRef');
      return data;
    },

    /** Current images of a listing: [{ image_url, storage_path, size_bytes }] in display order. */
    async getListingImages(id) {
      const { data, error } = await db
        .from('listing_images')
        .select('image_url, storage_path, size_bytes, display_order')
        .eq('listing_id', id)
        .order('display_order', { ascending: true });
      throwIfDbError(error, 'getListingImages');
      return data || [];
    },

    /** Insert a listing row; status defaults to 'Available' in the database. Returns the new integer id. */
    async insertListing(fields) {
      const { data, error } = await db.from('listings').insert(fields).select('listing_id').single();
      throwIfDbError(error, 'insertListing');
      return Number(data.listing_id);
    },

    /** Update editable columns. Never includes status/seller_id/created_at (FL-3). */
    async updateListing(id, fields) {
      const { error } = await db.from('listings').update(fields).eq('listing_id', id);
      throwIfDbError(error, 'updateListing');
    },

    async setStatusSold(id) {
      const { error } = await db.from('listings').update({ status: 'Sold' }).eq('listing_id', id);
      throwIfDbError(error, 'setStatusSold');
    },

    async replaceImages(id, urls, paths, sizes) {
      const { error } = await db.rpc('replace_listing_images', {
        p_listing_id: id,
        p_urls: urls,
        p_paths: paths,
        p_sizes: sizes,
      });
      throwIfDbError(error, 'replaceImages');
    },

    async deleteListing(id) {
      const { error } = await db.from('listings').delete().eq('listing_id', id);
      throwIfDbError(error, 'deleteListing');
    },

    /** Best-effort removal of Storage files (paths like "<userId>/<uuid>.jpg"). */
    async removeStorageFiles(paths) {
      if (!paths || paths.length === 0) return;
      const { error } = await db.storage.from(bucket).remove(paths);
      throwIfDbError(error, 'removeStorageFiles');
    },
  };
}

module.exports = { createSupabaseRepo, VIEW_COLUMNS };

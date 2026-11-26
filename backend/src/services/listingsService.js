'use strict';

const { validationError, forbidden, notFound, alreadySold, internal } = require('../lib/errors');
const { toApiListing } = require('../mappers/listing');
const { validateListingInput, MESSAGES } = require('../validation/listing');

// Rule A file name: no subfolders, no "..", no query string (contract §8.3).
const UPLOAD_NAME_RE = /^[A-Za-z0-9-]+\.(jpg|jpeg|png|webp|heic|heif)$/;

/**
 * Listings core business logic (endpoints 7–10).
 *
 * @param {object} deps
 * @param {string} deps.supabaseUrl
 * @param {string} [deps.bucket]
 * @param {number} [deps.maxImageBytes]
 * @param {(url: string) => Promise<{exists: boolean, size: number|null}>} deps.checkImage
 */
function createListingsService({ supabaseUrl, bucket = 'listing-images', maxImageBytes = 5242880, checkImage }) {
  const PUBLIC_PREFIX = `${supabaseUrl}/storage/v1/object/public/${bucket}/`;

  /**
   * Classify every image (contract §8.3, step 2) and build the arrays for replace_listing_images.
   * Rule B (edit only): exact match with a current image → keep its storage_path and size_bytes.
   * Rule A: new upload in the caller's own folder that exists and is ≤ 5 MB.
   * Returns { urls, paths, sizes } or { error } with the message for fields.images.
   */
  async function classifyImages(images, userId, existingImages /* null on create */) {
    const ownPrefix = `${PUBLIC_PREFIX}${userId}/`;
    const existingByUrl = new Map((existingImages || []).map((img) => [img.image_url, img]));

    const results = await Promise.all(
      images.map(async (url) => {
        // Rule B first, so an existing photo is never re-checked.
        if (existingImages && existingByUrl.has(url)) {
          const img = existingByUrl.get(url);
          return { ok: true, url, path: img.storage_path ?? null, size: img.size_bytes ?? null };
        }
        // Rule A.
        if (!url.startsWith(ownPrefix)) return { ok: false, reason: 'notUploaded' };
        const name = url.slice(ownPrefix.length);
        if (!UPLOAD_NAME_RE.test(name)) return { ok: false, reason: 'notUploaded' };

        const { exists, size } = await checkImage(url);
        if (!exists) return { ok: false, reason: 'missing' };
        if (size === 0) return { ok: false, reason: 'missing' };
        if (size != null && size > maxImageBytes) return { ok: false, reason: 'tooLarge' };
        if (size == null) {
          // [VERIFY V6] Storage normally sends Content-Length. If it doesn't, the bucket's
          // own 5 MB limit still applies, so accept and store size_bytes = NULL.
          console.warn('[images] no Content-Length for uploaded photo; size not recorded');
        }
        return { ok: true, url, path: url.slice(PUBLIC_PREFIX.length), size };
      })
    );

    const failed = results.filter((r) => !r.ok).map((r) => r.reason);
    if (failed.includes('notUploaded')) return { error: MESSAGES.imagesNotUploaded };
    if (failed.includes('missing')) return { error: MESSAGES.imagesUploadMissing };
    if (failed.includes('tooLarge')) return { error: MESSAGES.imagesTooLarge };

    // Step 3: minimum-one rule on accepted entries only.
    if (results.length === 0) return { error: MESSAGES.imagesMissing };
    if (results.length > 4) return { error: MESSAGES.imagesTooMany };

    return {
      urls: results.map((r) => r.url),
      paths: results.map((r) => r.path),
      sizes: results.map((r) => r.size),
    };
  }

  /** Validate the body + images; resolve lookup IDs. Throws 400 with every field error found. */
  async function prepare(repo, body, userId, existingImages) {
    const { value, errors } = validateListingInput(body);

    let images = null;
    if (!errors.images) {
      const classified = await classifyImages(value.images, userId, existingImages);
      if (classified.error) errors.images = classified.error;
      else images = classified;
    }
    if (Object.keys(errors).length) throw validationError(errors);

    const [categoryId, locationId] = await Promise.all([
      repo.getCategoryId(value.category),
      repo.getLocationId(value.preferredMeetupLocation),
    ]);
    // Should never happen when the database is seeded with the §5.2 strings.
    if (categoryId == null) throw validationError({ category: MESSAGES.category });
    if (locationId == null) throw validationError({ preferredMeetupLocation: MESSAGES.preferredMeetupLocation });

    const columns = {
      title: value.title,
      description: value.description,
      price: value.price,
      category_id: categoryId,
      location_id: locationId,
      item_condition: value.condition,
      contact_email: value.contactEmail,
      contact_phone: value.contactPhone,
    };
    return { columns, images };
  }

  async function readBack(repo, id) {
    const row = await repo.getListing(id);
    if (!row) throw internal();
    return toApiListing(row);
  }

  /** Load a listing for an owner-only action: 404 if missing/hidden, 403 if not the caller's. */
  async function loadOwned(repo, id, userId, notFoundMessage = 'This listing no longer exists.') {
    const ref = await repo.getListingRef(id);
    if (!ref) throw notFound(notFoundMessage);
    if (ref.seller_id !== userId) throw forbidden();
    return ref;
  }

  return {
    classifyImages,

    /** POST /listings (endpoint 7). */
    async create(repo, user, body) {
      const { columns, images } = await prepare(repo, body, user.id, null);

      // sellerId always comes from the token; status starts as Available (REQ-07.6, 07.7).
      const id = await repo.insertListing({ ...columns, seller_id: user.id, status: 'Available' });
      try {
        await repo.replaceImages(id, images.urls, images.paths, images.sizes);
      } catch (err) {
        // Never leave a listing with no photos: roll back the new listing.
        console.error('[listings] image insert failed; rolling back listing', id, err && err.message);
        try {
          await repo.deleteListing(id);
        } catch (rollbackErr) {
          console.error('[listings] rollback failed for listing', id, rollbackErr && rollbackErr.message);
        }
        throw internal("Couldn't save the listing. Please try again.");
      }
      return readBack(repo, id);
    },

    /** PUT /listings/:id (endpoint 8). Full replacement; status never changes (FL-3). */
    async update(repo, user, id, body) {
      await loadOwned(repo, id, user.id);
      const existingImages = await repo.getListingImages(id);
      const { columns, images } = await prepare(repo, body, user.id, existingImages);

      await repo.updateListing(id, columns);
      await repo.replaceImages(id, images.urls, images.paths, images.sizes);

      // P1: delete Storage files for photos that were removed (seeded photos have no path).
      const kept = new Set(images.urls);
      const removedPaths = existingImages
        .filter((img) => !kept.has(img.image_url) && img.storage_path)
        .map((img) => img.storage_path);
      if (removedPaths.length) {
        repo.removeStorageFiles(removedPaths).catch((err) =>
          console.warn('[listings] could not delete removed photos:', err && err.message)
        );
      }
      return readBack(repo, id);
    },

    /** PATCH /listings/:id/status (endpoint 9). Only "Sold" is accepted. */
    async markSold(repo, user, id, body) {
      const status = body && typeof body === 'object' ? body.status : undefined;
      if (status !== 'Sold') {
        throw validationError({ status: 'Status can only be changed to "Sold".' });
      }
      const ref = await loadOwned(repo, id, user.id);
      if (ref.status === 'Sold') throw alreadySold();
      await repo.setStatusSold(id);
      return readBack(repo, id);
    },

    /** DELETE /listings/:id (endpoint 10). */
    async remove(repo, user, id) {
      await loadOwned(repo, id, user.id);
      // Read storage paths first: the cascade removes the image rows.
      const images = await repo.getListingImages(id);
      await repo.deleteListing(id);
      const paths = images.map((img) => img.storage_path).filter(Boolean);
      if (paths.length) {
        try {
          await repo.removeStorageFiles(paths);
        } catch (err) {
          console.warn('[listings] could not delete Storage files:', err && err.message);
        }
      }
    },
  };
}

module.exports = { createListingsService, UPLOAD_NAME_RE };

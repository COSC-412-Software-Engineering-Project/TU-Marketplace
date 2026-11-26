'use strict';

/**
 * Server-side validation mirroring the frontend's validateDraft (contract §5.4).
 * Messages are the exact frontend strings so the form shows consistent text.
 */

const CATEGORIES = ['Electronics', 'Textbooks', 'Furniture', 'Dorm Supplies', 'Clothing', 'Other'];
const CONDITIONS = ['New', 'Like New', 'Good', 'Fair', 'Poor'];
const MEETUP_LOCATIONS = [
  'University Union',
  'Cook Library',
  'West Village',
  'Science Complex',
  'College of Liberal Arts',
  'SECU Arena',
];
const STATUSES = ['Available', 'Sold'];

const MESSAGES = {
  title: 'Enter a title.',
  titleTooLong: 'Title must be 100 characters or fewer.',
  description: 'Describe your item.',
  descriptionTooLong: 'Description must be 2000 characters or fewer.',
  price: 'Enter a nonnegative price with up to two decimal places.',
  category: 'Select a category.',
  condition: 'Select an item condition.',
  preferredMeetupLocation: 'Select a preferred meetup location.',
  contactRequired: 'Provide an email address or phone number.',
  contactEmail: 'Enter a valid email address.',
  contactPhone: 'Enter a phone number with 10–15 digits; a country code is optional.',
  imagesMissing: 'Add at least one photo.',
  imagesTooMany: 'You can add up to 4 photos.',
  imagesNotUploaded: 'Photos must be uploaded from this app before saving.',
  imagesUploadMissing: "One or more photos didn't finish uploading. Please add them again.",
  imagesTooLarge: 'Each photo must be 5 MB or smaller.',
  imagesDuplicate: 'Each photo can only be added once.',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s().-]+$/;
const MAX_PRICE = 999999.99;

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

/** Empty / whitespace-only / missing contact → null. */
function normalizeContact(v) {
  if (v == null) return null;
  if (typeof v !== 'string') return v; // left for the type check below
  const t = v.trim();
  return t.length ? t : null;
}

function isValidPrice(price) {
  if (typeof price !== 'number' || !Number.isFinite(price)) return false;
  if (price < 0 || price > MAX_PRICE) return false;
  const cents = price * 100;
  return Math.abs(cents - Math.round(cents)) < 1e-6;
}

function isValidPhone(phone) {
  if (!PHONE_RE.test(phone)) return false;
  const digits = phone.replace(/\D/g, '').length;
  return digits >= 10 && digits <= 15;
}

/**
 * Step 1 of the image rules (contract §8.3): shape only.
 * Returns an error message or null. Classification (rule A/B) happens in the service.
 */
function checkImagesShape(images) {
  if (images == null || (Array.isArray(images) && images.length === 0)) return MESSAGES.imagesMissing;
  if (!Array.isArray(images) || !images.every((u) => typeof u === 'string' && u.length > 0)) {
    return MESSAGES.imagesNotUploaded;
  }
  if (images.length > 4) return MESSAGES.imagesTooMany;
  if (new Set(images).size !== images.length) return MESSAGES.imagesDuplicate;
  return null;
}

/**
 * Validate a ListingInput body (create and edit use the same rules).
 * Unknown fields (id, sellerId, status, createdAt, updatedAt, …) are ignored.
 * @returns {{ value: object, errors: object }} errors is {} when valid.
 */
function validateListingInput(body) {
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = {};

  const title = typeof b.title === 'string' ? b.title.trim() : '';
  if (!title) errors.title = MESSAGES.title;
  else if (title.length > 100) errors.title = MESSAGES.titleTooLong;

  const description = typeof b.description === 'string' ? b.description.trim() : '';
  if (!description) errors.description = MESSAGES.description;
  else if (description.length > 2000) errors.description = MESSAGES.descriptionTooLong;

  if (!isValidPrice(b.price)) errors.price = MESSAGES.price;

  if (!CATEGORIES.includes(b.category)) errors.category = MESSAGES.category;
  if (!CONDITIONS.includes(b.condition)) errors.condition = MESSAGES.condition;
  if (!MEETUP_LOCATIONS.includes(b.preferredMeetupLocation)) {
    errors.preferredMeetupLocation = MESSAGES.preferredMeetupLocation;
  }

  const contactEmail = normalizeContact(b.contactEmail);
  const contactPhone = normalizeContact(b.contactPhone);

  if (contactEmail !== null && (typeof contactEmail !== 'string' || !EMAIL_RE.test(contactEmail) || contactEmail.length > 254)) {
    errors.contactEmail = MESSAGES.contactEmail;
  }
  if (contactPhone !== null && (typeof contactPhone !== 'string' || !isValidPhone(contactPhone) || contactPhone.length > 32)) {
    errors.contactPhone = MESSAGES.contactPhone;
  }
  if (contactEmail === null && contactPhone === null) {
    errors.contactEmail = MESSAGES.contactRequired;
  }

  const imagesError = checkImagesShape(b.images);
  if (imagesError) errors.images = imagesError;

  return {
    errors,
    value: {
      title,
      description,
      price: b.price,
      category: b.category,
      condition: b.condition,
      preferredMeetupLocation: b.preferredMeetupLocation,
      contactEmail,
      contactPhone,
      images: Array.isArray(b.images) ? b.images.slice() : [],
    },
  };
}

module.exports = {
  CATEGORIES,
  CONDITIONS,
  MEETUP_LOCATIONS,
  STATUSES,
  MESSAGES,
  validateListingInput,
  checkImagesShape,
  isValidPrice,
  isValidPhone,
};

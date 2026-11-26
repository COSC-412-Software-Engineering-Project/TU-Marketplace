export const CATEGORIES = ['Electronics', 'Textbooks', 'Furniture', 'Dorm Supplies', 'Clothing', 'Other'] as const;
export const CONDITIONS = ['New', 'Like New', 'Good', 'Fair', 'Poor'] as const;
export const LOCATIONS = ['University Union', 'Cook Library', 'West Village', 'Science Complex', 'College of Liberal Arts', 'SECU Arena'] as const;
export type Category = (typeof CATEGORIES)[number];
export type ListingStatus = 'Available' | 'Sold';
export interface Listing {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  price: number;
  category: Category;
  condition: (typeof CONDITIONS)[number];
  images: string[];
  preferredMeetupLocation: (typeof LOCATIONS)[number];
  contactEmail?: string;
  contactPhone?: string;
  status: ListingStatus;
  createdAt: string;
}
export type ListingInput = Omit<Listing, 'id' | 'sellerId' | 'status' | 'createdAt'>;
export type ListingDraft = Omit<ListingInput, 'price' | 'category' | 'condition' | 'preferredMeetupLocation'> & {
  price: string;
  category: Category | '';
  condition: Listing['condition'] | '';
  preferredMeetupLocation: Listing['preferredMeetupLocation'] | '';
};
export type FormErrors = Partial<Record<keyof ListingDraft, string>>;
export const MOCK_USER_ID = 'student-demo';
/** FL-1: every listing has 1 to 4 photos. */
export const MAX_LISTING_PHOTOS = 4;

export function toDraft(listing?: Listing): ListingDraft {
  return listing ? { ...listing, price: String(listing.price), images: [...listing.images] } : {
    title: '', description: '', price: '', category: '', condition: '', images: [],
    preferredMeetupLocation: '', contactEmail: '', contactPhone: '',
  };
}

/**
 * The contact email a listing form uses, read-only: a new listing gets the signed-in student's
 * Towson email; an edit keeps the email already saved on the listing (possibly none).
 */
export function contactEmailFor(listing: Listing | undefined, accountEmail: string): string {
  return listing ? listing.contactEmail ?? '' : accountEmail;
}

/** The draft as it will be validated and submitted: with a locked email, that email always wins. */
export function lockContactEmail(draft: ListingDraft, lockedEmail: string | undefined): ListingDraft {
  return lockedEmail === undefined ? draft : { ...draft, contactEmail: lockedEmail };
}

export function validateDraft(draft: ListingDraft): FormErrors {
  const errors: FormErrors = {};
  if (!draft.title.trim()) errors.title = 'Enter a title.';
  if (!draft.description.trim()) errors.description = 'Describe your item.';
  if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(draft.price.trim()) || !Number.isFinite(Number(draft.price))) {
    errors.price = 'Enter a nonnegative price with up to two decimal places.';
  }
  if (!CATEGORIES.some(value => value === draft.category)) errors.category = 'Select a category.';
  if (!CONDITIONS.some(value => value === draft.condition)) errors.condition = 'Select an item condition.';
  if (!LOCATIONS.some(value => value === draft.preferredMeetupLocation)) errors.preferredMeetupLocation = 'Select a preferred meetup location.';
  if (!draft.images.length || draft.images.some(uri => !uri.trim())) errors.images = 'Add at least one photo.';
  else if (draft.images.length > MAX_LISTING_PHOTOS) errors.images = `You can add up to ${MAX_LISTING_PHOTOS} photos.`;
  const email = draft.contactEmail?.trim() ?? '';
  const phone = draft.contactPhone?.trim() ?? '';
  if (!email && !phone) errors.contactEmail = 'Provide an email address or phone number.';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.contactEmail = 'Enter a valid email address.';
  if (phone && (!/^\+?[\d\s().-]+$/.test(phone) || phone.replace(/\D/g, '').length < 10 || phone.replace(/\D/g, '').length > 15)) {
    errors.contactPhone = 'Enter a phone number with 10–15 digits; a country code is optional.';
  }
  return errors;
}

export function parseDraft(draft: ListingDraft): ListingInput | null {
  if (Object.keys(validateDraft(draft)).length) return null;
  return {
    title: draft.title.trim(), description: draft.description.trim(), price: Number(draft.price),
    category: draft.category as Category, condition: draft.condition as Listing['condition'],
    preferredMeetupLocation: draft.preferredMeetupLocation as Listing['preferredMeetupLocation'],
    images: [...draft.images], contactEmail: draft.contactEmail?.trim() || undefined,
    contactPhone: draft.contactPhone?.trim() || undefined,
  };
}

export function availableListings(listings: Listing[], category: Category | 'All', search: string) {
  const query = search.trim().toLowerCase();
  return listings.filter(item => item.status === 'Available' && (category === 'All' || item.category === category) &&
    `${item.title} ${item.category} ${item.description}`.toLowerCase().includes(query));
}

// Ownership is a prototype UI guard; the future API must enforce authorization.
export function updateOwnedListing(listings: Listing[], id: string, sellerId: string, changes: ListingInput | { status: ListingStatus }) {
  return listings.map(item => item.id === id && item.sellerId === sellerId ? { ...item, ...changes } : item);
}
export function deleteOwnedListing(listings: Listing[], id: string, sellerId: string) {
  return listings.filter(item => item.id !== id || item.sellerId !== sellerId);
}

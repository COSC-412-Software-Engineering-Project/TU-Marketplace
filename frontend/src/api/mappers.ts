// Converts between the API's JSON (contract §5) and the frontend's existing `Listing` type,
// so `src/listings/model.ts` does not change.
import type { Listing, ListingInput } from '../listings/model';
import type { ApiListing, ApiListingInput, ApiRecommendations, Recommendations } from './types';

/** API → app. `null` contacts become `undefined`; IDs are always strings (D11); `updatedAt` is dropped. */
export function fromApiListing(raw: ApiListing): Listing {
  const listing: Listing = {
    id: String(raw.id),
    sellerId: String(raw.sellerId),
    title: raw.title,
    description: raw.description,
    price: Number(raw.price),
    category: raw.category,
    condition: raw.condition,
    images: Array.isArray(raw.images) ? [...raw.images] : [],
    preferredMeetupLocation: raw.preferredMeetupLocation,
    status: raw.status,
    createdAt: raw.createdAt,
  };
  if (raw.contactEmail) listing.contactEmail = raw.contactEmail;
  if (raw.contactPhone) listing.contactPhone = raw.contactPhone;
  return listing;
}

/**
 * App → API request body. Edit uses full replacement (contract §7, endpoint 8), so a cleared
 * contact is sent as an explicit `null` rather than being dropped by JSON.stringify.
 */
export function toApiListingInput(input: ListingInput): ApiListingInput {
  return {
    title: input.title.trim(),
    description: input.description.trim(),
    price: input.price,
    category: input.category,
    condition: input.condition,
    images: [...input.images],
    preferredMeetupLocation: input.preferredMeetupLocation,
    contactEmail: input.contactEmail?.trim() || null,
    contactPhone: input.contactPhone?.trim() || null,
  };
}

export function fromApiRecommendations(raw: ApiRecommendations): Recommendations {
  return {
    state: raw.state,
    basedOn: Array.isArray(raw.basedOn) ? [...raw.basedOn] : [],
    expandedTerms: Array.isArray(raw.expandedTerms) ? [...raw.expandedTerms] : [],
    items: Array.isArray(raw.items) ? raw.items.map(fromApiListing) : [],
    message: raw.message ?? null,
  };
}

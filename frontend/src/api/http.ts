// Express-backed implementation of every endpoint in api-integration-contract.md §6–§7.
// Paths are relative to EXPO_PUBLIC_API_URL, which already ends in /api/v1.
import type { Category, ListingInput, ListingStatus } from '../listings/model';
import { getSessionUserId } from './auth';
import { apiRequest } from './client';
import { isApiError } from './errors';
import { fromApiListing, fromApiRecommendations, toApiListingInput } from './mappers';
import type {
  ApiListing, ApiRecommendations, CategoryOption, ItemsResponse, ListingQuery, MarketplaceApi,
  Me, MeetupLocationOption,
} from './types';

/** Max search length accepted by GET /listings (contract §7, endpoint 4). */
const MAX_QUERY_LENGTH = 200;

/** Listing IDs go into URLs (`/listings/42`); encode them defensively. */
function listingPath(id: string, suffix = ''): string {
  return `/listings/${encodeURIComponent(id)}${suffix}`;
}

export const httpApi: MarketplaceApi = {
  mode: 'http',

  currentUserId: () => getSessionUserId(),

  // 0. GET /health — no auth
  health: () => apiRequest<{ status: string }>('GET', '/health', { auth: false }),

  // 1. GET /me
  getMe: () => apiRequest<Me>('GET', '/me'),

  // 2. GET /categories
  getCategories: async () => (await apiRequest<ItemsResponse<CategoryOption>>('GET', '/categories')).items,

  // 3. GET /meetup-locations
  getMeetupLocations: async () =>
    (await apiRequest<ItemsResponse<MeetupLocationOption>>('GET', '/meetup-locations')).items,

  // 4. GET /listings?q=&category=&limit= — browse, search and filter (Available only, server-side)
  async getListings(query: ListingQuery = {}) {
    const q = (query.q ?? '').trim().slice(0, MAX_QUERY_LENGTH);
    const category = query.category && query.category !== 'All' ? query.category : undefined;
    const response = await apiRequest<ItemsResponse<ApiListing>>('GET', '/listings', {
      query: { q, category, limit: query.limit },
    });
    return response.items.map(fromApiListing);
  },

  // 5. GET /listings/:id
  getListing: async (id: string) => fromApiListing(await apiRequest<ApiListing>('GET', listingPath(id))),

  // 6. GET /me/listings?status= — the caller's listings, Available and Sold
  async getMyListings(status?: ListingStatus) {
    const response = await apiRequest<ItemsResponse<ApiListing>>('GET', '/me/listings', { query: { status } });
    return response.items.map(fromApiListing);
  },

  // 7. POST /listings — photos must already be uploaded (contract §8)
  createListing: async (input: ListingInput) =>
    fromApiListing(await apiRequest<ApiListing>('POST', '/listings', { body: toApiListingInput(input) })),

  // 8. PUT /listings/:id — full replacement of editable fields; status is never sent (FL-3)
  updateListing: async (id: string, input: ListingInput) =>
    fromApiListing(await apiRequest<ApiListing>('PUT', listingPath(id), { body: toApiListingInput(input) })),

  // 9. PATCH /listings/:id/status — only "Sold" is accepted
  markSold: async (id: string) =>
    fromApiListing(await apiRequest<ApiListing>('PATCH', listingPath(id, '/status'), { body: { status: 'Sold' } })),

  // 10. DELETE /listings/:id — 204; a 404 means it is already gone, which counts as success
  async deleteListing(id: string) {
    try {
      await apiRequest<void>('DELETE', listingPath(id));
    } catch (error) {
      if (isApiError(error) && error.status === 404) return;
      throw error;
    }
  },

  // 11. POST /search-history — called only for submitted searches (FL-2, contract §9)
  async recordSearch(query: string, category: Category | 'All') {
    const trimmed = query.trim();
    if (trimmed.length < 2) return false;
    const response = await apiRequest<{ recorded: boolean }>('POST', '/search-history', {
      body: { query: trimmed.slice(0, MAX_QUERY_LENGTH), category: category === 'All' ? null : category },
    });
    return Boolean(response?.recorded);
  },

  // 12. GET /recommendations?limit=
  getRecommendations: async (limit?: number) =>
    fromApiRecommendations(await apiRequest<ApiRecommendations>('GET', '/recommendations', { query: { limit } })),
};

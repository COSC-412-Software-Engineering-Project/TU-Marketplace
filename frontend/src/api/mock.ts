// Mock mode (EXPO_PUBLIC_USE_MOCK_API=true): an in-memory backend that follows the same rules
// as the contract, so the screens behave the same way they will against Express. Data starts
// from the existing prototype data (mock-data.ts) and resets when the app reloads.
import {
  CATEGORIES, LOCATIONS, MOCK_USER_ID, deleteOwnedListing, updateOwnedListing,
  type Category, type Listing, type ListingInput, type ListingStatus,
} from '../listings/model';
import { initialListings } from '../listings/mock-data';
import { ApiError } from './errors';
import type { ListingQuery, MarketplaceApi, Recommendations } from './types';

const MAX_PHOTOS = 4; // FL-1
const DUPLICATE_SEARCH_WINDOW_MS = 10 * 60 * 1000; // contract §7, endpoint 11
const HISTORY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000; // contract §9
const HISTORY_LIMIT = 10;

interface SearchRecord { query: string; category: Category | null; at: number }

export interface MockApiOptions {
  seed?: Listing[];
  userId?: string;
  /** Clock override for tests. */
  now?: () => number;
}

const clone = (listing: Listing): Listing => ({ ...listing, images: [...listing.images] });
const newestFirst = (a: Listing, b: Listing) => b.createdAt.localeCompare(a.createdAt);

function notFound(): ApiError {
  return new ApiError(404, 'NOT_FOUND', 'This listing is no longer available.');
}

/** Mirrors the server's image rules that can be checked without Storage (contract §5.4, FL-1). */
function checkImages(images: string[]): void {
  if (!images.length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'One or more fields are invalid.', { images: 'Add at least one photo.' });
  }
  if (images.length > MAX_PHOTOS) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'One or more fields are invalid.', { images: `You can add up to ${MAX_PHOTOS} photos.` });
  }
}

/** Full replacement of editable fields, like PUT /listings/:id. */
function applyInput(listing: Listing, input: ListingInput): Listing {
  const next: Listing = {
    ...listing,
    title: input.title.trim(),
    description: input.description.trim(),
    price: input.price,
    category: input.category,
    condition: input.condition,
    images: [...input.images],
    preferredMeetupLocation: input.preferredMeetupLocation,
  };
  delete next.contactEmail;
  delete next.contactPhone;
  if (input.contactEmail?.trim()) next.contactEmail = input.contactEmail.trim();
  if (input.contactPhone?.trim()) next.contactPhone = input.contactPhone.trim();
  return next;
}

/** Title-or-description substring match (REQ-04.3), case-insensitive. */
function matches(listing: Listing, term: string): boolean {
  return `${listing.title} ${listing.description}`.toLowerCase().includes(term);
}

export function createMockApi(options: MockApiOptions = {}): MarketplaceApi {
  const userId = options.userId ?? MOCK_USER_ID;
  const now = options.now ?? (() => Date.now());
  let listings: Listing[] = (options.seed ?? initialListings).map(clone);
  const searches: SearchRecord[] = [];
  let sequence = 0;

  function findOwned(id: string): Listing {
    const listing = listings.find(item => item.id === id);
    if (!listing) throw notFound();
    if (listing.sellerId !== userId) throw new ApiError(403, 'FORBIDDEN', "You can't modify this listing.");
    return listing;
  }

  function recentQueries(): string[] {
    const cutoff = now() - HISTORY_WINDOW_MS;
    const seen = new Set<string>();
    const result: string[] = [];
    for (const record of [...searches].reverse()) {
      const key = record.query.toLowerCase();
      if (record.at < cutoff || seen.has(key)) continue;
      seen.add(key);
      result.push(record.query);
      if (result.length === HISTORY_LIMIT) break;
    }
    return result;
  }

  return {
    mode: 'mock',

    currentUserId: () => userId,

    health: async () => ({ status: 'ok' }),

    getMe: async () => ({
      id: userId,
      email: 'student.demo@students.towson.edu',
      displayName: 'student.demo',
      createdAt: '2026-11-01T00:00:00Z',
    }),

    getCategories: async () => CATEGORIES.map((name, index) => ({ id: index + 1, name })),

    getMeetupLocations: async () => LOCATIONS.map((name, index) => ({ id: index + 1, name, description: null })),

    async getListings(query: ListingQuery = {}) {
      const term = (query.q ?? '').trim().toLowerCase();
      const category = query.category && query.category !== 'All' ? query.category : null;
      const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
      return listings
        .filter(item => item.status === 'Available'
          && (!category || item.category === category)
          && (!term || matches(item, term)))
        .sort(newestFirst)
        .slice(0, limit)
        .map(clone);
    },

    async getListing(id: string) {
      const listing = listings.find(item => item.id === id);
      // Sold listings are visible only to their owner (contract §7, endpoint 5).
      if (!listing || (listing.status !== 'Available' && listing.sellerId !== userId)) throw notFound();
      return clone(listing);
    },

    async getMyListings(status?: ListingStatus) {
      return listings
        .filter(item => item.sellerId === userId && (!status || item.status === status))
        .sort(newestFirst)
        .map(clone);
    },

    async createListing(input: ListingInput) {
      checkImages(input.images);
      const base: Listing = {
        ...input,
        id: `local-${now()}-${++sequence}`,
        sellerId: userId,
        status: 'Available',
        createdAt: new Date(now()).toISOString(),
      };
      const listing = applyInput(base, input);
      listings = [listing, ...listings];
      return clone(listing);
    },

    async updateListing(id: string, input: ListingInput) {
      const existing = findOwned(id);
      checkImages(input.images);
      // FL-3: status, owner and creation time are preserved, so an edited Sold listing stays Sold.
      const updated = applyInput(existing, input);
      listings = listings.map(item => (item.id === id ? updated : item));
      return clone(updated);
    },

    async markSold(id: string) {
      const existing = findOwned(id);
      if (existing.status === 'Sold') {
        throw new ApiError(409, 'ALREADY_SOLD', 'This listing is already marked as sold.');
      }
      listings = updateOwnedListing(listings, id, userId, { status: 'Sold' });
      return clone(listings.find(item => item.id === id)!);
    },

    async deleteListing(id: string) {
      const existing = listings.find(item => item.id === id);
      if (!existing) return; // already gone: treated as success, like a 404
      if (existing.sellerId !== userId) throw new ApiError(403, 'FORBIDDEN', "You can't modify this listing.");
      listings = deleteOwnedListing(listings, id, userId);
    },

    async recordSearch(query: string, category: Category | 'All') {
      const trimmed = query.trim().slice(0, 200);
      if (trimmed.length < 2) return false;
      const last = searches[searches.length - 1];
      if (last && last.query.toLowerCase() === trimmed.toLowerCase() && now() - last.at < DUPLICATE_SEARCH_WINDOW_MS) {
        return false;
      }
      searches.push({ query: trimmed, category: category === 'All' ? null : category, at: now() });
      return true;
    },

    async getRecommendations(limit = 20): Promise<Recommendations> {
      const basedOn = recentQueries();
      if (!basedOn.length) {
        return { state: 'no_history', basedOn, expandedTerms: [], items: [], message: 'Search for something to get recommendations.' };
      }
      // Mock mode has no AI service, so it behaves like the contract's fallback path:
      // the original queries are the search terms (contract §10.1, step 3).
      const terms = basedOn.map(query => query.toLowerCase());
      const ranked = listings
        .filter(item => item.status === 'Available' && item.sellerId !== userId) // D9: never your own
        .map(item => ({ item, score: terms.filter(term => matches(item, term)).length }))
        .filter(entry => entry.score > 0)
        .sort((a, b) => b.score - a.score || newestFirst(a.item, b.item))
        .slice(0, Math.min(Math.max(limit, 1), 50))
        .map(entry => clone(entry.item));
      if (!ranked.length) {
        return { state: 'no_matches', basedOn, expandedTerms: terms, items: [], message: 'No suggestions match your recent searches yet.' };
      }
      return { state: 'fallback', basedOn, expandedTerms: terms, items: ranked, message: 'Showing results for your recent searches.' };
    },
  };
}

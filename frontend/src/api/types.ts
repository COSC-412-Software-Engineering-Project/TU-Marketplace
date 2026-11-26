// Wire types: exactly the JSON shapes in api-integration-contract.md §5–§7.
// The rest of the app keeps using `Listing` from ../listings/model; see mappers.ts.
import type { Category, Listing, ListingInput, ListingStatus } from '../listings/model';

/** Listing as Express sends it (contract §5.1). `id` is an integer sent as a string (D11). */
export interface ApiListing {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  price: number;
  category: Listing['category'];
  condition: Listing['condition'];
  images: string[];
  preferredMeetupLocation: Listing['preferredMeetupLocation'];
  contactEmail: string | null;
  contactPhone: string | null;
  status: ListingStatus;
  createdAt: string;
  updatedAt: string;
}

/** Create/edit request body (contract §5.3). Cleared contacts are sent as null (full replacement). */
export interface ApiListingInput {
  title: string;
  description: string;
  price: number;
  category: Listing['category'];
  condition: Listing['condition'];
  images: string[];
  preferredMeetupLocation: Listing['preferredMeetupLocation'];
  contactEmail: string | null;
  contactPhone: string | null;
}

export interface ItemsResponse<T> {
  items: T[];
}

/** GET /me (contract §7, endpoint 1). */
export interface Me {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

/** GET /categories item (endpoint 2). */
export interface CategoryOption {
  id: number;
  name: Category;
}

/** GET /meetup-locations item (endpoint 3). */
export interface MeetupLocationOption {
  id: number;
  name: Listing['preferredMeetupLocation'];
  description: string | null;
}

export type RecommendationState = 'ok' | 'no_history' | 'no_matches' | 'fallback';

/** GET /recommendations response (endpoint 12), wire form. */
export interface ApiRecommendations {
  state: RecommendationState;
  basedOn: string[];
  expandedTerms: string[];
  items: ApiListing[];
  message: string | null;
}

/** Recommendations as used by the app (items mapped to `Listing`). */
export interface Recommendations {
  state: RecommendationState;
  basedOn: string[];
  expandedTerms: string[];
  items: Listing[];
  message: string | null;
}

export interface ListingQuery {
  /** Last *submitted* search text (FL-2). Empty → browse mode. */
  q?: string;
  /** Category chip; "All" means no filter and is never sent. */
  category?: Category | 'All';
  limit?: number;
}

/** Everything the screens need from the backend. Implemented by the HTTP client and by mock mode. */
export interface MarketplaceApi {
  readonly mode: 'http' | 'mock';
  /** The signed-in student's ID, or null when unknown (HTTP mode before authentication exists). */
  currentUserId(): string | null;
  health(): Promise<{ status: string }>;
  getMe(): Promise<Me>;
  getCategories(): Promise<CategoryOption[]>;
  getMeetupLocations(): Promise<MeetupLocationOption[]>;
  getListings(query?: ListingQuery): Promise<Listing[]>;
  getListing(id: string): Promise<Listing>;
  getMyListings(status?: ListingStatus): Promise<Listing[]>;
  createListing(input: ListingInput): Promise<Listing>;
  updateListing(id: string, input: ListingInput): Promise<Listing>;
  markSold(id: string): Promise<Listing>;
  /** Resolves when the listing is gone, including when it was already deleted (404). */
  deleteListing(id: string): Promise<void>;
  /** Records a submitted search. Resolves false when nothing was recorded. */
  recordSearch(query: string, category: Category | 'All'): Promise<boolean>;
  getRecommendations(limit?: number): Promise<Recommendations>;
}

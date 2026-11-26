// Single entry point for the screens. `api` is the Express client, or the in-memory mock when
// mock mode is on (see config.ts). Both implement the same `MarketplaceApi` interface.
import { isMockApi } from './config';
import { httpApi } from './http';
import { createMockApi } from './mock';
import type { MarketplaceApi } from './types';

export const api: MarketplaceApi = isMockApi() ? createMockApi() : httpApi;

export { getApiBaseUrl, isMockApi } from './config';
export { ApiError, isApiError, userMessage, type ApiErrorCode } from './errors';
export { setAuthSessionProvider, type AuthSessionProvider } from './auth';
export { prepareImagesForSave, rememberPickedPhotos, isUploadedUrl } from './uploads';
export { createMockApi } from './mock';
export { httpApi } from './http';
export type {
  ApiListing, ApiListingInput, ApiRecommendations, CategoryOption, ItemsResponse, ListingQuery,
  MarketplaceApi, Me, MeetupLocationOption, RecommendationState, Recommendations,
} from './types';

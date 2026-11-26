// Low-level HTTP client for the Express API (api-integration-contract.md §3).
import { getAccessToken } from './auth';
import { getApiBaseUrl, REQUEST_TIMEOUT_MS } from './config';
import { ApiError, parseErrorResponse } from './errors';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type QueryParams = Record<string, string | number | null | undefined>;

export interface RequestOptions {
  query?: QueryParams;
  /** JSON body. Omit for requests without a body. */
  body?: unknown;
  /** Send the Supabase Bearer token. Default true; only GET /health uses false. */
  auth?: boolean;
}

/** Joins base URL, path and query. Empty/undefined/null query values are omitted. */
export function buildUrl(baseUrl: string, path: string, query?: QueryParams): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const params = Object.entries(query ?? {})
    .filter(([, value]) => value !== undefined && value !== null && String(value) !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return `${baseUrl}${cleanPath}${params.length ? `?${params.join('&')}` : ''}`;
}

/**
 * Sends one JSON request and returns the parsed body (`undefined` for 204 No Content).
 * Throws `ApiError` for HTTP errors (parsed from the contract's error shape), network
 * failures, timeouts and missing configuration.
 */
export async function apiRequest<T>(method: HttpMethod, path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiError(0, 'CONFIG_ERROR', 'The TU Marketplace API address is not configured. Set EXPO_PUBLIC_API_URL or use mock mode.');
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.auth !== false) {
    const token = await getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(buildUrl(baseUrl, path, options.query), {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } catch {
    throw controller.signal.aborted
      ? new ApiError(0, 'TIMEOUT', 'TU Marketplace took too long to respond. Try again.')
      : new ApiError(0, 'NETWORK_ERROR', "Can't reach TU Marketplace. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      if (response.ok) throw new ApiError(response.status, 'INTERNAL', 'The server sent a response the app could not read.');
    }
  }
  if (!response.ok) throw parseErrorResponse(response.status, body);
  return body as T;
}

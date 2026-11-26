// Runtime configuration from Expo public environment variables
// (api-integration-contract.md §11). Values are read through literal
// `process.env.EXPO_PUBLIC_*` expressions so Expo can inline them at build time.
// Never put secrets in EXPO_PUBLIC_* variables: they ship inside the app bundle.

/** Express base URL including `/api/v1`, without a trailing slash. Empty when unset. */
export function getApiBaseUrl(): string {
  const raw = process.env.EXPO_PUBLIC_API_URL ?? '';
  return raw.trim().replace(/\/+$/, '');
}

/**
 * Mock mode keeps the prototype working without the Express backend.
 * - `EXPO_PUBLIC_USE_MOCK_API=true`  → always mock
 * - `EXPO_PUBLIC_USE_MOCK_API=false` → always call Express
 * - unset                            → mock unless `EXPO_PUBLIC_API_URL` is configured
 */
export function isMockApi(): boolean {
  const flag = (process.env.EXPO_PUBLIC_USE_MOCK_API ?? '').trim().toLowerCase();
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  return getApiBaseUrl() === '';
}

/**
 * Supabase project URL and publishable (anon) key (contract §11). Both are public values protected
 * by RLS. Empty strings when unset; `isSupabaseConfigured()` says whether login can work.
 */
export function getSupabaseConfig(): { url: string; anonKey: string } {
  return {
    url: (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, ''),
    anonKey: (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim(),
  };
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getSupabaseConfig();
  return url !== '' && anonKey !== '';
}

/** Client-side request timeout. */
export const REQUEST_TIMEOUT_MS = 15_000;

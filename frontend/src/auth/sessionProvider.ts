// Connects the Supabase session to the Express API client (api-integration-contract.md §4:
// "Get token for Express"). No React Native imports, so tests can use a fake auth client.
import type { AuthSessionProvider } from '../api/auth';

/** The one supabase-js call this needs: `supabase.auth.getSession()`. */
export interface SessionSource {
  getSession(): Promise<{ data: { session: { access_token: string } | null } }>;
}

/**
 * `getAccessToken` asks supabase-js each time, so a refreshed token is used automatically.
 * `getUserId` reads the signed-in student's ID kept by AuthProvider.
 */
export function createSupabaseSessionProvider(
  auth: SessionSource,
  getUserId: () => string | null,
): AuthSessionProvider {
  return {
    async getAccessToken() {
      try {
        const { data } = await auth.getSession();
        return data.session?.access_token ?? null;
      } catch {
        return null; // the request then goes out without a token and Express answers 401
      }
    },
    getUserId,
  };
}

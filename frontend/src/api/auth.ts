// Authentication hook-up point for the API layer (api-integration-contract.md §4).
//
// src/auth/AuthProvider.tsx calls `setAuthSessionProvider` at startup with a provider built by
// src/auth/sessionProvider.ts, which reads the current Supabase session's access token, so every
// Express request carries `Authorization: Bearer <token>`. Before that, or when signed out, no
// token is sent and Express answers protected endpoints with 401 UNAUTHENTICATED.
// Mock mode does not need a token.

export interface AuthSessionProvider {
  /** The Supabase access token (JWT) to send as `Authorization: Bearer <token>`, or null. */
  getAccessToken(): Promise<string | null>;
  /** The signed-in student's Supabase user ID (UUID), or null. */
  getUserId(): string | null;
}

const signedOut: AuthSessionProvider = {
  getAccessToken: async () => null,
  getUserId: () => null,
};

let provider: AuthSessionProvider = signedOut;

export function setAuthSessionProvider(next: AuthSessionProvider | null): void {
  provider = next ?? signedOut;
}

export function getAccessToken(): Promise<string | null> {
  return provider.getAccessToken();
}

export function getSessionUserId(): string | null {
  return provider.getUserId();
}

// Authentication hook-up point for the API layer (api-integration-contract.md §4).
//
// The Supabase login screen and session handling are a separate R1 task (team plan F2–F5).
// When they exist, call `setAuthSessionProvider` once at startup with functions that read the
// current Supabase session, e.g.:
//
//   setAuthSessionProvider({
//     getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
//     getUserId: () => currentSession?.user.id ?? null,
//   });
//
// Until then no token is sent, so a real Express backend will answer protected endpoints with
// 401 UNAUTHENTICATED. Mock mode does not need a token.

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

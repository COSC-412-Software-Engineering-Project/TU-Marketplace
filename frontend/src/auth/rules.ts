// Authentication rules and messages (api-integration-contract.md §4, REQ-01, REQ-02, REQ-12).
// Pure functions with no React Native or Supabase imports, so tests can run them in Node.

/** Same rule as the `profiles.tu_email` CHECK in database/001_schema.sql (REQ-01.2). */
export const TOWSON_EMAIL_RE = /^[^@\s]+@students\.towson\.edu$/;
/** FINAL D2: minimum password length, matching the Supabase dashboard setting. */
export const MIN_PASSWORD_LENGTH = 8;
/** Supabase Auth hashes passwords with bcrypt, which only uses the first 72 bytes. */
export const MAX_PASSWORD_LENGTH = 72;

export const AUTH_MESSAGES = {
  emailRequired: 'Enter your Towson email address.',
  emailNotTowson: 'Use your @students.towson.edu email address.',
  passwordRequired: 'Enter your password.',
  passwordTooShort: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
  passwordTooLong: `Use ${MAX_PASSWORD_LENGTH} characters or fewer.`,
  passwordMismatch: 'Passwords do not match.',
  checkEmail: 'Check your Towson email to verify your account, then come back and log in.',
  alreadyRegistered: 'This email is already registered. Log in instead.',
  notVerified: 'Verify your email first. Open the link we sent to your Towson inbox, then log in.',
  badCredentials: 'Incorrect email or password.',
  network: "Can't reach the login service. Check your connection and try again.",
  rateLimited: 'Too many attempts. Wait a minute and try again.',
  emailRateLimited: 'Too many verification emails were sent. Wait a few minutes and try again.',
  weakPassword: `Choose a stronger password with at least ${MIN_PASSWORD_LENGTH} characters.`,
  signupDisabled: 'Registration is turned off right now. Ask the TU Marketplace team for help.',
  signupFailed: 'Registration failed. Check that you used your @students.towson.edu email and try again.',
  loginFailed: 'Login failed. Try again.',
  resendSent: 'Verification email sent. Check your Towson inbox.',
  resendFailed: "Couldn't resend the verification email. Try again.",
  logoutFailed: 'Logout failed. Try again.',
  sessionNotVerified: 'Your email is not verified yet. Open the link we sent to your Towson inbox, then log in.',
  sessionNotTowson: 'TU Marketplace is only for @students.towson.edu accounts.',
  notConfigured: 'Login is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in frontend/.env, then restart Expo with `npx expo start -c`.',
} as const;

export type AuthMode = 'login' | 'register';
export interface AuthFieldErrors {
  email?: string;
  password?: string;
  confirmPassword?: string;
}

/** Trimmed, lowercase email (the database stores `lower(email)`). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isTowsonEmail(email: string): boolean {
  return TOWSON_EMAIL_RE.test(normalizeEmail(email));
}

/** Client checks before calling Supabase (REQ-01.2, REQ-01.3, D2). Returns {} when valid. */
export function validateAuthForm(
  mode: AuthMode,
  input: { email: string; password: string; confirmPassword?: string },
): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const email = normalizeEmail(input.email);
  if (!email) errors.email = AUTH_MESSAGES.emailRequired;
  else if (!TOWSON_EMAIL_RE.test(email)) errors.email = AUTH_MESSAGES.emailNotTowson;

  if (!input.password) errors.password = AUTH_MESSAGES.passwordRequired;
  else if (mode === 'register') {
    if (input.password.length < MIN_PASSWORD_LENGTH) errors.password = AUTH_MESSAGES.passwordTooShort;
    else if (input.password.length > MAX_PASSWORD_LENGTH) errors.password = AUTH_MESSAGES.passwordTooLong;
    if (input.password !== (input.confirmPassword ?? '')) errors.confirmPassword = AUTH_MESSAGES.passwordMismatch;
  }
  return errors;
}

/** The parts of a Supabase AuthError this app looks at (duck-typed so tests need no SDK). */
interface AuthErrorLike {
  name?: string;
  code?: string;
  status?: number;
  message?: string;
}

function asAuthError(error: unknown): AuthErrorLike {
  return error && typeof error === 'object' ? (error as AuthErrorLike) : {};
}

function isNetworkError(e: AuthErrorLike): boolean {
  // supabase-js reports fetch failures as AuthRetryableFetchError with status 0 or undefined.
  return e.name === 'AuthRetryableFetchError' || e.status === 0 || e.name === 'TypeError';
}

function isRateLimit(e: AuthErrorLike): boolean {
  return e.code === 'over_request_rate_limit' || e.status === 429;
}

/**
 * Login error → message (REQ-02.3, REQ-02.5). Never says whether the email or the password was wrong.
 */
export function loginErrorMessage(error: unknown): string {
  const e = asAuthError(error);
  if (e.code === 'email_not_confirmed') return AUTH_MESSAGES.notVerified;
  if (isNetworkError(e)) return AUTH_MESSAGES.network;
  if (isRateLimit(e)) return AUTH_MESSAGES.rateLimited;
  if (e.code === 'invalid_credentials' || e.status === 400 || e.status === 401 || e.status === 422) {
    return AUTH_MESSAGES.badCredentials;
  }
  return AUTH_MESSAGES.loginFailed;
}

/** Registration error → message (REQ-01.4, REQ-01.7). */
export function signUpErrorMessage(error: unknown): string {
  const e = asAuthError(error);
  if (e.code === 'user_already_exists' || e.code === 'email_exists') return AUTH_MESSAGES.alreadyRegistered;
  if (e.code === 'weak_password') return AUTH_MESSAGES.weakPassword;
  if (e.code === 'over_email_send_rate_limit') return AUTH_MESSAGES.emailRateLimited;
  if (e.code === 'signup_disabled' || e.code === 'email_provider_disabled') return AUTH_MESSAGES.signupDisabled;
  if (e.code === 'email_address_invalid' || e.code === 'email_address_not_authorized') return AUTH_MESSAGES.emailNotTowson;
  if (isNetworkError(e)) return AUTH_MESSAGES.network;
  if (isRateLimit(e)) return AUTH_MESSAGES.rateLimited;
  // The profiles trigger rejects non-Towson emails as "Database error saving new user" (database spec §4.1).
  return AUTH_MESSAGES.signupFailed;
}

export function resendErrorMessage(error: unknown): string {
  const e = asAuthError(error);
  if (e.code === 'over_email_send_rate_limit' || isRateLimit(e)) return AUTH_MESSAGES.emailRateLimited;
  if (isNetworkError(e)) return AUTH_MESSAGES.network;
  return AUTH_MESSAGES.resendFailed;
}

/**
 * With "Confirm email" on, Supabase does not report an existing address as an error. It returns a
 * user whose `identities` array is empty (contract §4, check V1).
 */
export function isExistingAccountSignUp(user: { identities?: unknown[] | null } | null | undefined): boolean {
  return Array.isArray(user?.identities) && user.identities.length === 0;
}

export type SessionCheck = 'ok' | 'none' | 'unverified' | 'not_towson';

/** Decides whether a Supabase session may enter the app (REQ-01.6, REQ-02.3, REQ-01.2). */
export function checkSessionUser(
  user: { email?: string | null; email_confirmed_at?: string | null } | null | undefined,
): SessionCheck {
  if (!user) return 'none';
  if (!user.email_confirmed_at) return 'unverified';
  if (!user.email || !isTowsonEmail(user.email)) return 'not_towson';
  return 'ok';
}

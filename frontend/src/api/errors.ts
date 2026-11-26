import type { FormErrors } from '../listings/model';

/** Error codes from api-integration-contract.md §3.1, plus client-side codes (no HTTP response). */
export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'EMAIL_NOT_VERIFIED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'ALREADY_SOLD'
  | 'INTERNAL'
  // client-side only:
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'CONFIG_ERROR'
  | 'UPLOAD_NOT_AVAILABLE';

const SERVER_CODES: readonly ApiErrorCode[] = [
  'VALIDATION_ERROR', 'UNAUTHENTICATED', 'EMAIL_NOT_VERIFIED', 'FORBIDDEN', 'NOT_FOUND', 'ALREADY_SOLD', 'INTERNAL',
];

/** Form field keys the API may return in `error.fields` (contract §3.1). */
const FIELD_KEYS = [
  'title', 'description', 'price', 'category', 'condition', 'images',
  'preferredMeetupLocation', 'contactEmail', 'contactPhone',
] as const;

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly fields?: FormErrors;

  constructor(status: number, code: ApiErrorCode, message: string, fields?: FormErrors) {
    super(message);
    // Keeps `instanceof ApiError` working after Babel/Hermes class transforms.
    Object.setPrototypeOf(this, ApiError.prototype);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    if (fields && Object.keys(fields).length) this.fields = fields;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

function codeForStatus(status: number): ApiErrorCode {
  if (status === 400) return 'VALIDATION_ERROR';
  if (status === 401) return 'UNAUTHENTICATED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'ALREADY_SOLD';
  return 'INTERNAL';
}

/** Turns an HTTP error response body into an ApiError, tolerating non-standard bodies. */
export function parseErrorResponse(status: number, body: unknown): ApiError {
  const error = (body && typeof body === 'object' && 'error' in body)
    ? (body as { error?: unknown }).error
    : undefined;
  if (error && typeof error === 'object') {
    const { code, message, fields } = error as { code?: unknown; message?: unknown; fields?: unknown };
    const knownCode = SERVER_CODES.find(value => value === code) ?? codeForStatus(status);
    const text = typeof message === 'string' && message.trim() ? message : defaultMessage(knownCode);
    return new ApiError(status, knownCode, text, pickFieldErrors(fields));
  }
  const fallbackCode = codeForStatus(status);
  return new ApiError(status, fallbackCode, defaultMessage(fallbackCode));
}

function pickFieldErrors(fields: unknown): FormErrors | undefined {
  if (!fields || typeof fields !== 'object') return undefined;
  const result: FormErrors = {};
  for (const key of FIELD_KEYS) {
    const value = (fields as Record<string, unknown>)[key];
    if (typeof value === 'string' && value.trim()) result[key] = value;
  }
  return Object.keys(result).length ? result : undefined;
}

function defaultMessage(code: ApiErrorCode): string {
  switch (code) {
    case 'VALIDATION_ERROR': return 'One or more fields are invalid.';
    case 'UNAUTHENTICATED': return 'Please log in again.';
    case 'EMAIL_NOT_VERIFIED': return 'Verify your Towson email first.';
    case 'FORBIDDEN': return "You can't modify this listing.";
    case 'NOT_FOUND': return 'This listing is no longer available.';
    case 'ALREADY_SOLD': return 'This listing is already marked as sold.';
    case 'NETWORK_ERROR': return "Can't reach TU Marketplace. Check your connection and try again.";
    case 'TIMEOUT': return 'TU Marketplace took too long to respond. Try again.';
    default: return 'Something went wrong. Try again.';
  }
}

/** A safe, human-readable message for any thrown value. */
export function userMessage(error: unknown, fallback: string): string {
  if (isApiError(error) && error.message) return error.message;
  return fallback;
}

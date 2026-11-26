'use strict';

/**
 * Standard API error (contract §3.1).
 * Every 4xx/5xx response has the shape { error: { code, message, fields? } }.
 */
class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    if (fields && Object.keys(fields).length > 0) this.fields = fields;
  }
}

const validationError = (fields, message = 'One or more fields are invalid.') =>
  new ApiError(400, 'VALIDATION_ERROR', message, fields);

const unauthenticated = (message = 'You must be logged in.') =>
  new ApiError(401, 'UNAUTHENTICATED', message);

const emailNotVerified = () =>
  new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Verify your email first.');

const forbidden = (message = 'You can only change your own listings.') =>
  new ApiError(403, 'FORBIDDEN', message);

const notFound = (message = 'Not found.') => new ApiError(404, 'NOT_FOUND', message);

const alreadySold = () =>
  new ApiError(409, 'ALREADY_SOLD', 'This listing is already marked as Sold.');

const internal = (message = 'Something went wrong. Please try again.') =>
  new ApiError(500, 'INTERNAL', message);

/** Unknown routes → 404 in the standard shape. */
function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } });
}

/** Global error handler: never leaks stack traces or SQL to the client. */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Malformed JSON body from express.json()
  if (err && err.type === 'entity.parse.failed') {
    return res
      .status(400)
      .json({ error: { code: 'VALIDATION_ERROR', message: 'Request body must be valid JSON.' } });
  }
  if (err && err.type === 'entity.too.large') {
    return res
      .status(400)
      .json({ error: { code: 'VALIDATION_ERROR', message: 'Request body is too large.' } });
  }

  if (err instanceof ApiError) {
    const body = { code: err.code, message: err.message };
    if (err.fields) body.fields = err.fields;
    return res.status(err.status).json({ error: body });
  }

  // Unexpected error: log details on the server only.
  console.error('[error]', req.method, req.originalUrl, err && (err.stack || err.message || err));
  return res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } });
}

/** Throw a 500 if a Supabase call returned an error. */
function throwIfDbError(error, context) {
  if (error) {
    const e = new Error(`${context}: ${error.message || JSON.stringify(error)}`);
    e.db = error;
    throw e;
  }
}

module.exports = {
  ApiError,
  validationError,
  unauthenticated,
  emailNotVerified,
  forbidden,
  notFound,
  alreadySold,
  internal,
  notFoundHandler,
  errorHandler,
  throwIfDbError,
};

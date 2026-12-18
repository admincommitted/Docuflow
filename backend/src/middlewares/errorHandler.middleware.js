import { ZodError } from 'zod';
import { ApiError } from '../core/http/index.js';

const errorReference = () => Date.now().toString(36).toUpperCase();

function answerFor(error, reference) {
  if (error instanceof ApiError) return { status: error.statusCode, body: error.toBody() };
  if (error instanceof ZodError) {
    const errors = error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }));
    return { status: 400, body: { success: false, error: 'Some fields are not valid', errors } };
  }
  const status = Number(error.statusCode || error.status) || 500;
  if (status === 413) return { status, body: { success: false, error: 'The data sent is too large.' } };
  if (status < 500) return { status, body: { success: false, error: error.message || 'Bad request' } };
  return {
    status,
    body: {
      success: false,
      error: `Something went wrong (ref ${reference}). If it repeats, tell the admin this reference.`,
    },
  };
}

/** The last middleware: every error ends here as one JSON answer; internal details are only logged. */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const reference = errorReference();
  const { status, body } = answerFor(error, reference);
  if (status >= 500) {
    // a failed query keeps the database's own reason in .cause: print it first, the long SQL after
    const reason = error.cause ? ` (${error.cause.code || ''} ${error.cause.number || ''} ${error.cause.message})` : '';
    console.error(`[API ${reference}] ${req.method} ${req.originalUrl.split('?')[0]} -> ${error.name}${reason}`);
    console.error(error.stack || error);
  }
  return res.status(status).json(body);
}

/** Any /api path no router answered. */
export function apiNotFound(req, res) {
  res.status(404).json({ success: false, error: `API not found: ${req.method} ${req.originalUrl.split('?')[0]}` });
}

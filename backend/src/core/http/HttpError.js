/** Errors a service or middleware throws; errorHandler.middleware.js turns them into { success: false, error }. */
export class ApiError extends Error {
  constructor(statusCode, message, { details } = {}) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
  }

  toBody() {
    return { success: false, error: this.message, ...(this.details !== undefined && { details: this.details }) };
  }
}

export class BadRequestError extends ApiError {
  constructor(message = 'Bad request', options) {
    super(400, message, options);
  }
}

export class UnauthorizedError extends ApiError {
  constructor(message = 'Please log in.', options) {
    super(401, message, options);
  }
}

export class ForbiddenError extends ApiError {
  constructor(message = 'You do not have the right to do this', options) {
    super(403, message, options);
  }
}

export class NotFoundError extends ApiError {
  constructor(message = 'Not found', options) {
    super(404, message, options);
  }
}

export class ConflictError extends ApiError {
  constructor(message = 'Already exists', options) {
    super(409, message, options);
  }
}

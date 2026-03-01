/** Base exception for all Qomplement SDK errors. */
export class QomplementError extends Error {
  statusCode?: number;
  response?: Record<string, any>;

  constructor(message: string, statusCode?: number, response?: Record<string, any>) {
    super(message);
    this.name = "QomplementError";
    this.statusCode = statusCode;
    this.response = response;
  }
}

/** Raised when the API key is invalid or missing. */
export class AuthenticationError extends QomplementError {
  constructor(message: string = "Invalid API key", statusCode?: number) {
    super(message, statusCode);
    this.name = "AuthenticationError";
  }
}

/** Raised when the rate limit is exceeded. */
export class RateLimitError extends QomplementError {
  retryAfter?: number;

  constructor(message: string = "Rate limit exceeded", retryAfter?: number, statusCode?: number) {
    super(message, statusCode);
    this.name = "RateLimitError";
    this.retryAfter = retryAfter;
  }
}

/** Raised when a resource (job, file) is not found. */
export class NotFoundError extends QomplementError {
  constructor(message: string = "Not found", statusCode?: number) {
    super(message, statusCode);
    this.name = "NotFoundError";
  }
}

/** Raised when the request is invalid. */
export class ValidationError extends QomplementError {
  constructor(message: string = "Validation error", statusCode?: number) {
    super(message, statusCode);
    this.name = "ValidationError";
  }
}

/** Raised when a job takes too long to complete. */
export class TimeoutError extends QomplementError {
  constructor(message: string = "Job timed out") {
    super(message);
    this.name = "TimeoutError";
  }
}

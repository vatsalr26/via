/** Error codes the API returns. The UI maps each to a message and a next step. */
export type ErrorCode =
  | 'NO_KEY'
  | 'BAD_REQUEST'
  | 'RATE_LIMITED'
  | 'UPSTREAM_TIMEOUT'
  | 'UPSTREAM_ERROR'
  | 'UPSTREAM_REJECTED_KEY'
  | 'UPSTREAM_RATE_LIMITED'
  | 'INVALID_UPSTREAM_DATA'
  | 'NOT_FOUND'
  | 'OUTSIDE_COVERAGE'
  /** A results page cursor that is empty, malformed or no longer valid. */
  | 'STALE_PAGE'
  | 'INTERNAL';

const status: Record<ErrorCode, number> = {
  NO_KEY: 503,
  BAD_REQUEST: 400,
  RATE_LIMITED: 429,
  UPSTREAM_TIMEOUT: 504,
  UPSTREAM_ERROR: 502,
  UPSTREAM_REJECTED_KEY: 502,
  UPSTREAM_RATE_LIMITED: 503,
  INVALID_UPSTREAM_DATA: 502,
  NOT_FOUND: 404,
  OUTSIDE_COVERAGE: 422,
  STALE_PAGE: 410,
  INTERNAL: 500,
};

export class AppError extends Error {
  constructor(public code: ErrorCode, message: string, public detail?: unknown) {
    super(message);
    this.name = 'AppError';
  }
  get status() {
    return status[this.code];
  }
}

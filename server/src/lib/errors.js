import { ERROR_CODES } from '@tillbook/shared/constants';

export class AppError extends Error {
  constructor(status, code, message, fields, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fields = fields;
    // Extra machine-readable context, e.g. { productId, available } for stock errors.
    this.details = details;
  }
}

export const insufficientStock = (message, details) =>
  new AppError(409, ERROR_CODES.INSUFFICIENT_STOCK, message, undefined, details);

export const badRequest = (message, fields) =>
  new AppError(400, ERROR_CODES.VALIDATION_ERROR, message, fields);

export const unauthenticated = (message = 'Sign in to continue.') =>
  new AppError(401, ERROR_CODES.UNAUTHENTICATED, message);

export const forbidden = (message = 'You do not have permission to do this.') =>
  new AppError(403, ERROR_CODES.FORBIDDEN, message);

export const notFound = (message = 'Not found.') =>
  new AppError(404, ERROR_CODES.NOT_FOUND, message);

export const conflict = (message, fields) =>
  new AppError(409, ERROR_CODES.CONFLICT, message, fields);

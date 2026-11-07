import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { ERROR_CODES } from '@tillbook/shared/constants';
import { AppError } from '#src/lib/errors.js';
import { logger } from '#src/lib/logger.js';

function zodFields(error) {
  const fields = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    fields[key] ??= issue.message;
  }
  return fields;
}

function toResponse(err) {
  if (err instanceof AppError) {
    return {
      status: err.status,
      code: err.code,
      message: err.message,
      fields: err.fields,
      details: err.details,
    };
  }
  if (err instanceof ZodError) {
    return {
      status: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Some fields are invalid. Check the highlighted fields and try again.',
      fields: zodFields(err),
    };
  }
  if (err?.code === 11000) {
    const fields = Object.fromEntries(
      Object.keys(err.keyValue ?? err.keyPattern ?? {}).map((key) => [key, 'Already exists']),
    );
    return {
      status: 409,
      code: ERROR_CODES.CONFLICT,
      message: 'This record already exists.',
      fields,
    };
  }
  if (err instanceof mongoose.Error.CastError) {
    return { status: 404, code: ERROR_CODES.NOT_FOUND, message: 'Not found.' };
  }
  if (err?.name === 'MulterError') {
    return {
      status: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message:
        err.code === 'LIMIT_FILE_SIZE'
          ? 'The file is larger than 2 MB. Split it into smaller files.'
          : 'The upload could not be read. Try again with one file.',
      fields: { file: err.code === 'LIMIT_FILE_SIZE' ? 'Too large' : 'Invalid upload' },
    };
  }
  if (err?.type === 'entity.parse.failed') {
    return {
      status: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Request body is not valid JSON.',
    };
  }
  if (err?.type === 'entity.too.large') {
    return {
      status: 413,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Request body is too large.',
    };
  }
  return null;
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: { code: ERROR_CODES.NOT_FOUND, message: `No route for ${req.method} ${req.path}` },
  });
}

// Express recognises error handlers by their four arguments.
export function errorHandler(err, req, res, _next) {
  const known = toResponse(err);
  if (!known) {
    (req.log ?? logger).error({ err }, 'Unhandled error');
    res.status(500).json({
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: 'Something failed on the server. Try again in a moment.',
      },
    });
    return;
  }
  const { status, code, message, fields, details } = known;
  res.status(status).json({
    error: { code, message, ...(fields ? { fields } : {}), ...(details ? { details } : {}) },
  });
}

import { z } from 'zod';
import mongoose from 'mongoose';
import { ApiError } from '../utils/http.js';

// Parses and replaces req.body / req.query with the validated (and stripped) value.
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const first = result.error.issues[0];
    const field = first.path.join('.');
    return next(new ApiError(400, field ? `${field}: ${first.message}` : first.message, 'VALIDATION'));
  }
  if (source === 'body') req.body = result.data;
  else req.validated = result.data;
  next();
};

export const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');

export const checkId = (name = 'id') => (req, _res, next) =>
  mongoose.isValidObjectId(req.params[name]) ? next() : next(new ApiError(400, 'Invalid id'));

export { z };

import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError, h } from '../utils/http.js';
import User from '../models/User.js';
import Admin from '../models/Admin.js';

const bearer = (req) => {
  const a = req.headers.authorization || '';
  return a.startsWith('Bearer ') ? a.slice(7) : null;
};

async function loadUser(req) {
  const token = bearer(req);
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    return null;
  }
  if (payload.role !== 'customer') return null;
  const user = await User.findById(payload.id);
  if (!user || user.isBlocked) return null;
  return user;
}

export const protect = h(async (req, _res, next) => {
  const user = await loadUser(req);
  if (!user) throw new ApiError(401, 'Please sign in to continue', 'UNAUTHENTICATED');
  req.user = user;
  next();
});

export const optionalAuth = h(async (req, _res, next) => {
  req.user = await loadUser(req);
  next();
});

// Admin tokens are signed with a different secret, so a customer token can never pass here.
export const adminProtect = h(async (req, _res, next) => {
  const token = bearer(req);
  if (!token) throw new ApiError(401, 'Admin sign-in required', 'UNAUTHENTICATED');
  let payload;
  try {
    payload = jwt.verify(token, env.jwtAdminSecret);
  } catch {
    throw new ApiError(401, 'Session expired, sign in again', 'UNAUTHENTICATED');
  }
  const admin = await Admin.findById(payload.id);
  if (!admin || !admin.isActive) throw new ApiError(401, 'Admin account not found', 'UNAUTHENTICATED');
  req.admin = admin;
  next();
});

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.admin || !roles.includes(req.admin.role)) return next(new ApiError(403, 'You do not have permission to do this'));
  next();
};

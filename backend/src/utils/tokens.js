import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

export const signUserToken = (user) => jwt.sign({ id: String(user._id), role: 'customer' }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

export const signAdminToken = (admin) =>
  jwt.sign({ id: String(admin._id), role: admin.role }, env.jwtAdminSecret, { expiresIn: env.jwtAdminExpiresIn });

export const hashPassword = (plain) => bcrypt.hash(plain, 12);
export const comparePassword = (plain, hash) => bcrypt.compare(plain, hash || '');

export const generateOtp = () => String(crypto.randomInt(100000, 1000000));
export const hashOtp = (otp) => crypto.createHash('sha256').update(String(otp)).digest('hex');

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

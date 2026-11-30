import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { OAuth2Client } from 'google-auth-library';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { protect } from '../middleware/auth.js';
import { validate, z } from '../middleware/validate.js';
import { ApiError, h } from '../utils/http.js';
import { comparePassword, generateOtp, hashOtp, hashPassword, safeEqual, signUserToken } from '../utils/tokens.js';
import { sendOtpMail } from '../utils/mailer.js';

const router = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts. Please try again in a few minutes.' } });
router.use(limiter);

const email = z.string().trim().toLowerCase().email('Enter a valid email');
const password = z.string().min(8, 'Password must be at least 8 characters').max(72).regex(/[A-Za-z]/, 'Password needs a letter').regex(/\d/, 'Password needs a number');
const otp = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');

async function issueOtp(user, purpose) {
  const code = generateOtp();
  user.otpHash = hashOtp(code);
  user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  user.otpPurpose = purpose;
  user.otpAttempts = 0;
  await user.save();
  // Respond immediately; the email goes out in the background (sendMail logs its own failures).
  sendOtpMail(user.email, code, purpose).catch(() => {});
}

async function consumeOtp(emailValue, code, purpose) {
  const user = await User.findOne({ email: emailValue }).select('+otpHash +otpExpires +otpPurpose +otpAttempts +passwordHash');
  if (!user || !user.otpHash || user.otpPurpose !== purpose) throw new ApiError(400, 'Invalid or expired code');
  if (user.otpExpires < new Date()) throw new ApiError(400, 'This code has expired. Request a new one.');
  if (user.otpAttempts >= 5) throw new ApiError(429, 'Too many wrong attempts. Request a new code.');
  if (!safeEqual(user.otpHash, hashOtp(code))) {
    user.otpAttempts += 1;
    await user.save();
    throw new ApiError(400, 'Incorrect code');
  }
  user.otpHash = undefined;
  user.otpExpires = undefined;
  user.otpPurpose = null;
  user.otpAttempts = 0;
  return user;
}

router.post(
  '/register',
  validate(z.object({ name: z.string().trim().min(2).max(80), email, password, phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number').optional().or(z.literal('')) })),
  h(async (req, res) => {
    const { name, email: em, password: pw, phone } = req.body;
    let user = await User.findOne({ email: em });
    if (user && user.isVerified) throw new ApiError(409, 'An account with this email already exists. Please sign in.');
    if (!user) user = new User({ email: em });
    user.name = name;
    user.phone = phone || '';
    user.passwordHash = await hashPassword(pw);
    await issueOtp(user, 'verify');
    res.status(201).json({ message: 'We sent a 6-digit code to your email', email: em });
  })
);

router.post(
  '/verify-otp',
  validate(z.object({ email, otp })),
  h(async (req, res) => {
    const user = await consumeOtp(req.body.email, req.body.otp, 'verify');
    user.isVerified = true;
    await user.save();
    res.json({ token: signUserToken(user), user: user.toPublic() });
  })
);

router.post(
  '/resend-otp',
  validate(z.object({ email, purpose: z.enum(['verify', 'reset']) })),
  h(async (req, res) => {
    const user = await User.findOne({ email: req.body.email });
    if (user && !(req.body.purpose === 'verify' && user.isVerified)) await issueOtp(user, req.body.purpose);
    res.json({ message: 'If the account exists, a new code has been sent' });
  })
);

router.post(
  '/login',
  validate(z.object({ email, password: z.string().min(1).max(72) })),
  h(async (req, res) => {
    const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
    if (!user || !user.passwordHash || !(await comparePassword(req.body.password, user.passwordHash))) throw new ApiError(401, 'Incorrect email or password');
    if (user.isBlocked) throw new ApiError(403, 'This account has been suspended. Contact support.');
    if (!user.isVerified) {
      await issueOtp(user, 'verify');
      throw new ApiError(403, 'Please verify your email. We sent you a new code.', 'UNVERIFIED');
    }
    res.json({ token: signUserToken(user), user: user.toPublic() });
  })
);

router.post(
  '/forgot-password',
  validate(z.object({ email })),
  h(async (req, res) => {
    const user = await User.findOne({ email: req.body.email });
    if (user && !user.isBlocked) await issueOtp(user, 'reset');
    // Same response either way so emails cannot be enumerated.
    res.json({ message: 'If an account exists for this email, a reset code has been sent' });
  })
);

router.post(
  '/reset-password',
  validate(z.object({ email, otp, password })),
  h(async (req, res) => {
    const user = await consumeOtp(req.body.email, req.body.otp, 'reset');
    user.passwordHash = await hashPassword(req.body.password);
    user.isVerified = true;
    await user.save();
    res.json({ token: signUserToken(user), user: user.toPublic() });
  })
);

const googleClient = env.googleClientId ? new OAuth2Client(env.googleClientId) : null;

router.post(
  '/google',
  validate(z.object({ credential: z.string().min(20) })),
  h(async (req, res) => {
    if (!googleClient) throw new ApiError(503, 'Google sign-in is not configured');
    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({ idToken: req.body.credential, audience: env.googleClientId });
      payload = ticket.getPayload();
    } catch {
      throw new ApiError(401, 'Google sign-in failed. Please try again.');
    }
    if (!payload?.email || !payload.email_verified) throw new ApiError(401, 'Your Google email is not verified');
    let user = await User.findOne({ email: payload.email.toLowerCase() });
    if (!user) user = new User({ email: payload.email.toLowerCase(), name: payload.name || payload.email.split('@')[0] });
    if (user.isBlocked) throw new ApiError(403, 'This account has been suspended. Contact support.');
    user.googleId = payload.sub;
    user.isVerified = true;
    if (!user.avatar && payload.picture) user.avatar = payload.picture;
    await user.save();
    res.json({ token: signUserToken(user), user: user.toPublic() });
  })
);

router.get('/me', protect, (req, res) => res.json({ user: req.user.toPublic() }));

export default router;

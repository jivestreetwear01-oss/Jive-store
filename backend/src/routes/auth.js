import { Router } from 'express';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { OAuth2Client } from 'google-auth-library';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { protect } from '../middleware/auth.js';
import { validate, z } from '../middleware/validate.js';
import { ApiError, h } from '../utils/http.js';
import { comparePassword, generateOtp, hashOtp, hashPassword, safeEqual, signUserToken } from '../utils/tokens.js';
import { sendOtpMail } from '../utils/mailer.js';
import { checkPhoneOtp, phoneOtpEnabled, sendPhoneOtp } from '../services/phoneOtp.js';

const router = Router();

// Which extra sign-in options the store has keys for. The pages show only these.
router.get('/methods', (_req, res) => res.json({ phone: phoneOtpEnabled, googleClientId: env.googleClientId || null }));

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

/* ---------- Mobile number + code ---------- */
const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');
const phoneSendLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many codes requested. Please try again later or use email.' } });

router.post(
  '/phone/send',
  phoneSendLimiter,
  validate(z.object({ phone })),
  h(async (req, res) => {
    await sendPhoneOtp(req.body.phone);
    res.json({ message: 'We sent a 6-digit code to your mobile' });
  })
);

// Right code: signs an existing customer in, or returns a short-lived ticket to finish a new account.
router.post(
  '/phone/verify',
  validate(z.object({ phone, otp })),
  h(async (req, res) => {
    await checkPhoneOtp(req.body.phone, req.body.otp);
    const user = await User.findOne({ verifiedPhone: req.body.phone });
    if (!user) return res.json({ needsDetails: true, ticket: jwt.sign({ phone: req.body.phone, role: 'phone-signup' }, env.jwtSecret, { expiresIn: '20m' }) });
    if (user.isBlocked) throw new ApiError(403, 'This account has been suspended. Contact support.');
    res.json({ token: signUserToken(user), user: user.toPublic() });
  })
);

router.post(
  '/phone/complete',
  validate(z.object({ ticket: z.string().min(20).max(1000), name: z.string().trim().min(2, 'Enter your name').max(80), email })),
  h(async (req, res) => {
    let verified;
    try {
      const t = jwt.verify(req.body.ticket, env.jwtSecret);
      if (t.role === 'phone-signup') verified = t.phone;
    } catch {}
    if (!verified) throw new ApiError(400, 'This took too long. Please verify your number again.', 'TICKET');
    let user = await User.findOne({ verifiedPhone: verified });
    if (!user) {
      try {
        user = await User.create({ name: req.body.name, contactEmail: req.body.email, phone: verified, verifiedPhone: verified, isVerified: true });
      } catch (err) {
        if (err.code !== 11000) throw err;
        user = await User.findOne({ verifiedPhone: verified }); // double tap: the first request made the account
        if (!user) throw err;
      }
    }
    if (user.isBlocked) throw new ApiError(403, 'This account has been suspended. Contact support.');
    res.status(201).json({ token: signUserToken(user), user: user.toPublic() });
  })
);

router.get('/me', protect, (req, res) => res.json({ user: req.user.toPublic() }));

export default router;

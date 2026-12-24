import { Router } from 'express';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { adminProtect, optionalAuth } from '../middleware/auth.js';
import { validate, z } from '../middleware/validate.js';
import { h } from '../utils/http.js';

// Push notifications for the JIVE iPhone/Android app (jive/mobile). The app gets an Expo push
// token from the phone and registers it here; an admin can then send a message to every app
// user through Expo's free push service (https://docs.expo.dev/push-notifications/sending-notifications/).

const pushTokenSchema = new mongoose.Schema(
  {
    token: { type: String, required: true, unique: true },
    platform: { type: String, enum: ['ios', 'android'], default: 'ios' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const PushToken = mongoose.models.PushToken || mongoose.model('PushToken', pushTokenSchema);

const router = Router();
const EXPO_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/;

router.post(
  '/register',
  rateLimit({ windowMs: 60 * 60 * 1000, max: 20 }),
  optionalAuth,
  validate(z.object({ token: z.string().regex(EXPO_TOKEN), platform: z.enum(['ios', 'android']).default('ios') })),
  h(async (req, res) => {
    const { token, platform } = req.body;
    const update = { platform, isActive: true };
    if (req.user) update.user = req.user._id;
    await PushToken.updateOne({ token }, { $set: update }, { upsert: true });
    res.json({ ok: true });
  })
);

// Admin: send one notification to every active app install. `url` is a store path to open on tap.
router.post(
  '/send',
  adminProtect,
  validate(z.object({ title: z.string().trim().min(1).max(60), body: z.string().trim().min(1).max(180), url: z.string().startsWith('/').max(200).optional() })),
  h(async (req, res) => {
    const { title, body, url } = req.body;
    const tokens = await PushToken.find({ isActive: true }).select('token').lean();
    let sent = 0;
    const dead = [];
    for (let i = 0; i < tokens.length; i += 100) {
      const batch = tokens.slice(i, i + 100);
      const r = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(batch.map((t) => ({ to: t.token, title, body, sound: 'default', data: url ? { url } : {} }))),
      });
      const json = await r.json().catch(() => ({}));
      (json.data || []).forEach((ticket, j) => {
        if (ticket.status === 'ok') sent += 1;
        else if (ticket.details?.error === 'DeviceNotRegistered') dead.push(batch[j].token);
      });
    }
    if (dead.length) await PushToken.updateMany({ token: { $in: dead } }, { $set: { isActive: false } });
    res.json({ total: tokens.length, sent, removed: dead.length });
  })
);

export default router;

import PhoneOtp, { PhoneOtpDay } from '../models/PhoneOtp.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { generateOtp, hashOtp, safeEqual } from '../utils/tokens.js';

// Sign-in codes for mobile numbers, sent through Fast2SMS (https://docs.fast2sms.com):
//  - smart: FAST2SMS_API_KEY + FAST2SMS_OTP_ID. Fast2SMS makes, sends (WhatsApp and/or SMS) and checks the code.
//  - quick: FAST2SMS_API_KEY + FAST2SMS_QUICK_SMS=true. We make and check the code. No DLT needed, but dear per SMS.
//  - console: PHONE_OTP_CONSOLE=true outside production. Prints the code instead of sending it (testing).
const { apiKey, otpId, quickSms, console: toConsole, dailyLimit } = env.phoneOtp;
const mode = apiKey && otpId ? 'smart' : apiKey && quickSms ? 'quick' : toConsole && !env.isProd ? 'console' : null;
export const phoneOtpEnabled = !!mode;

const COOLDOWN_MS = 30 * 1000;
const EXPIRY_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_PER_NUMBER = 6; // codes per number per day

// The day changes at midnight in India.
const today = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

async function fast2sms(path, body) {
  const res = await fetch(`https://www.fast2sms.com/dev/${path}`, {
    method: 'POST',
    headers: { Authorization: apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: data.return === true, status: res.status, message: [].concat(data.message || '').join(' ') };
}

export async function sendPhoneOtp(phone) {
  if (!mode) throw new ApiError(400, 'Phone sign-in is not available right now. Please use email.');
  const now = new Date();
  const day = today();
  await PhoneOtp.updateOne({ phone }, { $setOnInsert: { phone } }, { upsert: true });
  // Claim the send in one step, so two quick taps cannot send two codes.
  const claimed = await PhoneOtp.findOneAndUpdate(
    { phone, $and: [{ $or: [{ lastSentAt: null }, { lastSentAt: { $lte: new Date(now - COOLDOWN_MS) } }] }, { $or: [{ day: { $ne: day } }, { sentToday: { $lt: MAX_PER_NUMBER } }] }] },
    [{ $set: { sentToday: { $cond: [{ $eq: ['$day', day] }, { $add: ['$sentToday', 1] }, 1] }, day, lastSentAt: now, updatedAt: now } }],
    { new: true }
  );
  if (!claimed) {
    const row = await PhoneOtp.findOne({ phone });
    if (row && row.day === day && row.sentToday >= MAX_PER_NUMBER) throw new ApiError(429, 'Too many codes sent to this number today. Please use email or try tomorrow.');
    throw new ApiError(429, 'Please wait 30 seconds before asking for another code.');
  }
  await PhoneOtpDay.updateOne({ day }, { $setOnInsert: { day } }, { upsert: true });
  const total = await PhoneOtpDay.findOneAndUpdate({ day }, { $inc: { sent: 1 } }, { new: true });
  if (total.sent > dailyLimit) {
    console.error(`[phone-otp] daily limit of ${dailyLimit} codes reached`);
    throw new ApiError(400, 'Phone sign-in is busy right now. Please use email.');
  }

  const code = mode === 'smart' ? null : generateOtp();
  try {
    if (mode === 'console') console.log(`[phone-otp] code for ${phone}: ${code}`);
    else {
      const r = mode === 'smart'
        ? await fast2sms('otp/send', { otp_id: otpId, mobile: phone })
        : await fast2sms('bulkV2', { route: 'q', numbers: phone, message: `${code} is your JIVE sign-in code. It is valid for 10 minutes. Do not share it with anyone.` });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${r.message}`);
    }
  } catch (err) {
    console.error('[phone-otp] send failed:', err.message);
    throw new ApiError(400, 'We could not send the code. Please try again, or use email.');
  }
  await PhoneOtp.updateOne({ phone }, { codeHash: code ? hashOtp(code) : '', expires: new Date(Date.now() + EXPIRY_MS), attempts: 0 });
}

export async function checkPhoneOtp(phone, code) {
  if (!mode) throw new ApiError(400, 'Phone sign-in is not available right now. Please use email.');
  // Count the try before checking it, so parallel guesses cannot get past the limit.
  const row = await PhoneOtp.findOneAndUpdate({ phone, expires: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } }, { $inc: { attempts: 1 } }, { new: true });
  if (!row) {
    const used = await PhoneOtp.findOne({ phone, expires: { $gt: new Date() } });
    if (used) throw new ApiError(429, 'Too many wrong attempts. Request a new code.');
    throw new ApiError(400, 'This code has expired. Request a new one.');
  }
  let ok;
  if (mode === 'smart') {
    try {
      ok = (await fast2sms('otp/verify', { mobile: phone, otp: code })).ok;
    } catch (err) {
      console.error('[phone-otp] check failed:', err.message);
      throw new ApiError(400, 'We could not check the code. Please try again.');
    }
  } else ok = !!row.codeHash && safeEqual(row.codeHash, hashOtp(code));
  if (!ok) throw new ApiError(400, 'Incorrect code');
  // One use only: the request that clears the code wins.
  const used = await PhoneOtp.updateOne({ phone, expires: row.expires }, { codeHash: '', expires: null });
  if (!used.modifiedCount) throw new ApiError(400, 'This code has already been used. Request a new one.');
}

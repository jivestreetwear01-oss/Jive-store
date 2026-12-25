import mongoose from 'mongoose';

// One row per mobile number that asked for a sign-in code. Removed automatically a day after the last send.
const phoneOtpSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true },
  codeHash: { type: String, default: '' }, // empty when Fast2SMS Smart OTP makes and checks the code
  expires: { type: Date, default: null },
  attempts: { type: Number, default: 0 },
  lastSentAt: { type: Date, default: null },
  day: { type: String, default: '' }, // YYYY-MM-DD the counter below belongs to
  sentToday: { type: Number, default: 0 },
  updatedAt: { type: Date, default: Date.now, expires: 24 * 60 * 60 },
});

// Store-wide count of codes sent per day, so a bot can never run up a large SMS bill.
const phoneOtpDaySchema = new mongoose.Schema({
  day: { type: String, required: true, unique: true },
  sent: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now, expires: 3 * 24 * 60 * 60 },
});

export const PhoneOtpDay = mongoose.model('PhoneOtpDay', phoneOtpDaySchema);
export default mongoose.model('PhoneOtp', phoneOtpSchema);

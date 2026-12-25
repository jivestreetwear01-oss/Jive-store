import 'dotenv/config';

const e = process.env;

export const env = {
  port: Number(e.PORT) || 5000,
  nodeEnv: e.NODE_ENV || 'development',
  isProd: e.NODE_ENV === 'production',
  siteUrl: e.SITE_URL, // public storefront URL used in feeds (defaults to the first https CLIENT_URL)
  clientUrls: (e.CLIENT_URL || 'http://localhost:3000').split(',').map((s) => s.trim()).filter(Boolean),
  mongoUri: e.MONGODB_URI,
  jwtSecret: e.JWT_SECRET,
  jwtExpiresIn: e.JWT_EXPIRES_IN || '7d',
  jwtAdminSecret: e.JWT_ADMIN_SECRET,
  jwtAdminExpiresIn: e.JWT_ADMIN_EXPIRES_IN || '12h',
  adminEmail: e.ADMIN_EMAIL,
  adminPassword: e.ADMIN_PASSWORD,
  razorpay: { keyId: e.RAZORPAY_KEY_ID, keySecret: e.RAZORPAY_KEY_SECRET, webhookSecret: e.RAZORPAY_WEBHOOK_SECRET },
  // RazorpayX Payouts (refunds for COD orders to the customer's UPI / bank). Same API keys unless overridden.
  razorpayx: {
    accountNumber: e.RAZORPAYX_ACCOUNT_NUMBER,
    keyId: e.RAZORPAYX_KEY_ID || e.RAZORPAY_KEY_ID,
    keySecret: e.RAZORPAYX_KEY_SECRET || e.RAZORPAY_KEY_SECRET,
    webhookSecret: e.RAZORPAYX_WEBHOOK_SECRET,
  },
  cloudinary: { cloudName: e.CLOUDINARY_CLOUD_NAME, apiKey: e.CLOUDINARY_API_KEY, apiSecret: e.CLOUDINARY_API_SECRET },
  smtp: { host: e.SMTP_HOST, port: Number(e.SMTP_PORT) || 587, user: e.SMTP_USER, pass: e.SMTP_PASS, from: e.MAIL_FROM || 'JIVE <no-reply@jive.in>' },
  // Brevo HTTP email API. Preferred when set: works on hosts that block outbound SMTP (e.g. Render's free plan).
  brevoApiKey: e.BREVO_API_KEY,
  // Shiprocket courier aggregator. Email/password are for an "API user" (Settings → API), not the main login.
  shiprocket: {
    email: e.SHIPROCKET_EMAIL,
    password: e.SHIPROCKET_PASSWORD,
    pickupLocation: e.SHIPROCKET_PICKUP_LOCATION || 'Primary',
    webhookToken: e.SHIPROCKET_WEBHOOK_TOKEN,
  },
  // Google client ID of the JIVE store (project "JIVE Store"). It is public by design: the browser receives it,
  // and Google accepts it only on jivestreetwear.in. GOOGLE_CLIENT_ID overrides it.
  googleClientId: e.GOOGLE_CLIENT_ID || '214463020637-qnp87ckf5a52ne6k6era2cqhf2u05daq.apps.googleusercontent.com',
  // Sign-in codes for mobile numbers (Fast2SMS). See services/phoneOtp.js.
  phoneOtp: {
    apiKey: e.FAST2SMS_API_KEY,
    otpId: e.FAST2SMS_OTP_ID,
    quickSms: e.FAST2SMS_QUICK_SMS === 'true',
    console: e.PHONE_OTP_CONSOLE === 'true',
    dailyLimit: Number(e.PHONE_OTP_DAILY_LIMIT) || 200,
  },
  // Razorpay's charge per instant refund (₹). Store policy: held back from the customer's refund.
  instantRefundFee: e.INSTANT_REFUND_FEE != null && e.INSTANT_REFUND_FEE !== '' ? Number(e.INSTANT_REFUND_FEE) : 3,
};

export function assertEnv() {
  const missing = [];
  if (!env.mongoUri) missing.push('MONGODB_URI');
  if (!env.jwtSecret) missing.push('JWT_SECRET');
  if (!env.jwtAdminSecret) missing.push('JWT_ADMIN_SECRET');
  if (missing.length) {
    console.error(`Missing required environment variables: ${missing.join(', ')}. Copy .env.example to .env and fill them in.`);
    process.exit(1);
  }
  if (env.isProd && (env.jwtSecret.length < 32 || env.jwtAdminSecret.length < 32)) {
    console.error('JWT secrets must be at least 32 characters in production.');
    process.exit(1);
  }
}

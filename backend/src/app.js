import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/error.js';
import { h } from './utils/http.js';
import { handleCourierUpdate } from './services/shiprocket.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import productRoutes from './routes/products.js';
import storefrontRoutes from './routes/storefront.js';
import cartRoutes from './routes/cart.js';
import orderRoutes from './routes/orders.js';
import paymentRoutes, { webhookHandler } from './routes/payments.js';
import adminRoutes from './routes/admin.js';
import feedRoutes from './routes/feeds.js';
import pushRoutes from './routes/push.js';

const app = express();

app.set('trust proxy', 1); // needed behind Render/Railway/Nginx so rate limiting sees real IPs
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin(origin, cb) {
      // Server-to-server calls (Next.js SSR, Razorpay webhooks, curl) send no Origin header.
      if (!origin || env.clientUrls.includes(origin)) return cb(null, true);
      cb(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(compression());
if (env.nodeEnv !== 'test') app.use(morgan(env.isProd ? 'combined' : 'dev'));

// Webhook must see the raw body, so it is registered before express.json().
app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }), webhookHandler);

app.use(express.json({ limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests. Please slow down.' } }));

app.get('/api/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/products', productRoutes);
app.use('/api/storefront', storefrontRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/feeds', feedRoutes); // public product feeds (Meta / WhatsApp catalog)
app.use('/api/push', pushRoutes); // JIVE mobile app push notifications

// Courier tracking updates from Shiprocket (Settings → API → Webhooks). The URL must not contain
// "shiprocket", "kartrocket", "sr" or "kr", and Shiprocket expects a 200 reply.
app.post('/api/courier-updates', h(async (req, res) => {
  // Require the shared token: without it anyone could change order statuses.
  const expected = env.shiprocket.webhookToken;
  if (!expected || req.get('x-api-key') !== expected) return res.status(401).json({ message: 'Invalid token' });
  try {
    const r = await handleCourierUpdate(req.body);
    res.status(200).json({ ok: true, ...r });
  } catch (err) {
    console.error('[courier-updates]', err.message);
    res.status(200).json({ ok: false }); // acknowledge so Shiprocket does not keep retrying a bad event
  }
}));

app.use(notFound);
app.use(errorHandler);

export default app;

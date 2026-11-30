# JIVE — Premium Streetwear Ecommerce

A full ecommerce platform for the JIVE clothing brand: a Next.js storefront, a separate admin panel at `/admin`, and an Express + MongoDB API with Razorpay payments.

```
jive/
├── backend/     Express REST API, MongoDB models, auth, orders, Razorpay, admin API
├── frontend/    Next.js 14 (App Router) storefront + admin panel, Tailwind, Framer Motion
├── README.md    This file
└── PROGRESS.md  Build checklist: what is done, what you still need to supply
```

> **Read this first.** The code was written in an environment that could not install packages, so it has been syntax-checked and statically checked but **has not yet been run end-to-end**. Expect to fix a few small issues on first run. Follow "Run it locally" below, then walk through the test checklist in `PROGRESS.md` before taking real payments.

---

## 1. What you need

| Requirement | Why | Where |
|---|---|---|
| Node.js 18.17+ (20 LTS recommended) | Runs both apps | nodejs.org |
| MongoDB | Database | Local install, or a free cluster at mongodb.com/atlas |
| Razorpay account | UPI, cards, net banking | dashboard.razorpay.com (use **Test mode** keys first) |
| Cloudinary account | Product image and video storage | cloudinary.com (free tier is fine) |
| SMTP email (optional at first) | OTP and order emails | Any provider: Brevo, Resend SMTP, Zoho, Gmail app password |
| Google OAuth client ID (optional) | "Continue with Google" | console.cloud.google.com |

Without SMTP, OTP codes are printed in the backend terminal so you can still register and test.

---

## 2. Run it locally

### Backend (API)

```bash
cd backend
npm install
cp .env.example .env        # then edit .env — see section 3
npm run seed                # creates the admin, categories, 20 sample products, coupons, banners
npm run dev                 # http://localhost:5000/api
```

Check it: open http://localhost:5000/api/health — you should see `{"ok":true,...}`.

### Frontend (storefront + admin)

```bash
cd frontend
npm install
cp .env.example .env.local  # defaults work for local development
npm run dev                 # http://localhost:3000
```

- Store: http://localhost:3000
- Admin: http://localhost:3000/admin — sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `backend/.env`. **Change the password immediately** under Settings → Password.

---

## 3. Environment configuration

### `backend/.env`

| Variable | Required | Notes |
|---|---|---|
| `PORT` | no | Default 5000 |
| `NODE_ENV` | yes in production | `production` on the server |
| `CLIENT_URL` | yes | Your storefront URL(s), comma-separated. Only these origins may call the API from a browser. |
| `MONGODB_URI` | yes | e.g. `mongodb+srv://user:pass@cluster.mongodb.net/jive` |
| `JWT_SECRET`, `JWT_ADMIN_SECRET` | yes | Two **different** random strings, 32+ characters. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for seeding | First super admin, created by `npm run seed` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for online payments | Razorpay Dashboard → Account & Settings → API Keys |
| `RAZORPAY_WEBHOOK_SECRET` | strongly recommended | See section 4 |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | for uploads | Cloudinary Dashboard |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | for real emails | Leave empty in development |
| `GOOGLE_CLIENT_ID` | for Google sign-in | Same value as the frontend variable |

### `frontend/.env.local`

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_API_URL` | Full API URL including `/api`, e.g. `https://api.yourdomain.com/api` |
| `NEXT_PUBLIC_SITE_URL` | Public store URL, used for SEO tags and the sitemap |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Leave empty to hide the Google button |

Secrets never go in the frontend. Anything starting with `NEXT_PUBLIC_` is visible to visitors.

---

## 4. Setting up the services

**Razorpay**
1. Start in **Test mode**. Copy the Key ID and Key Secret into `backend/.env`.
2. Webhook (confirms payments even if the customer closes the browser): Dashboard → Account & Settings → Webhooks → Add. URL: `https://YOUR-API-DOMAIN/api/payments/webhook`. Events: `payment.captured`, `payment.failed`. Choose a secret and put the same value in `RAZORPAY_WEBHOOK_SECRET`.
3. Test with Razorpay's test cards and test UPI ID (`success@razorpay`).
4. Going live requires Razorpay KYC approval; then swap in the Live keys and create the webhook again in Live mode.

How payment is secured: prices are always recalculated on the server from MongoDB (the browser only sends product ids and quantities); the order amount is created server-side; after checkout the server verifies the Razorpay HMAC signature, then fetches the payment from Razorpay and checks the amount before marking the order paid.

**Cloudinary** — copy the three values from the dashboard. Uploads from the admin panel go to `jive/images` and `jive/videos`.

**Google sign-in** — Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID → Web application. Add your store URL (and `http://localhost:3000`) under *Authorised JavaScript origins*. Put the client ID in both env files.

**Email** — add SMTP details. Emails sent: verification OTP, password-reset OTP, order confirmed / shipped / delivered / cancelled.

---

## 5. Running the store day to day (no code needed)

| Task | Where in `/admin` |
|---|---|
| Add / edit / delete products, images, videos, prices, discounts, sizes, colours, stock | Products |
| Create categories and collections | Categories |
| View orders, update status, add tracking, cancel, refund, print invoice | Orders |
| View customers and their order history, suspend an account | Customers |
| Discount codes | Coupons |
| Hero banners, announcement bar, featured collections and products, shop-by-video, brand story, Instagram grid | Website content |
| Contact messages, review moderation, newsletter export | Inbox & reviews |
| Razorpay / COD switches, prepaid discount, COD fee, shipping fee, free-shipping threshold, GST rate, store details, admin password, team | Settings |

Two admin roles exist: **super admin** (everything) and **manager** (catalogue, orders, content — cannot change payment, tax or shipping settings or manage the team).

**Replacing the placeholder artwork.** Seeded products and banners use grey placeholder graphics from `frontend/public/placeholders`. Real photography is something only you can supply: shoot your products, then upload through Products → Edit → Images and Website content → Homepage banners. Recommended sizes: product 1200 × 1600 (3:4), hero 2400 × 1100 desktop and 900 × 1300 mobile, videos 9:16.

---

## 6. Deployment

A setup that works well and starts free/cheap:

**1. Database — MongoDB Atlas.** Create a cluster (Mumbai region), a database user, and allow network access from your API host. Copy the connection string into `MONGODB_URI`.

**2. API — Render, Railway or any Node host / VPS.**
- Root directory: `backend` · Build: `npm install` · Start: `npm start`
- Add every variable from `backend/.env` in the host's environment settings, with `NODE_ENV=production` and `CLIENT_URL=https://yourdomain.com,https://www.yourdomain.com`.
- Run the seed once against production: `MONGODB_URI=... ADMIN_EMAIL=... ADMIN_PASSWORD=... JWT_SECRET=... JWT_ADMIN_SECRET=... npm run seed` (or use the host's shell).
- Give it a domain such as `api.yourdomain.com`.

**3. Storefront — Vercel.**
- Import the repository, set Root Directory to `frontend`. Framework is detected automatically.
- Environment variables: `NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api`, `NEXT_PUBLIC_SITE_URL=https://yourdomain.com`, optionally `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
- Add your domain.

**VPS alternative.** Run both with PM2 behind Nginx: `cd backend && npm ci && pm2 start src/server.js --name jive-api`; `cd frontend && npm ci && npm run build && pm2 start npm --name jive-web -- start`. Proxy `yourdomain.com` → port 3000 and `api.yourdomain.com` → port 5000, and add HTTPS with Certbot.

### Before you accept real orders
- [ ] Walk through the test checklist in `PROGRESS.md`.
- [ ] Change the seeded admin password; use long random JWT secrets.
- [ ] Razorpay Live keys + Live webhook; place one real small order and refund it.
- [ ] SMTP configured and emails arriving (check spam).
- [ ] Settings → Tax: confirm the GST rate and whether your prices include GST with your accountant. Add your GSTIN and registered address under Store details (they print on invoices).
- [ ] Read and edit the four policy pages (`frontend/src/app/(shop)/policies/[slug]/page.tsx`). They are starting templates, not legal advice.
- [ ] Update the size charts in `frontend/src/components/SizeChart.tsx` to your real measurements.
- [ ] Replace all placeholder images; delete sample products you do not sell.
- [ ] Run `npm run typecheck` and `npm run lint` in `frontend`, fix anything reported, then set `ignoreBuildErrors` and `ignoreDuringBuilds` to `false` in `next.config.mjs`.

---

## 7. How it is built

**API routes** (all under `/api`)

| Area | Routes |
|---|---|
| Auth | `POST /auth/register · verify-otp · resend-otp · login · forgot-password · reset-password · google`, `GET /auth/me` |
| Account | `PATCH /users/me`, `POST /users/me/password`, `GET/POST /users/me/addresses`, `PUT/DELETE /users/me/addresses/:id` |
| Catalogue | `GET /products` (filters, sort, pagination, facets), `GET /products/by-ids`, `GET /products/:slug`, `POST /products/:id/reviews` |
| Storefront | `GET /storefront/config · home · videos`, `POST /storefront/newsletter · contact` |
| Cart & wishlist | `GET/PUT /cart`, `POST /cart/refresh`, `GET/PUT /cart/wishlist` |
| Orders | `POST /orders/quote`, `POST /orders`, `GET /orders/mine`, `GET /orders/mine/:id`, `POST /orders/mine/:id/cancel · return · retry-payment`, `GET /orders/track` |
| Payments | `POST /payments/verify · failed · webhook` |
| Admin | `POST /admin/auth/login`, then (admin token required) dashboard, products, categories, collections, coupons, banners, videos, reviews, orders (+ refund, invoice), customers, settings, team, upload |

**Models:** User, Admin, Address, Category, Collection, Product, Review, Cart, Wishlist, Coupon, Order, Payment, Banner, Setting, plus Video, Subscriber and Message.

**Security:** bcrypt (cost 12) password hashing; separate JWT secrets for customers and admins, so a customer token can never open an admin route; role-based access for admins; zod validation on every request body and query; rate limiting on auth, forms and the whole API; hashed, expiring, attempt-limited OTPs; Helmet headers; CORS restricted to your storefront; server-side price calculation and payment verification.

One trade-off to know about: sign-in tokens are kept in the browser's local storage. That is simple and works when the API and site are on different domains, but it relies on the site having no script-injection holes. If you later want stricter session handling, move to httpOnly cookies on a shared parent domain.

**Design system:** black / white / charcoal / grey / bone palette (`tailwind.config.ts`), Anton for display headlines and Inter Tight for text, square buttons, uppercase tracked labels, 3:4 product imagery, restrained motion that respects "reduce motion". The page structure follows the reference store's shopping flow — announcement bar, uppercase navigation with a collections mega-menu, full-width hero, category tiles, value marquee, statement video banner, product rows with "view all", promo banner, full grid, newsletter footer — with JIVE's own branding, copy and artwork throughout.

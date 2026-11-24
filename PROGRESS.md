# JIVE — development progress

Status key: ✅ written and statically checked · 🧪 needs a live test run · 📷 needs content from you

## Phases

| # | Phase | Status |
|---|---|---|
| 1 | Reference analysis + design system | ✅ |
| 2 | Architecture and folder structure | ✅ |
| 3 | Frontend foundation (layout, header, mega-menu, footer, cart drawer, store state) | ✅ |
| 4 | All 34 customer pages | ✅ |
| 5 | Backend + MongoDB models (17 models) | ✅ |
| 6 | Authentication (register, email OTP, login, forgot/reset, Google, JWT, bcrypt, roles) | ✅ |
| 7 | Products, cart, wishlist, coupons, filters, search, recently viewed | ✅ |
| 8 | Checkout, GST, shipping, Razorpay (UPI / cards / net banking), COD, webhook | ✅ |
| 9 | Admin dashboard (all sections) | ✅ |
| 10 | Every page wired to the API (no hardcoded product data) | ✅ |
| 11 | Testing | 🧪 static checks only — see below |
| 12 | Performance, SEO, mobile | ✅ in code (metadata, sitemap, robots, JSON-LD, image optimisation, lazy video) · 🧪 measure with Lighthouse once deployed |

## What "statically checked" means

- All 38 backend files pass `node --check`; every local import resolves to a real export.
- All 70 frontend TypeScript files parse cleanly and type-check against stubbed framework types (no undefined names or broken imports).
- **Not done:** nothing has been executed against a real MongoDB, Razorpay, Cloudinary or browser, because the build environment could not install packages. Treat first run as the real test.

## Customer pages → routes

| Page | Route |
|---|---|
| Homepage | `/` |
| Shop All, New Arrivals, Best Sellers | `/collections/all`, `/collections/new-arrivals`, `/collections/best-sellers` |
| Premium, Essentials, Basics, Anime | `/collections/premium`, `/essentials`, `/basics`, `/anime` |
| Graphic T-Shirts, Oversized Hoodies, Sweatshirts | `/collections/graphic-t-shirts`, `/oversized-hoodies`, `/sweatshirts` |
| Shop By Video | `/shop-by-video` |
| Product Details | `/products/[slug]` |
| Search | `/search` |
| Cart, Checkout, Wishlist | `/cart`, `/checkout`, `/wishlist` |
| Login, Registration, Forgot Password | `/login`, `/register`, `/forgot-password` |
| My Account, My Orders, Order detail | `/account`, `/account/orders`, `/account/orders/[id]` |
| Order Tracking | `/track-order` |
| About, Contact, Size Guide, FAQ | `/about`, `/contact`, `/size-guide`, `/faq` |
| Shipping, Returns, Privacy, Terms | `/policies/shipping`, `/returns`, `/privacy`, `/terms` |
| Order Success, Order Failure | `/order/success`, `/order/failure` |
| 404 | any unknown URL |

## First-run test checklist 🧪

Do these in order with Razorpay **Test mode** keys.

**Setup**
- [ ] `npm install` succeeds in `backend` and `frontend`
- [ ] `npm run seed` prints "Seed complete"
- [ ] `/api/health` responds; the homepage loads with products

**Browse**
- [ ] Mega-menu, mobile menu and search overlay open and navigate
- [ ] Collection page: size, colour, price and in-stock filters; every sort option; pagination
- [ ] Product page: gallery, colour switch, size select, sold-out sizes disabled, size chart, accordions
- [ ] Recently viewed appears after viewing two products

**Account**
- [ ] Register → OTP (from email or backend console) → signed in
- [ ] Sign out, sign in again; wrong password is rejected
- [ ] Forgot password → OTP → new password works
- [ ] Google sign-in (if configured)
- [ ] Add, edit, delete an address; change profile and password

**Buy**
- [ ] Add to cart, change quantity, remove; cart survives a page refresh
- [ ] Coupon `JIVE10` applies; an invalid code shows an error
- [ ] COD order → success page → appears in My Orders and in admin
- [ ] Online order with a Razorpay test card / UPI → success page → status "paid"
- [ ] Close the Razorpay window → failure page → "Try payment again" works
- [ ] Stock for the bought size went down
- [ ] Track order by order number + email
- [ ] Cancel an unshipped order; stock comes back
- [ ] Leave a review; it shows on the product

**Admin**
- [ ] Sign in at `/admin`; a customer account cannot
- [ ] Dashboard numbers and chart match the test orders
- [ ] Create a product with uploaded images (needs Cloudinary) and stock; it appears in the store
- [ ] Edit price / discount; delete a product
- [ ] Create a category and a collection; they appear in the menu
- [ ] Move an order through confirmed → shipped (with tracking) → delivered; emails arrive
- [ ] Refund a paid test order; open the invoice
- [ ] Change the announcement bar and a hero banner; the homepage updates
- [ ] Change shipping fee / GST / prepaid discount; checkout totals follow
- [ ] Webhook: Razorpay dashboard shows 200 responses for `payment.captured`

## Needs content from you 📷

- [ ] Product and campaign photography (placeholders are in use everywhere)
- [ ] Shop-by-video clips (reels currently show a poster only)
- [ ] JIVE logo file, if you want a drawn logo instead of the Anton wordmark
- [ ] Real size-chart measurements
- [ ] Store address, GSTIN, support email/phone, Instagram URL (Admin → Settings)
- [ ] Reviewed policy text

## Sensible next steps (not built yet)

- Courier API integration (Shiprocket / Delhivery) for automatic AWB and live tracking
- PIN-code serviceability check at checkout
- Abandoned-cart emails and WhatsApp order updates
- Automated tests (API integration tests for pricing, stock and payment verification first)

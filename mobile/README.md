# JIVE Streetwear: iPhone app

This folder is the App Store app. It shows jivestreetwear.in inside a real iPhone app with:

- a bottom tab bar: Home, Shop, Wishlist, Cart (with item count) and Account
- push notifications (new drops, offers), sent from the store's server
- pull down to refresh, swipe back, share sheet, an offline screen, and the JIVE icon and launch screen

It is built in the cloud with **Expo (EAS)**, so no Mac is needed.

## What it costs

| Item | Cost |
| --- | --- |
| Apple Developer Program (needed for the App Store) | $99 a year (about ₹8,700) |
| Expo account and cloud builds | Free plan (about 15 iPhone builds a month) |
| Push notifications (Expo push service) | Free |

## Steps you do yourself (one time)

Claude can't do these: they need your passwords, payment and identity.

1. **Join the Apple Developer Program**: go to developer.apple.com/programs, sign in with your Apple ID and pay $99. As an individual, approval takes about 1 to 2 days. As a company (needs a D-U-N-S number) it takes longer.
2. **Create a free Expo account** at expo.dev/signup.
3. **Create the app in App Store Connect** (appstoreconnect.apple.com → Apps → +):
   - Name: JIVE (if that name is taken in the App Store, try "JIVE Streetwear")
   - Bundle ID: `in.jivestreetwear.app` (if it isn't in the list yet, step 5 registers it; come back afterwards)
   - SKU: `jive-ios-1`
4. Open PowerShell in this folder (`jive\mobile`) and sign in to Expo:
   ```powershell
   npx eas-cli@latest login
   ```
5. Link the project and build for the App Store. The first build asks you to sign in to Apple and lets Expo create the certificates and the push key. Say **yes** to each question:
   ```powershell
   npx eas-cli@latest init
   npx eas-cli@latest build --platform ios --profile production
   ```
   The build runs in Expo's cloud and takes about 15 to 25 minutes.
6. Send it to Apple:
   ```powershell
   npx eas-cli@latest submit --platform ios --latest
   ```
7. In App Store Connect, fill in the listing:
   - Screenshots: 6.9" iPhone, at least 3
   - Description, keywords, and support URL `https://jivestreetwear.in/contact`
   - Privacy policy URL: `https://jivestreetwear.in/policies/privacy`
   - App Privacy: the app collects contact info, address and purchases (for orders) and a device ID (for push). None of it is used for tracking.
   - Review notes: give Apple a test customer login, and mention the native tab bar and push notifications.
   Then press **Submit for Review**. Review usually takes 1 to 3 days.

## Test on your own iPhone before submitting

After step 5, open the build page on expo.dev and choose **TestFlight**, or run `submit` (step 6). Then install Apple's **TestFlight** app on your iPhone and you'll get the build there.

## Admin sign in (store owner)

In the app, **press and hold the Account tab** to open the admin sign-in (the same `/admin` panel as the website). Customers don't see any admin button. The app stores no admin passwords or data: the site's own admin login and server checks apply. You stay signed in after closing the app, the same as on the website. While you're in admin, the **← STORE** button at the bottom right takes you back to the shop.

## Sending a push notification

The store's server has `POST /api/push/send` (admin login required) with a body like:

```json
{ "title": "New drop", "body": "Anime hoodies are live", "url": "/collections/new-arrivals" }
```

Tapping the notification opens that page in the app.

## Updating the app

- Website changes appear in the app right away. No new build is needed.
- For changes to the app itself (tabs, icon), raise `version` in `app.json`, then run steps 5 and 6 again.

## Why it isn't just the website

Apple rejects apps that only wrap a website (guideline 4.2). This app adds a native tab bar with a cart badge, push notifications, haptics, the native share sheet, an offline screen, and it opens outside links in Safari. If Apple still asks for more, the easiest next step is a native product list using the store API (`https://api.jivestreetwear.in/api/products`).

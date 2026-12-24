import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { serverGet } from '@/lib/api';
import PageHero from '@/components/PageHero';
import type { SiteConfig } from '@/lib/types';
import { inr } from '@/lib/utils';

/**
 * These are sensible starting templates, not legal advice. Have them reviewed
 * before launch and edit the text here to match how your business actually operates.
 */
type Ctx = { name: string; email: string; address: string; freeAbove: number; flatRate: number; days: string; codFee: number };
type Section = [string, (string | string[])[]];

const POLICIES: Record<string, { title: string; eyebrow: string; intro: string; sections: (c: Ctx) => Section[] }> = {
  shipping: {
    title: 'Shipping policy',
    eyebrow: 'Delivery',
    intro: 'Where we ship, how long it takes and what it costs.',
    sections: (c) => [
      ['Where we ship', ['We currently deliver across India through our courier partners. We do not ship internationally yet.']],
      ['Processing time', ['Orders are packed and handed to the courier within 24–48 hours of confirmation (excluding Sundays and public holidays). During launches and sale periods this can take a little longer.']],
      ['Delivery time', [`Most orders are delivered in ${c.days} after dispatch. Remote PIN codes may take longer.`, 'You will receive an email with your tracking number as soon as the order ships. You can also follow it on the Track Order page.']],
      ['Shipping charges', [[c.freeAbove ? `Free shipping on orders above ${inr(c.freeAbove)}.` : 'A flat shipping fee applies to every order.', `A flat fee of ${inr(c.flatRate)} applies to ${c.freeAbove ? 'orders below that amount' : 'all orders'}.`, `Cash on Delivery orders carry an additional handling fee of ${inr(c.codFee)}.`]]],
      ['Failed deliveries', ['The courier will attempt delivery up to three times. If the package is returned to us because nobody was available or the address was incorrect, we will contact you to arrange re-shipping; a re-shipping fee may apply.']],
      ['Damaged or missing items', [`If your parcel arrives damaged or an item is missing, email ${c.email} within 48 hours of delivery with your order number and photos, and we will make it right.`]],
    ],
  },
  returns: {
    title: 'Return & exchange policy',
    eyebrow: 'Returns',
    intro: 'Not the right fit? Here is how returns and exchanges work.',
    sections: (c) => [
      ['7-day window', ['You can request a return or a size exchange within 7 days of delivery.']],
      ['Conditions', [['The item must be unworn, unwashed and undamaged.', 'Original tags and packaging must be intact.', 'Items bought on final sale or marked non-returnable cannot be returned.', 'For hygiene reasons we cannot accept items with perfume, deodorant or sweat marks.']]],
      ['How to request', ['Sign in, open the order under My Orders and choose “Request return / exchange”. Tell us the reason and, for exchanges, the size you need. We will arrange a reverse pickup from your address where our courier offers it; otherwise we will ask you to ship the item back.']],
      ['Exchanges', ['Size exchanges are subject to stock. If the size you want is unavailable we will offer a refund or store credit instead.']],
      ['Refunds', ['Once the returned item passes our quality check, refunds are issued within 5–7 working days.', ['Prepaid orders: refunded to the original payment method.', 'Cash on Delivery orders: refunded to your bank account or UPI ID.', 'Original shipping and COD fees are non-refundable unless the item was defective or incorrect.']]],
      ['Cancellations', ['You can cancel an order from My Orders any time before it ships. Prepaid cancellations are refunded in full to the original payment method.']],
      ['Wrong or defective item', [`If you received the wrong or a defective product, email ${c.email} within 48 hours of delivery with photos. We will replace it or refund you in full, including shipping.`]],
    ],
  },
  privacy: {
    title: 'Privacy policy',
    eyebrow: 'Your data',
    intro: 'What we collect, why we collect it and the choices you have.',
    sections: (c) => [
      ['Who we are', [`This website is operated by ${c.name}${c.address ? `, ${c.address.replace(/\n/g, ', ')}` : ''}. For any privacy question, contact ${c.email}.`]],
      ['Information we collect', [['Account details: name, email address, mobile number and a securely hashed password.', 'Order details: delivery addresses, items purchased and order history.', 'Payment details: payments are processed by Razorpay. We never see or store your card number, CVV or UPI PIN — we only receive a payment reference and status.', 'Device data: basic technical information such as browser type, used to keep the site secure and working.']]],
      ['How we use it', [['To process and deliver your orders and send order updates.', 'To provide customer support and handle returns.', 'To send marketing emails if you subscribed — you can unsubscribe at any time.', 'To prevent fraud and meet our legal and tax obligations.']]],
      ['Who we share it with', ['We share only what is necessary with service providers who help us run the store: our payment gateway (Razorpay), courier partners, email delivery and media hosting providers. We do not sell your personal data.']],
      ['Cookies and local storage', ['We use your browser’s local storage to keep you signed in and to remember your cart, wishlist and recently viewed products. We do not use it for advertising.']],
      ['Data retention', ['We keep order records for as long as required by Indian tax and accounting law. You can ask us to delete your account and associated personal data at any time, subject to those legal requirements.']],
      ['Your rights', [`You can access, correct or request deletion of your personal data, and withdraw consent for marketing, by writing to ${c.email}. We respond within 30 days.`]],
      ['Changes', ['We may update this policy from time to time. The latest version is always available on this page.']],
    ],
  },
  terms: {
    title: 'Terms & conditions',
    eyebrow: 'Legal',
    intro: 'The terms that apply when you use this website or place an order.',
    sections: (c) => [
      ['Agreement', [`By using this website or placing an order with ${c.name}, you agree to these terms. If you do not agree, please do not use the site.`]],
      ['Accounts', ['You are responsible for keeping your login details confidential and for all activity under your account. Please provide accurate information and keep it up to date.']],
      ['Products and pricing', ['We try to display colours and details as accurately as possible, but slight variations between screens and the actual product can occur. All prices are in Indian Rupees and include GST unless stated otherwise. Prices and availability can change without notice.']],
      ['Orders', ['An order is confirmed only after successful payment (or confirmation, for Cash on Delivery). We may cancel an order if an item is out of stock, the price was listed incorrectly, or we suspect fraud; in that case any amount paid is refunded in full.']],
      ['Payments', ['Online payments are processed securely by Razorpay. Cash on Delivery is available on eligible orders and PIN codes and may carry a handling fee.']],
      ['Shipping, returns and refunds', ['These are governed by our Shipping Policy and Return & Exchange Policy, which form part of these terms.']],
      ['Coupons and offers', ['Coupon codes are subject to their stated conditions, cannot be exchanged for cash and may be withdrawn at any time. One coupon can be used per order.']],
      ['Intellectual property', [`All designs, artwork, photographs, logos and text on this site belong to ${c.name} and may not be copied or used without written permission.`]],
      ['Limitation of liability', ['To the extent permitted by law, our liability for any claim relating to an order is limited to the amount you paid for that order.']],
      ['Governing law', ['These terms are governed by the laws of India. Any dispute is subject to the exclusive jurisdiction of the courts where our registered office is located.']],
      ['Contact', [`Questions about these terms? Write to ${c.email}.`]],
    ],
  },
};

type Props = { params: { slug: string } };

export function generateMetadata({ params }: Props): Metadata {
  const p = POLICIES[params.slug];
  return p ? { title: p.title, description: p.intro } : { title: 'Policy' };
}

export default async function PolicyPage({ params }: Props) {
  const policy = POLICIES[params.slug];
  if (!policy) notFound();
  const config = await serverGet<SiteConfig>('/storefront/config');
  const s = config?.settings;
  const ctx: Ctx = {
    name: s?.store.name || 'JIVE',
    email: s?.store.email || 'support@jive.in',
    address: s?.store.address || '',
    freeAbove: s?.shipping.freeAbove ?? 1499,
    flatRate: s?.shipping.flatRate ?? 79,
    days: s?.shipping.estimatedDays || '4–7 business days',
    codFee: s?.payment.codFee ?? 49,
  };

  return (
    <>
      <PageHero eyebrow={policy.eyebrow} title={policy.title} intro={policy.intro} />
      <section className="container grid grid-cols-1 gap-12 py-12 md:py-20 lg:grid-cols-12">
        <nav className="lg:col-span-3" aria-label="Policies">
          <ul className="sticky top-24 space-y-1">
            {Object.entries(POLICIES).map(([slug, p]) => (
              <li key={slug}><Link href={`/policies/${slug}`} aria-current={slug === params.slug ? 'page' : undefined} className={`block border-l-2 px-4 py-2.5 text-[12px] font-semibold uppercase tracking-label ${slug === params.slug ? 'border-ink text-ink' : 'border-transparent text-ash hover:text-ink'}`}>{p.title}</Link></li>
            ))}
          </ul>
        </nav>
        <article className="prose-jive max-w-3xl lg:col-span-9">
          {policy.sections(ctx).map(([heading, blocks]) => (
            <section key={heading}>
              <h2>{heading}</h2>
              {blocks.map((b, i) => (Array.isArray(b) ? <ul key={i}>{b.map((li) => (<li key={li}>{li}</li>))}</ul> : <p key={i}>{b}</p>))}
            </section>
          ))}
          <p className="mt-12 border-t border-fog pt-6 !text-[13px] !text-ash">Questions about this policy? <Link href="/contact">Contact us</Link>.</p>
        </article>
      </section>
    </>
  );
}

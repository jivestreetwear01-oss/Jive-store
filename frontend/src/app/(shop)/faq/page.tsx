import type { Metadata } from 'next';
import Link from 'next/link';
import PageHero from '@/components/PageHero';
import { ChevronIcon } from '@/components/Icons';

export const metadata: Metadata = { title: 'FAQ', description: 'Answers about JIVE orders, shipping, sizing, returns and payments.' };

const FAQ: [string, [string, string][]][] = [
  ['Orders & shipping', [
    ['How long does delivery take?', 'Orders are packed within 24–48 hours and usually arrive in 4–7 business days, depending on your PIN code. You will get a tracking link by email as soon as your order ships.'],
    ['Do you offer free shipping?', 'Yes — orders above the free-shipping threshold shown in your cart ship free. Below that, a small flat shipping fee is added at checkout.'],
    ['How do I track my order?', 'Use the Track Order page with your order number and email, or open My Orders in your account.'],
    ['Can I change or cancel my order?', 'You can cancel from My Orders any time before the order ships. To change the size or address, contact us as soon as possible and we will do our best.'],
  ]],
  ['Sizing & product', [
    ['How do JIVE pieces fit?', 'Everything is cut oversized with dropped shoulders. Take your usual size for the intended oversized fit, or size down for a more relaxed fit. See the Size Guide for garment measurements.'],
    ['What fabric do you use?', 'Our tees are 240 GSM combed cotton and our hoodies are 380 GSM brushed fleece. Exact fabric details are listed on every product page.'],
    ['Will it shrink or fade?', 'All fabrics are pre-shrunk and bio-washed. Wash cold, inside out, and dry in shade to keep colour and print looking new.'],
  ]],
  ['Returns & exchanges', [
    ['What is your return policy?', 'You can request a return or size exchange within 7 days of delivery, as long as the item is unworn, unwashed and has its original tags.'],
    ['How do I start a return?', 'Go to My Orders, open the order and choose “Request return / exchange”. Our team will arrange a pickup.'],
    ['When will I get my refund?', 'Refunds for prepaid orders go back to the original payment method within 5–7 working days of us receiving the item. COD orders are refunded to your bank account or UPI.'],
  ]],
  ['Payments', [
    ['Which payment methods do you accept?', 'UPI, credit cards, debit cards and net banking through Razorpay, plus Cash on Delivery on eligible orders.'],
    ['Is Cash on Delivery available?', 'Yes, on most PIN codes and up to a maximum order value. A small COD handling fee applies. Prepaid orders get an extra discount at checkout.'],
    ['My payment failed but money was deducted. What now?', 'Do not worry. If the payment reaches us, your order is confirmed automatically. Otherwise your bank reverses the amount within 5–7 working days.'],
  ]],
];

export default function FaqPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.flatMap(([, qs]) => qs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }))),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <PageHero photo="zoro-ashura-hoodie" eyebrow="Help centre" title="FAQ" intro="Quick answers to the questions we hear most." />
      <section className="container max-w-4xl py-12 md:py-20">
        {FAQ.map(([group, qs]) => (
          <div key={group} className="mb-14">
            <h2 className="mb-4 font-display text-3xl uppercase">{group}</h2>
            <div className="border-t border-fog">
              {qs.map(([q, a]) => (
                <details key={q} className="group border-b border-fog">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                    {q} <ChevronIcon className="h-4 w-4 shrink-0 transition-transform duration-300 group-open:rotate-180" />
                  </summary>
                  <p className="max-w-2xl pb-6 text-[15px] leading-7 text-graphite">{a}</p>
                </details>
              ))}
            </div>
          </div>
        ))}
        <div className="bg-bone p-8 text-center md:p-12">
          <h2 className="display text-4xl">Still need help?</h2>
          <p className="mt-3 text-[15px] text-graphite">Our team replies within 24 hours.</p>
          <Link href="/contact" className="btn mt-6">Contact us</Link>
        </div>
      </section>
    </>
  );
}

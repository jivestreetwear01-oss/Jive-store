import type { Metadata } from 'next';
import Link from 'next/link';
import { productPhoto } from '@/lib/photos';
import Reveal from '@/components/Reveal';

export const metadata: Metadata = { title: 'About Us', description: 'JIVE brings anime, pop-culture and street graphic streetwear from Kyoshi Studios and Toggmuse together in one store, with COD and easy returns.' };

const PILLARS = [
  ['01', 'Bold designs', 'Anime, pop culture, gym and street graphics — 200+ designs across tees, hoodies, jerseys, crop tops and vests.'],
  ['02', 'Heavyweight fabric', 'Thick 240 GSM cotton tees and fleece hoodies that keep their shape wash after wash.'],
  ['03', 'Oversized fit', 'Dropped shoulders and a boxy body. Order your usual size — the size guide has exact measurements.'],
  ['04', 'Easy to buy', 'Cash on delivery, prepaid discounts and 7-day returns, shipped across India.'],
];

export default function AboutPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-ink text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={productPhoto('domain-expansion-hoodie-black', 'w_1800,h_900,c_fill,g_auto')} alt="" aria-hidden fetchPriority="high" className="absolute inset-0 h-full w-full object-cover object-[50%_25%] opacity-75" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent" />
        <div className="container relative py-24 md:py-36">
          <p className="mb-5 text-[11px] font-semibold uppercase tracking-label text-white/60">About JIVE</p>
          <h1 className="display max-w-4xl text-[13vw] md:text-[110px]">Your fandom. Your fit.</h1>
        </div>
      </section>

      <section className="container grid gap-12 py-16 md:py-24 lg:grid-cols-2 lg:gap-20">
        <div className="relative aspect-[4/5] overflow-hidden bg-mist">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={productPhoto('roy-mustang-hoodie', 'w_900,h_1125,c_fill,g_auto')} alt="Model in a navy anime hoodie" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        </div>
        <Reveal className="flex flex-col justify-center">
          <p className="eyebrow mb-4">Our story</p>
          <h2 className="section-title">Streetwear for the culture you love</h2>
          <p className="mt-7 text-[16px] leading-8 text-graphite">JIVE brings together streetwear from Kyoshi Studios and Toggmuse in one place — oversized tees, hoodies, jerseys, crop tops and vests with bold anime, pop-culture and street graphics.</p>
          <p className="mt-5 text-[16px] leading-8 text-graphite">Pick your series, your artist or your vibe, and we deliver it across India with cash on delivery and easy 7-day returns. Bulk orders of plain blanks are available in our Wholesale section.</p>
          <Link href="/collections/all" className="btn mt-9 self-start">Shop the collection</Link>
        </Reveal>
      </section>

      <section className="border-y border-fog bg-bone">
        <div className="container py-16 md:py-24">
          <p className="eyebrow mb-3">What we stand for</p>
          <h2 className="section-title mb-12">Why shop with JIVE</h2>
          <div className="grid gap-px bg-fog md:grid-cols-2 lg:grid-cols-4">
            {PILLARS.map(([n, title, body]) => (
              <Reveal key={n} className="bg-bone p-7 md:p-9">
                <p className="font-display text-5xl text-fog">{n}</p>
                <h3 className="mt-6 text-[13px] font-semibold uppercase tracking-label">{title}</h3>
                <p className="mt-3 text-[14px] leading-7 text-graphite">{body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="container py-16 text-center md:py-24">
        <h2 className="display text-5xl md:text-7xl">Questions? Talk to us.</h2>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/contact" className="btn">Contact us</Link>
          <Link href="/faq" className="btn-outline">Read the FAQ</Link>
        </div>
      </section>
    </>
  );
}

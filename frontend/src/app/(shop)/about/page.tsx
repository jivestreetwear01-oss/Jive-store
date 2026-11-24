import type { Metadata } from 'next';
import Link from 'next/link';
import { serverGet } from '@/lib/api';
import Img from '@/components/Img';
import Reveal from '@/components/Reveal';
import type { SiteConfig } from '@/lib/types';

export const metadata: Metadata = { title: 'About Us', description: 'JIVE is premium Indian streetwear — heavyweight fabrics, oversized fits and small-batch production.' };

const PILLARS = [
  ['01', 'Fabric first', 'Every tee starts at 240 GSM combed cotton. Every hoodie at 380 GSM brushed fleece. We pick the fabric before we draw the design.'],
  ['02', 'Cut oversized', 'Dropped shoulders, boxy bodies, longer sleeves. Our patterns are drafted oversized from scratch — not a regular fit sized up.'],
  ['03', 'Small batches', 'We produce in limited runs so nothing sits in a warehouse. When a drop sells out, we decide whether it has earned a restock.'],
  ['04', 'Made in India', 'Knitted, dyed, cut and sewn by partner units we visit and know by name. Shorter supply chain, better quality control.'],
];

export default async function AboutPage() {
  const config = await serverGet<SiteConfig>('/storefront/config');
  const story = config?.settings.brandStory;
  return (
    <>
      <section className="bg-ink text-white">
        <div className="container py-20 md:py-32">
          <p className="mb-5 text-[11px] font-semibold uppercase tracking-label text-white/50">About JIVE</p>
          <h1 className="display max-w-5xl text-[14vw] md:text-[120px]">{story?.title || 'Made to move with the street'}</h1>
        </div>
      </section>

      <section className="container grid gap-12 py-16 md:py-24 lg:grid-cols-2 lg:gap-20">
        <div className="relative aspect-[4/5] overflow-hidden bg-mist"><Img src={story?.image} alt="JIVE studio" sizes="(min-width:1024px) 50vw, 100vw" /></div>
        <Reveal className="flex flex-col justify-center">
          <p className="eyebrow mb-4">Our story</p>
          <h2 className="section-title">Streetwear should feel as good as it looks</h2>
          <p className="mt-7 text-[16px] leading-8 text-graphite">{story?.body || 'JIVE started with one idea: streetwear should feel as good as it looks.'}</p>
          <p className="mt-5 text-[16px] leading-8 text-graphite">We are a small team obsessed with the details most people never notice — the weight of a collar rib, the drop of a shoulder seam, the way a print cracks (or does not) after fifty washes. That obsession is in every piece we release.</p>
          <Link href="/collections/all" className="btn mt-9 self-start">Shop the collection</Link>
        </Reveal>
      </section>

      <section className="border-y border-fog bg-bone">
        <div className="container py-16 md:py-24">
          <p className="eyebrow mb-3">What we stand for</p>
          <h2 className="section-title mb-12">Four rules we do not break</h2>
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

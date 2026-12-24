import type { Metadata } from 'next';
import Link from 'next/link';
import PageHero from '@/components/PageHero';
import SizeChart from '@/components/SizeChart';

export const metadata: Metadata = { title: 'Size Guide', description: 'JIVE size charts for oversized t-shirts, hoodies and sweatshirts, with tips on finding your fit.' };

const STEPS = [
  ['Chest', 'Lay your best-fitting tee flat and measure straight across, armpit to armpit. Double it for the full chest.'],
  ['Length', 'Measure from the highest point of the shoulder (next to the collar) straight down to the hem.'],
  ['Shoulder', 'Measure seam to seam across the back, just below the collar.'],
  ['Sleeve', 'Measure from the shoulder seam to the end of the sleeve cuff.'],
];

export default function SizeGuidePage() {
  return (
    <>
      <PageHero photo="south-india-coastal-oversize-t-shirt" eyebrow="Find your fit" title="Size guide" intro="Everything we make is cut oversized. Take your usual size for the intended look — you do not need to size up." />
      <section className="container grid grid-cols-1 gap-14 py-12 md:py-20 lg:grid-cols-12">
        <div className="space-y-14 lg:col-span-8">
          <SizeChart name="Oversized T-Shirts" />
          <SizeChart name="Hoodies & Sweatshirts" />
          <p className="text-[13px] leading-6 text-ash">All measurements are of the garment laid flat, in inches, with a tolerance of ±0.5 in. To convert to centimetres, multiply by 2.54.</p>
        </div>
        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-9">
            <div>
              <h2 className="mb-5 text-[13px] font-semibold uppercase tracking-label">How to measure</h2>
              <ol className="space-y-5">
                {STEPS.map(([t, d], i) => (
                  <li key={t} className="flex gap-4">
                    <span className="font-display text-3xl leading-none text-fog">{i + 1}</span>
                    <span><strong className="block text-[14px]">{t}</strong><span className="text-[14px] leading-6 text-graphite">{d}</span></span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="bg-bone p-6">
              <h2 className="text-[13px] font-semibold uppercase tracking-label">Between sizes?</h2>
              <p className="mt-3 text-[14px] leading-6 text-graphite">Size down for a relaxed fit, stay true for oversized. Still unsure? Tell us your height and weight and we will recommend a size.</p>
              <Link href="/contact" className="link-underline mt-4">Ask our team</Link>
            </div>
          </div>
        </aside>
      </section>
    </>
  );
}

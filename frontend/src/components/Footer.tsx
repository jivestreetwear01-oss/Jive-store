import Link from 'next/link';
import Newsletter from './Newsletter';
import type { SiteConfig } from '@/lib/types';

const HELP = [
  ['Track order', '/track-order'],
  ['Size guide', '/size-guide'],
  ['FAQ', '/faq'],
  ['Contact us', '/contact'],
  ['About JIVE', '/about'],
];
const POLICIES = [
  ['Shipping policy', '/policies/shipping'],
  ['Returns & exchanges', '/policies/returns'],
  ['Privacy policy', '/policies/privacy'],
  ['Terms & conditions', '/policies/terms'],
];

export default function Footer({ config }: { config: SiteConfig | null }) {
  const store = config?.settings.store;
  const collections = config?.collections || [];
  const col = 'space-y-3 text-[14px] text-white/70';
  const link = 'transition-colors hover:text-white';
  return (
    <footer className="bg-ink text-white">
      <div className="container grid gap-12 py-16 md:grid-cols-12 md:py-20">
        <div className="md:col-span-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/studio/logo-white.png" alt="jive streetwear" width={640} height={363} className="h-16 w-auto md:h-20" />
          <p className="mt-5 max-w-xs text-[14px] leading-6 text-white/60">Premium oversized streetwear. Heavyweight fabrics, considered fits, made in India in small batches.</p>
          {store?.instagram && (
            <a href={store.instagram} target="_blank" rel="noopener noreferrer" className="link-underline mt-6 text-white">Instagram</a>
          )}
        </div>
        <nav className="md:col-span-2" aria-label="Shop">
          <p className="eyebrow mb-5 !text-white/40">Shop</p>
          <ul className={col}>
            <li><Link href="/collections/new-arrivals" className={link}>New arrivals</Link></li>
            <li><Link href="/collections/best-sellers" className={link}>Best sellers</Link></li>
            {collections.slice(0, 5).map((c) => (<li key={c._id}><Link href={`/collections/${c.slug}`} className={link}>{c.name}</Link></li>))}
            <li><Link href="/collections/all" className={link}>Shop all</Link></li>
          </ul>
        </nav>
        <nav className="md:col-span-2" aria-label="Help">
          <p className="eyebrow mb-5 !text-white/40">Help</p>
          <ul className={col}>{HELP.map(([l, h]) => (<li key={h}><Link href={h} className={link}>{l}</Link></li>))}</ul>
        </nav>
        <div className="md:col-span-4">
          <p className="eyebrow mb-5 !text-white/40">Get on the list</p>
          <p className="mb-5 text-[14px] leading-6 text-white/60">Early access to drops, restocks and members-only offers. No spam.</p>
          <Newsletter dark />
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container flex flex-col gap-4 py-6 text-[12px] text-white/50 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} {store?.name || 'JIVE'}. All rights reserved.</p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">{POLICIES.map(([l, h]) => (<li key={h}><Link href={h} className={link}>{l}</Link></li>))}<li><Link href="/admin/login" rel="nofollow" prefetch={false} className={link}>Admin sign in</Link></li></ul>
          <p className="uppercase tracking-wider">UPI · Cards · Net Banking · COD</p>
        </div>
      </div>
    </footer>
  );
}

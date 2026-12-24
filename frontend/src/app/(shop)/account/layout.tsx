'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useStore } from '@/components/StoreProvider';
import { PageLoader, useRequireAuth } from '@/components/OrderBits';

const NAV = [
  ['Profile & addresses', '/account'],
  ['My orders', '/account/orders'],
  ['Wishlist', '/wishlist'],
  ['Track an order', '/track-order'],
];

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  const { user, ready } = useRequireAuth();
  const { logout } = useStore();
  const pathname = usePathname();

  if (!ready || !user) return <PageLoader />;

  return (
    <section className="container py-10 md:py-16">
      <p className="eyebrow mb-3">My account</p>
      <h1 className="display text-5xl md:text-7xl">Hi, {user.name.split(' ')[0]}</h1>
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <nav className="lg:col-span-3" aria-label="Account">
          <ul className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:block lg:space-y-1 lg:px-0">
            {NAV.map(([label, href]) => {
              const active = href === '/account' ? pathname === href : pathname.startsWith(href);
              return (
                <li key={href} className="shrink-0">
                  <Link href={href} aria-current={active ? 'page' : undefined} className={`block whitespace-nowrap border px-4 py-3 text-[12px] font-semibold uppercase tracking-label transition-colors lg:border-0 lg:border-l-2 ${active ? 'border-ink bg-ink text-white lg:bg-transparent lg:text-ink' : 'border-fog text-ash hover:text-ink lg:border-transparent'}`}>{label}</Link>
                </li>
              );
            })}
            <li className="shrink-0">
              <button onClick={() => { logout(); window.location.href = '/'; }} className="block whitespace-nowrap border border-fog px-4 py-3 text-[12px] font-semibold uppercase tracking-label text-ash hover:text-ink lg:border-0 lg:border-l-2 lg:border-transparent">Sign out</button>
            </li>
          </ul>
        </nav>
        <div className="min-w-0 lg:col-span-9">{children}</div>
      </div>
    </section>
  );
}

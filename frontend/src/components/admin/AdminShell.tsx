'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import { ADMIN_TOKEN_KEY } from '@/lib/api';
import { aapi, Loading } from './ui';
import { RETURNS_CHANGED } from './ReturnActions';
import { CloseIcon, MenuIcon } from '../Icons';

export interface AdminUser { id: string; name: string; email: string; role: 'superadmin' | 'manager' }

const AdminCtx = createContext<{ admin: AdminUser | null; setAdmin: (a: AdminUser) => void; signOut: () => void }>({ admin: null, setAdmin: () => {}, signOut: () => {} });
export const useAdmin = () => useContext(AdminCtx);

const NAV = [
  ['Dashboard', '/admin'],
  ['Orders', '/admin/orders'],
  ['Returns', '/admin/returns'],
  ['Products', '/admin/products'],
  ['Categories', '/admin/categories'],
  ['Customers', '/admin/customers'],
  ['Coupons', '/admin/coupons'],
  ['Website content', '/admin/content'],
  ['Inbox & reviews', '/admin/inbox'],
  ['Settings', '/admin/settings'],
];

/**
 * Client-side gate for the admin area. This only controls what is *shown* —
 * the real protection is on the API, where every /api/admin route verifies the admin JWT.
 */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [checked, setChecked] = useState(false);
  const [open, setOpen] = useState(false);
  const [returnsOpen, setReturnsOpen] = useState(0);
  const isLogin = pathname === '/admin/login';

  const signOut = () => {
    window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdmin(null);
    router.replace('/admin/login');
  };

  useEffect(() => {
    if (isLogin) return setChecked(true);
    if (admin) return;
    if (!window.localStorage.getItem(ADMIN_TOKEN_KEY)) {
      router.replace('/admin/login');
      return;
    }
    aapi('/auth/me')
      .then((r) => {
        setAdmin(r.admin);
        setChecked(true);
      })
      .catch(() => {
        window.localStorage.removeItem(ADMIN_TOKEN_KEY);
        router.replace('/admin/login');
      });
  }, [isLogin, admin, router]);

  useEffect(() => {
    const onUnauth = () => {
      window.localStorage.removeItem(ADMIN_TOKEN_KEY);
      setAdmin(null);
      router.replace('/admin/login');
    };
    window.addEventListener('jive:admin-unauth', onUnauth);
    return () => window.removeEventListener('jive:admin-unauth', onUnauth);
  }, [router]);

  useEffect(() => setOpen(false), [pathname]);

  // Red badge on "Returns": open return requests. Refreshes on navigation and after a return is handled.
  useEffect(() => {
    if (!admin) return;
    const load = () => aapi<any>('/orders?status=return_requested').then((r) => setReturnsOpen(r.total || 0)).catch(() => {});
    load();
    window.addEventListener(RETURNS_CHANGED, load);
    return () => window.removeEventListener(RETURNS_CHANGED, load);
  }, [admin, pathname]);

  if (isLogin) return <AdminCtx.Provider value={{ admin, setAdmin, signOut }}><div className="min-h-screen bg-neutral-100 text-neutral-900">{children}</div></AdminCtx.Provider>;
  if (!checked || !admin) return <div className="min-h-screen bg-neutral-100"><Loading /></div>;

  const sidebar = (
    <>
      <div className="flex h-14 items-center justify-between px-5">
        <Link href="/admin" className="font-display text-2xl tracking-[0.14em] text-white">JIVE <span className="ml-1 font-sans text-[10px] font-medium uppercase tracking-widest text-neutral-500">Admin</span></Link>
        <button className="p-1 text-neutral-400 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><CloseIcon /></button>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3" aria-label="Admin">
        {NAV.map(([label, href]) => {
          const active = href === '/admin' ? pathname === href : pathname.startsWith(href);
          return <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={`flex items-center justify-between rounded-md px-3 py-2 text-[13px] font-medium transition-colors ${active ? 'bg-white/10 text-white' : 'text-neutral-400 hover:bg-white/5 hover:text-white'}`}>{label}{href === '/admin/returns' && returnsOpen > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white" aria-label={`${returnsOpen} open return requests`}>{returnsOpen}</span>}</Link>;
        })}
      </nav>
      <div className="border-t border-white/10 p-4 text-[12px]">
        <p className="truncate font-medium text-white">{admin.name}</p>
        <p className="truncate text-neutral-500">{admin.email} · {admin.role}</p>
        <div className="mt-3 flex gap-3">
          <button onClick={signOut} className="text-neutral-300 underline underline-offset-4 hover:text-white">Sign out</button>
          <a href="/" target="_blank" rel="noopener noreferrer" className="text-neutral-300 underline underline-offset-4 hover:text-white">View store ↗</a>
        </div>
      </div>
    </>
  );

  return (
    <AdminCtx.Provider value={{ admin, setAdmin, signOut }}>
      <div className="min-h-screen bg-neutral-100 text-neutral-900">
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col bg-neutral-950 lg:flex">{sidebar}</aside>
        {open && (
          <div className="fixed inset-0 z-50 bg-black/50 lg:hidden" onClick={() => setOpen(false)}>
            <aside className="flex h-full w-64 flex-col bg-neutral-950" onClick={(e) => e.stopPropagation()}>{sidebar}</aside>
          </div>
        )}
        <div className="lg:pl-60">
          <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-neutral-200 bg-white px-4 lg:hidden">
            <button onClick={() => setOpen(true)} aria-label="Open menu" className="p-1"><MenuIcon /></button>
            <span className="font-display text-xl tracking-[0.14em]">JIVE</span>
          </div>
          <main className="mx-auto max-w-7xl p-4 md:p-8">{children}</main>
        </div>
      </div>
    </AdminCtx.Provider>
  );
}

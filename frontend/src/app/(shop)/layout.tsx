import Header, { AnnouncementBar } from '@/components/Header';
import Footer from '@/components/Footer';
import CartDrawer from '@/components/CartDrawer';
import { serverGet } from '@/lib/api';
import type { SiteConfig } from '@/lib/types';

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const config = await serverGet<SiteConfig>('/storefront/config');
  const announcement = config?.settings.announcement;
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-ink focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      {announcement?.isActive && <AnnouncementBar messages={announcement.messages} />}
      <Header config={config} />
      <main id="main" className="min-h-[60vh]">{children}</main>
      <Footer config={config} />
      <CartDrawer freeShippingAbove={config?.settings.shipping.freeAbove || 0} />
    </>
  );
}

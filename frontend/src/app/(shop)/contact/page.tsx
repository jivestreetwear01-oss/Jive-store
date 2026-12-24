import type { Metadata } from 'next';
import { serverGet } from '@/lib/api';
import PageHero from '@/components/PageHero';
import ContactForm from '@/components/ContactForm';
import type { SiteConfig } from '@/lib/types';

export const metadata: Metadata = { title: 'Contact Us', description: 'Get in touch with the JIVE team about orders, sizing, returns or collaborations.' };

export default async function ContactPage() {
  const config = await serverGet<SiteConfig>('/storefront/config');
  const store = config?.settings.store;
  return (
    <>
      <PageHero photo="khabib-oversized-hoodie" eyebrow="We reply within 24 hours" title="Contact us" intro="Order issue, sizing question or just want to say hi? Send us a message and a real person will get back to you." />
      <section className="container grid grid-cols-1 gap-14 py-12 md:py-20 lg:grid-cols-12">
        <div className="lg:col-span-7"><ContactForm /></div>
        <aside className="space-y-9 lg:col-span-4 lg:col-start-9">
          {store?.email && <div><h2 className="eyebrow mb-2">Email</h2><a href={`mailto:${store.email}`} className="text-[16px] underline underline-offset-4">{store.email}</a></div>}
          {store?.phone && <div><h2 className="eyebrow mb-2">Phone / WhatsApp</h2><a href={`tel:${store.phone.replace(/\s/g, '')}`} className="text-[16px]">{store.phone}</a></div>}
          <div><h2 className="eyebrow mb-2">Support hours</h2><p className="text-[15px] leading-7 text-graphite">Monday to Saturday<br />10:00 am – 7:00 pm IST</p></div>
          {store?.address && <div><h2 className="eyebrow mb-2">Registered address</h2><p className="whitespace-pre-line text-[15px] leading-7 text-graphite">{store.address}</p></div>}
          {store?.instagram && <div><h2 className="eyebrow mb-2">Social</h2><a href={store.instagram} target="_blank" rel="noopener noreferrer" className="link-underline">Instagram</a></div>}
        </aside>
      </section>
    </>
  );
}

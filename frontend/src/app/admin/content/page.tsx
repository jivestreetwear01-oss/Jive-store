'use client';

import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import ResourceManager, { ActivePill, Thumb } from '@/components/admin/ResourceManager';
import { aapi, abtn, abtnGhost, ainput, Card, ErrorNote, Field, Loading, MediaInput, PageHeader, Toggle } from '@/components/admin/ui';
import { CloseIcon, Spinner } from '@/components/Icons';
import { errorMessage } from '@/lib/api';

const PLACEMENTS = [
  { value: 'hero', label: 'Homepage hero slider (top)' },
  { value: 'video', label: 'Mid-page video / statement banner' },
  { value: 'promo', label: 'Promotional banner (lower)' },
];

function HomepageSettings({ products, collections }: { products: any[]; collections: any[] }) {
  const { toast } = useStore();
  const [s, setS] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    aapi('/settings').then((r) => setS(r.settings)).catch((e) => setError(errorMessage(e)));
  }, []);

  if (error && !s) return <ErrorNote message={error} />;
  if (!s) return <Loading />;

  const ann = s.announcement;
  const home = s.homepage;
  const setAnn = (patch: any) => setS({ ...s, announcement: { ...ann, ...patch } });
  const setHome = (patch: any) => setS({ ...s, homepage: { ...home, ...patch } });
  const ids = (list: any[]) => (list || []).map((x) => (typeof x === 'string' ? x : x._id));
  const toggleId = (key: 'featuredProducts' | 'featuredCollections', id: string, max: number) => {
    const cur = ids(home[key]);
    if (!cur.includes(id) && cur.length >= max) return toast(`You can feature up to ${max}`, 'error');
    setHome({ [key]: cur.includes(id) ? cur.filter((x: string) => x !== id) : [...cur, id] });
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await aapi('/settings', {
        method: 'PUT',
        body: {
          announcement: { isActive: ann.isActive, messages: ann.messages.map((m: string) => m.trim()).filter(Boolean) },
          homepage: { featuredProducts: ids(home.featuredProducts), featuredCollections: ids(home.featuredCollections), brandStory: home.brandStory, instagram: (home.instagram || []).filter(Boolean) },
        },
      });
      setS(res.settings);
      toast('Website content saved');
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <div className="space-y-6">
      <Card title="Promotional messages (announcement bar)">
        <div className="space-y-3">
          <Toggle checked={ann.isActive} onChange={(v) => setAnn({ isActive: v })} label="Show the announcement bar" />
          {ann.messages.map((m: string, i: number) => (
            <div key={i} className="flex gap-2">
              <input className={ainput} value={m} maxLength={140} aria-label={`Message ${i + 1}`} onChange={(e) => setAnn({ messages: ann.messages.map((x: string, k: number) => (k === i ? e.target.value : x)) })} />
              <button type="button" onClick={() => setAnn({ messages: ann.messages.filter((_: string, k: number) => k !== i) })} aria-label="Remove message" className={`${abtnGhost} w-10 shrink-0 px-0`}><CloseIcon className="h-4 w-4" /></button>
            </div>
          ))}
          {ann.messages.length < 6 && <button type="button" onClick={() => setAnn({ messages: [...ann.messages, ''] })} className={abtnGhost}>Add message</button>}
          <p className="text-[12px] text-neutral-500">Messages rotate every few seconds. Keep each under 60 characters so it fits on mobile.</p>
        </div>
      </Card>

      <Card title="Featured collections (homepage tabs)">
        <p className="mb-3 text-[13px] text-neutral-500">Pick up to 8. If none are selected, collections marked “Show in homepage collection tabs” are used.</p>
        <div className="flex flex-wrap gap-2">
          {collections.map((c) => {
            const on = ids(home.featuredCollections).includes(c._id);
            return <button key={c._id} type="button" aria-pressed={on} onClick={() => toggleId('featuredCollections', c._id, 8)} className={`h-9 rounded-full border px-4 text-[13px] font-medium ${on ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white'}`}>{c.name}</button>;
          })}
        </div>
      </Card>

      <Card title="Homepage products (Featured section)">
        <p className="mb-3 text-[13px] text-neutral-500">Pick up to 12 products. If none are selected, products marked “Featured on homepage” are shown. Selected: {ids(home.featuredProducts).length}</p>
        <div className="grid max-h-72 gap-1 overflow-y-auto rounded-md border border-neutral-200 p-2 sm:grid-cols-2">
          {products.map((p) => (
            <label key={p._id} className="flex cursor-pointer items-center gap-2.5 rounded px-2 py-1.5 text-[13px] hover:bg-neutral-50">
              <input type="checkbox" className="h-4 w-4 accent-black" checked={ids(home.featuredProducts).includes(p._id)} onChange={() => toggleId('featuredProducts', p._id, 12)} />
              <span className="truncate">{p.name}</span>
            </label>
          ))}
        </div>
      </Card>

      <Card title="Brand story section">
        <div className="space-y-4">
          <Field label="Headline"><input className={ainput} maxLength={120} value={home.brandStory.title} onChange={(e) => setHome({ brandStory: { ...home.brandStory, title: e.target.value } })} /></Field>
          <Field label="Story"><textarea rows={5} maxLength={2000} className={`${ainput} h-auto py-2`} value={home.brandStory.body} onChange={(e) => setHome({ brandStory: { ...home.brandStory, body: e.target.value } })} /></Field>
          <MediaInput label="Photo (portrait 4:5)" value={home.brandStory.image} onChange={(url) => setHome({ brandStory: { ...home.brandStory, image: url } })} />
        </div>
      </Card>

      <Card title="Instagram gallery">
        <p className="mb-3 text-[13px] text-neutral-500">Up to 6 square images. They link to the Instagram URL in Settings → Store details.</p>
        <div className="space-y-3">
          {(home.instagram || []).map((url: string, i: number) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1"><MediaInput label={`Image ${i + 1}`} value={url} onChange={(u) => setHome({ instagram: home.instagram.map((x: string, k: number) => (k === i ? u : x)) })} /></div>
              <button type="button" onClick={() => setHome({ instagram: home.instagram.filter((_: string, k: number) => k !== i) })} aria-label="Remove image" className={`${abtnGhost} h-10 w-10 shrink-0 px-0`}><CloseIcon className="h-4 w-4" /></button>
            </div>
          ))}
          {(home.instagram || []).length < 6 && <button type="button" onClick={() => setHome({ instagram: [...(home.instagram || []), ''] })} className={abtnGhost}>Add image</button>}
        </div>
      </Card>

      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-3 rounded-lg border border-neutral-200 bg-white p-3 shadow-lg">
        <div className="flex-1"><ErrorNote message={error} /></div>
        <button onClick={save} disabled={busy} className={abtn}>{busy ? <Spinner className="h-4 w-4" /> : 'Save website content'}</button>
      </div>
    </div>
  );
}

export default function AdminContentPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    Promise.all([aapi('/products?limit=200'), aapi('/collections')])
      .then(([p, c]) => {
        setProducts(p.items);
        setCollections(c.items);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  if (!ready) return <Loading />;

  return (
    <>
      <PageHeader title="Website content" subtitle="Everything on the homepage that you can change without a developer." />
      <div className="space-y-6">
        <ResourceManager
          title="Homepage banners"
          singular="Banner"
          path="/banners"
          intro="Hero banners rotate at the top of the homepage. Recommended sizes: desktop 2400 × 1100 px, mobile 900 × 1300 px."
          fields={[
            { name: 'placement', label: 'Where it appears', type: 'select', default: 'hero', options: PLACEMENTS },
            { name: 'eyebrow', label: 'Small label above the title', half: true, placeholder: 'Drop 02 — Out now' },
            { name: 'title', label: 'Title', half: true, required: true },
            { name: 'subtitle', label: 'Subtitle' },
            { name: 'image', label: 'Desktop image', type: 'image' },
            { name: 'mobileImage', label: 'Mobile image (hero only, optional)', type: 'image' },
            { name: 'videoUrl', label: 'Background video (optional — replaces the image)', type: 'video' },
            { name: 'ctaText', label: 'Button text', half: true, default: 'Shop now' },
            { name: 'link', label: 'Button link', half: true, default: '/collections/all', help: 'e.g. /collections/premium' },
            { name: 'sortOrder', label: 'Sort order', type: 'number', default: 0, half: true },
            { name: 'isActive', label: 'Visible', type: 'toggle', default: true, half: true },
          ]}
          columns={[
            { label: 'Image', render: (b) => <Thumb src={b.image} /> },
            { label: 'Title', render: (b) => (<><span className="block font-medium">{b.title || '(no title)'}</span><span className="text-[12px] text-neutral-500">{b.link}</span></>) },
            { label: 'Placement', render: (b) => PLACEMENTS.find((p) => p.value === b.placement)?.label.split(' (')[0] },
            { label: 'Order', render: (b) => b.sortOrder },
            { label: 'Status', render: (b) => <ActivePill on={b.isActive} /> },
          ]}
        />

        <ResourceManager
          title="Shop by video"
          singular="Video"
          path="/videos"
          intro="Short vertical clips (9:16) shown on the homepage rail and the Shop by Video page. Link each one to the product it shows."
          fields={[
            { name: 'title', label: 'Title', half: true },
            { name: 'product', label: 'Linked product', type: 'select', half: true, default: '', options: [{ value: '', label: '— None —' }, ...products.map((p) => ({ value: p._id, label: p.name }))] },
            { name: 'videoUrl', label: 'Video', type: 'video' },
            { name: 'poster', label: 'Poster image (shown before the video plays)', type: 'image' },
            { name: 'sortOrder', label: 'Sort order', type: 'number', default: 0, half: true },
            { name: 'isActive', label: 'Visible', type: 'toggle', default: true, half: true },
          ]}
          columns={[
            { label: 'Poster', render: (v) => <Thumb src={v.poster} /> },
            { label: 'Title', render: (v) => <span className="font-medium">{v.title || '(untitled)'}</span> },
            { label: 'Product', render: (v) => v.product?.name || '—' },
            { label: 'Video', render: (v) => (v.videoUrl ? 'Uploaded' : <span className="text-amber-700">Missing — poster only</span>) },
            { label: 'Status', render: (v) => <ActivePill on={v.isActive} /> },
          ]}
        />

        <HomepageSettings products={products} collections={collections} />
      </div>
    </>
  );
}

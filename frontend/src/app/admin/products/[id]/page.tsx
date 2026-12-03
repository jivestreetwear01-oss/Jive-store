'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import Img, { posterOf } from '@/components/Img';
import { aapi, abtn, abtnGhost, ainput, BackLink, Card, ErrorNote, Field, Loading, PageHeader, Toggle, uploadFiles } from '@/components/admin/ui';
import { CloseIcon, Spinner } from '@/components/Icons';
import { errorMessage } from '@/lib/api';
import { RETAIL_SIZES, SIZES } from '@/lib/types';

type Form = {
  name: string; slug: string; description: string; fabric: string; fit: string; care: string;
  price: string; salePrice: string;
  images: { url: string; publicId?: string; alt?: string; color?: string }[];
  videos: { url: string; publicId?: string; poster?: string }[];
  sizes: string[]; colors: { name: string; hex: string }[];
  stock: Record<string, string>; // key: size|colour
  reserved?: Record<string, number>; // held for unshipped COD orders (read-only)
  category: string; collections: string[];
  isNewArrival: boolean; isBestSeller: boolean; isFeatured: boolean; isActive: boolean;
};

const EMPTY: Form = {
  name: '', slug: '', description: '', fabric: '', fit: '', care: '', price: '', salePrice: '', images: [], videos: [],
  sizes: [...RETAIL_SIZES], colors: [{ name: 'Black', hex: '#0b0b0b' }], stock: {}, category: '', collections: [],
  isNewArrival: false, isBestSeller: false, isFeatured: false, isActive: true,
};

export default function ProductFormPage({ params }: { params: { id: string } }) {
  const isNew = params.id === 'new';
  const router = useRouter();
  const { toast } = useStore();
  const [form, setForm] = useState<Form>(EMPTY);
  const [categories, setCategories] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'image' | 'video' | null>(null);
  const [error, setError] = useState('');
  const [color, setColor] = useState({ name: '', hex: '#888888' });

  useEffect(() => {
    (async () => {
      try {
        const [cats, cols, prod] = await Promise.all([aapi('/categories'), aapi('/collections'), isNew ? null : aapi(`/products/${params.id}`)]);
        setCategories(cats.items);
        setCollections(cols.items);
        if (prod) {
          const p = prod.product;
          setForm({
            name: p.name, slug: p.slug, description: p.description || '', fabric: p.fabric || '', fit: p.fit || '', care: p.care || '',
            price: String(p.price), salePrice: p.salePrice != null ? String(p.salePrice) : '',
            images: p.images || [], videos: p.videos || [], sizes: p.sizes || [], colors: p.colors || [],
            stock: Object.fromEntries((p.variants || []).map((v: any) => [`${v.size}|${v.color}`, String(v.stock)])),
            reserved: Object.fromEntries((p.variants || []).map((v: any) => [`${v.size}|${v.color}`, v.reserved || 0])),
            category: p.category || '', collections: p.collections || [],
            isNewArrival: !!p.isNewArrival, isBestSeller: !!p.isBestSeller, isFeatured: !!p.isFeatured, isActive: !!p.isActive,
          });
        } else if (cats.items[0]) setForm((f) => ({ ...f, category: cats.items[0]._id }));
      } catch (err) {
        setError(errorMessage(err));
      }
      setLoading(false);
    })();
  }, [isNew, params.id]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const text = (k: 'name' | 'slug' | 'description' | 'fabric' | 'fit' | 'care' | 'price' | 'salePrice') => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value);
  const toggleIn = (k: 'sizes' | 'collections', v: string) => set(k, form[k].includes(v) ? form[k].filter((x) => x !== v) : [...form[k], v]);

  const upload = async (kind: 'image' | 'video', files: FileList | null) => {
    if (!files?.length) return;
    setUploading(kind);
    try {
      const done = await uploadFiles(files);
      // Functional update: the form may have been edited while the upload was in flight.
      if (kind === 'image') setForm((f) => ({ ...f, images: [...f.images, ...done.map((x) => ({ url: x.url, publicId: x.publicId, alt: '' }))] }));
      else setForm((f) => ({ ...f, videos: [...f.videos, ...done.map((x) => ({ url: x.url, publicId: x.publicId, poster: x.poster }))] }));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setUploading(null);
  };

  const move = (i: number, dir: -1 | 1) => {
    const next = [...form.images];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    set('images', next);
  };

  const addColor = () => {
    const name = color.name.trim();
    if (!name || form.colors.some((c) => c.name.toLowerCase() === name.toLowerCase())) return;
    set('colors', [...form.colors, { name, hex: color.hex }]);
    setColor({ name: '', hex: '#888888' });
  };

  const fillStock = () => {
    const v = window.prompt('Set this stock quantity for every size and colour:', '10');
    if (v == null || !/^\d+$/.test(v.trim())) return;
    set('stock', Object.fromEntries(form.sizes.flatMap((s) => form.colors.map((c) => [`${s}|${c.name}`, v.trim()]))));
  };

  const orderedSizes = SIZES.filter((s) => form.sizes.includes(s));
  const price = Number(form.price) || 0;
  const sale = Number(form.salePrice) || 0;
  const discount = sale > 0 && sale < price ? Math.round(((price - sale) / price) * 100) : 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (sale && sale >= price) return setError('Discount price must be lower than the regular price.');
    if (!form.category) return setError('Choose a category (create one under Categories first).');
    setSaving(true);
    const body = {
      name: form.name.trim(), slug: form.slug.trim(), description: form.description, fabric: form.fabric, fit: form.fit, care: form.care,
      price, salePrice: sale || null,
      images: form.images.map((m) => ({ url: m.url, publicId: m.publicId || '', alt: m.alt || '', color: m.color || '' })),
      videos: form.videos.map((m) => ({ url: m.url, publicId: m.publicId || '', poster: m.poster || '' })),
      sizes: orderedSizes, colors: form.colors,
      variants: orderedSizes.flatMap((s) => form.colors.map((c) => ({ size: s, color: c.name, stock: Number(form.stock[`${s}|${c.name}`]) || 0 }))),
      category: form.category, collections: form.collections,
      isNewArrival: form.isNewArrival, isBestSeller: form.isBestSeller, isFeatured: form.isFeatured, isActive: form.isActive,
    };
    try {
      if (isNew) await aapi('/products', { body });
      else await aapi(`/products/${params.id}`, { method: 'PUT', body });
      toast(isNew ? 'Product created' : 'Product saved');
      router.push('/admin/products');
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (loading) return <Loading />;
  const area = `${ainput} h-auto py-2`;

  return (
    <form onSubmit={save}>
      <BackLink href="/admin/products">Products</BackLink>
      <PageHeader title={isNew ? 'Add product' : form.name || 'Edit product'}>
        <button type="button" onClick={() => router.push('/admin/products')} className={abtnGhost}>Cancel</button>
        <button type="submit" disabled={saving} className={abtn}>{saving ? <Spinner className="h-4 w-4" /> : 'Save product'}</button>
      </PageHeader>
      <div className="mb-5"><ErrorNote message={error} /></div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title="Details">
            <div className="space-y-4">
              <Field label="Product name"><input required minLength={2} maxLength={160} className={ainput} value={form.name} onChange={text('name')} /></Field>
              <Field label="URL slug" help="Leave empty to generate from the name. Appears as /products/your-slug."><input className={ainput} value={form.slug} onChange={text('slug')} placeholder="auto" /></Field>
              <Field label="Description"><textarea rows={4} maxLength={5000} className={area} value={form.description} onChange={text('description')} /></Field>
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="Fabric details"><textarea rows={4} className={area} value={form.fabric} onChange={text('fabric')} /></Field>
                <Field label="Fit information"><textarea rows={4} className={area} value={form.fit} onChange={text('fit')} /></Field>
                <Field label="Washing instructions"><textarea rows={4} className={area} value={form.care} onChange={text('care')} /></Field>
              </div>
            </div>
          </Card>

          <Card title="Images" actions={<label className={`${abtnGhost} h-8 cursor-pointer px-3`}>{uploading === 'image' ? <Spinner className="h-4 w-4" /> : 'Upload images'}<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" disabled={!!uploading} onChange={(e) => { upload('image', e.target.files); e.target.value = ''; }} /></label>}>
            {form.images.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-neutral-500">Upload front, back and detail shots (portrait 3:4, at least 1200 × 1600 px). The first image is the main one; the second shows on hover.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {form.images.map((m, i) => (
                  <li key={m.url + i}>
                    <div className="relative aspect-[3/4] overflow-hidden rounded-md border border-neutral-200 bg-neutral-100">
                      <Img src={m.url} alt="" sizes="200px" />
                      {i === 0 && <span className="absolute left-1.5 top-1.5 rounded bg-neutral-900 px-1.5 py-0.5 text-[10px] font-medium text-white">Main</span>}
                      <button type="button" onClick={() => set('images', form.images.filter((_, k) => k !== i))} aria-label="Remove image" className="absolute right-1.5 top-1.5 rounded-full bg-white p-1 shadow"><CloseIcon className="h-3.5 w-3.5" /></button>
                      <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between">
                        <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move earlier" className="rounded bg-white px-2 py-0.5 text-[12px] shadow disabled:opacity-40">←</button>
                        <button type="button" onClick={() => move(i, 1)} disabled={i === form.images.length - 1} aria-label="Move later" className="rounded bg-white px-2 py-0.5 text-[12px] shadow disabled:opacity-40">→</button>
                      </div>
                    </div>
                    <input className={`${ainput} mt-2 h-8 !text-[12px]`} placeholder="Alt text, e.g. Black — back" aria-label={`Alt text for image ${i + 1}`} value={m.alt || ''} onChange={(e) => set('images', form.images.map((x, k) => (k === i ? { ...x, alt: e.target.value } : x)))} />
                    {form.colors.length > 1 && (
                      <select className={`${ainput} mt-1.5 h-8 !text-[12px]`} aria-label={`Colour shown in image ${i + 1}`} value={m.color || ''} onChange={(e) => set('images', form.images.map((x, k) => (k === i ? { ...x, color: e.target.value } : x)))}>
                        <option value="">All colours</option>
                        {form.colors.map((c) => (<option key={c.name} value={c.name}>{c.name}</option>))}
                      </select>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-[12px] text-neutral-500">Tip: include the colour name in the alt text (e.g. “Charcoal — front”) and the gallery will jump to that image when a shopper picks the colour.</p>
          </Card>

          <Card title="Videos" actions={<label className={`${abtnGhost} h-8 cursor-pointer px-3`}>{uploading === 'video' ? <Spinner className="h-4 w-4" /> : 'Upload video'}<input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" disabled={!!uploading} onChange={(e) => { upload('video', e.target.files); e.target.value = ''; }} /></label>}>
            {form.videos.length === 0 ? <p className="py-4 text-center text-[13px] text-neutral-500">Optional. Short vertical clips (under 60 MB) work best.</p> : (
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {form.videos.map((m, i) => (
                  <li key={m.url} className="relative aspect-[3/4] overflow-hidden rounded-md border border-neutral-200 bg-neutral-900">
                    <video src={m.url} poster={posterOf(m.url, m.poster)} muted controls preload="none" className="absolute inset-0 h-full w-full object-cover" />
                    <button type="button" onClick={() => set('videos', form.videos.filter((_, k) => k !== i))} aria-label="Remove video" className="absolute right-1.5 top-1.5 rounded-full bg-white p-1 shadow"><CloseIcon className="h-3.5 w-3.5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Sizes, colours & inventory" actions={<button type="button" onClick={fillStock} className={`${abtnGhost} h-8 px-3`}>Set all stock</button>}>
            <div className="space-y-5">
              <div>
                <span className="mb-2 block text-[12px] font-medium text-neutral-700">Sizes</span>
                <div className="flex flex-wrap gap-2">
                  {SIZES.map((s) => (<button key={s} type="button" aria-pressed={form.sizes.includes(s)} onClick={() => toggleIn('sizes', s)} className={`h-9 min-w-12 rounded-md border px-3 text-[13px] font-medium ${form.sizes.includes(s) ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white'}`}>{s}</button>))}
                </div>
              </div>
              <div>
                <span className="mb-2 block text-[12px] font-medium text-neutral-700">Colours</span>
                <div className="flex flex-wrap items-center gap-2">
                  {form.colors.map((c) => (
                    <span key={c.name} className="flex items-center gap-2 rounded-full border border-neutral-300 py-1 pl-1.5 pr-2 text-[13px]">
                      <span className="h-5 w-5 rounded-full border border-neutral-300" style={{ backgroundColor: c.hex }} />{c.name}
                      <button type="button" onClick={() => set('colors', form.colors.filter((x) => x.name !== c.name))} aria-label={`Remove ${c.name}`}><CloseIcon className="h-3.5 w-3.5" /></button>
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex max-w-md gap-2">
                  <input type="color" value={color.hex} onChange={(e) => setColor({ ...color, hex: e.target.value })} aria-label="Colour swatch" className="h-10 w-12 shrink-0 cursor-pointer rounded-md border border-neutral-300 bg-white p-1" />
                  <input className={ainput} placeholder="Colour name, e.g. Charcoal" value={color.name} onChange={(e) => setColor({ ...color, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addColor(); } }} aria-label="Colour name" />
                  <button type="button" onClick={addColor} className={`${abtnGhost} shrink-0`}>Add colour</button>
                </div>
              </div>
              {orderedSizes.length > 0 && form.colors.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] text-[13px]">
                    <caption className="mb-2 text-left text-[12px] font-medium text-neutral-700">Stock available to sell, per size and colour<span className="block font-normal text-neutral-500">“+N COD held” = pieces kept aside for Cash-on-Delivery orders that haven&apos;t shipped yet. In hand = available + held; they leave stock when the order ships.</span></caption>
                    <thead><tr><th className="py-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Colour</th>{orderedSizes.map((s) => (<th key={s} className="px-1 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{s}</th>))}</tr></thead>
                    <tbody>
                      {form.colors.map((c) => (
                        <tr key={c.name}>
                          <th scope="row" className="whitespace-nowrap py-1.5 pr-3 text-left font-medium">{c.name}</th>
                          {orderedSizes.map((s) => {
                            const k = `${s}|${c.name}`;
                            const held = form.reserved?.[k] || 0;
                            return <td key={s} className="px-1 py-1.5 align-top"><input type="number" min={0} inputMode="numeric" aria-label={`Stock for ${c.name} ${s}`} className={`${ainput} h-9 px-2 text-center`} value={form.stock[k] ?? ''} placeholder="0" onChange={(e) => set('stock', { ...form.stock, [k]: e.target.value })} />{held > 0 && <span className="mt-0.5 block text-center text-[10px] leading-tight text-amber-700" title="Held for COD orders that have not shipped yet. Still in your hands; they leave stock when the order ships.">+{held} COD held</span>}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="text-[13px] text-red-700">Select at least one size and add at least one colour.</p>}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Pricing">
            <div className="space-y-4">
              <Field label="Regular price (MRP, ₹)"><input type="number" required min={1} step="1" className={ainput} value={form.price} onChange={text('price')} /></Field>
              <Field label="Discount price (₹)" help={discount ? `Customers see ${discount}% off.` : 'Leave empty for no discount.'}><input type="number" min={0} step="1" className={ainput} value={form.salePrice} onChange={text('salePrice')} /></Field>
            </div>
          </Card>
          <Card title="Organisation">
            <div className="space-y-4">
              <Field label="Category">
                <select required className={ainput} value={form.category} onChange={(e) => set('category', e.target.value)}>
                  <option value="">Select category</option>
                  {categories.map((c) => (<option key={c._id} value={c._id}>{c.name}</option>))}
                </select>
              </Field>
              <fieldset>
                <legend className="mb-2 text-[12px] font-medium text-neutral-700">Collections</legend>
                <div className="space-y-2">
                  {collections.map((c) => (<label key={c._id} className="flex cursor-pointer items-center gap-2.5 text-[13px]"><input type="checkbox" className="h-4 w-4 accent-black" checked={form.collections.includes(c._id)} onChange={() => toggleIn('collections', c._id)} />{c.name}</label>))}
                  {!collections.length && <p className="text-[12px] text-neutral-500">No collections yet.</p>}
                </div>
              </fieldset>
            </div>
          </Card>
          <Card title="Visibility">
            <div className="space-y-3.5">
              <Toggle checked={form.isActive} onChange={(v) => set('isActive', v)} label="Visible in store" />
              <Toggle checked={form.isNewArrival} onChange={(v) => set('isNewArrival', v)} label="New arrival" />
              <Toggle checked={form.isBestSeller} onChange={(v) => set('isBestSeller', v)} label="Best seller" />
              <Toggle checked={form.isFeatured} onChange={(v) => set('isFeatured', v)} label="Featured on homepage" />
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <button type="button" onClick={() => router.push('/admin/products')} className={abtnGhost}>Cancel</button>
        <button type="submit" disabled={saving} className={abtn}>{saving ? <Spinner className="h-4 w-4" /> : 'Save product'}</button>
      </div>
    </form>
  );
}

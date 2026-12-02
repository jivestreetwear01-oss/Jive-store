'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import Img from '@/components/Img';
import { aapi, abtn, abtnDanger, abtnGhost, ainput, Card, Empty, ErrorNote, Loading, money, PageHeader, Pager, Pill, td, th, useLoad } from '@/components/admin/ui';
import { errorMessage } from '@/lib/api';

export default function AdminProductsPage() {
  const { toast } = useStore();
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<'retail' | 'wholesale' | 'all'>('retail');
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('jive_admin_products_tab');
      if (saved === 'wholesale' || saved === 'all') setTab(saved);
    } catch {
      /* ignore */
    }
  }, []);
  const pickTab = (t: 'retail' | 'wholesale' | 'all') => {
    setTab(t);
    setPage(1);
    try {
      window.localStorage.setItem('jive_admin_products_tab', t);
    } catch {
      /* ignore */
    }
  };
  const { data, error, loading, reload } = useLoad<any>(`/products?page=${page}&type=${tab}&q=${encodeURIComponent(term)}`);
  const TABS = [
    { id: 'retail' as const, label: 'Streetwear' },
    { id: 'wholesale' as const, label: 'Wholesale' },
    { id: 'all' as const, label: 'All' },
  ];

  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const remove = async (p: any) => {
    if (!window.confirm(`Delete “${p.name}”? This cannot be undone.`)) return;
    try {
      await aapi(`/products/${p._id}`, { method: 'DELETE' });
      toast('Product deleted');
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <PageHeader title="Products" subtitle={data ? `${data.total} product${data.total === 1 ? '' : 's'}` : undefined}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products…" aria-label="Search products" className={`${ainput} w-56`} />
        <Link href="/admin/products/new" className={abtn}>Add product</Link>
      </PageHeader>
      <div role="tablist" aria-label="Product type" className="mb-4 flex gap-1 border-b border-neutral-200">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => pickTab(t.id)} className={`-mb-px border-b-2 px-4 py-2.5 text-[14px] font-medium ${tab === t.id ? 'border-neutral-900 text-neutral-900' : 'border-transparent text-neutral-500 hover:text-neutral-900'}`}>
            {t.label}{data?.counts && <span className="ml-1.5 rounded-full bg-neutral-100 px-2 py-0.5 text-[12px] tabular-nums text-neutral-600">{data.counts[t.id]}</span>}
          </button>
        ))}
      </div>
      {tab === 'wholesale' && <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">Wholesale blanks: the price shown is the 1–49 pcs price. Bulk tier prices come from the wholesale data file, so editing “Price” here does not change them — ask for a price update instead. Online payment only, no returns.</p>}
      <ErrorNote message={error} />
      <Card className="overflow-hidden [&>div]:p-0">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty>No products found. <Link href="/admin/products/new" className="underline">Add your first product</Link>.</Empty> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-neutral-200 bg-neutral-50"><tr><th className={th}>Product</th><th className={th}>Category</th><th className={th}>Price</th><th className={th}>Stock</th><th className={th}>Status</th><th className={th}><span className="sr-only">Actions</span></th></tr></thead>
                <tbody className="divide-y divide-neutral-100">
                  {data.items.map((p: any) => (
                    <tr key={p._id} className="hover:bg-neutral-50">
                      <td className={td}>
                        <Link href={`/admin/products/${p._id}`} className="flex items-center gap-3">
                          <span className="relative block h-14 w-11 shrink-0 overflow-hidden rounded bg-neutral-100"><Img src={p.images[0]?.url} alt="" sizes="44px" /></span>
                          <span><span className="block font-medium">{p.name}</span><span className="text-[12px] text-neutral-500">{[p.isWholesale && 'Wholesale', p.isNewArrival && 'New', p.isBestSeller && 'Best seller', p.isFeatured && 'Featured'].filter(Boolean).join(' · ') || '—'}</span></span>
                        </Link>
                      </td>
                      <td className={td}>{p.category?.name || '—'}</td>
                      <td className={`${td} whitespace-nowrap tabular-nums`}>{p.isWholesale && <span className="mr-1 text-[12px] text-neutral-500">from</span>}{money(p.finalPrice)}{p.discountPercent > 0 && <s className="ml-2 text-[12px] text-neutral-400">{money(p.price)}</s>}</td>
                      <td className={`${td} tabular-nums ${p.totalStock <= 5 ? 'font-semibold text-red-700' : ''}`}>{p.totalStock}</td>
                      <td className={td}><Pill value={p.isActive ? 'active' : 'hidden'} /></td>
                      <td className={`${td} whitespace-nowrap text-right`}>
                        <Link href={`/admin/products/${p._id}`} className={`${abtnGhost} mr-2 h-8 px-3`}>Edit</Link>
                        <button onClick={() => remove(p)} className={`${abtnDanger} h-8 px-3`}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pages={data.pages} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}

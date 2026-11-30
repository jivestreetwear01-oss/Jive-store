'use client';

import Link from 'next/link';
import { useStore } from '@/components/StoreProvider';
import { aapi, abtnDanger, abtnGhost, Card, Empty, ErrorNote, Loading, PageHeader, Pill, useLoad } from '@/components/admin/ui';
import { Stars } from '@/components/Icons';
import { errorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';

export default function AdminInboxPage() {
  const { toast } = useStore();
  const messages = useLoad<any>('/messages');
  const reviews = useLoad<any>('/reviews');
  const subs = useLoad<any>('/subscribers');

  const moderate = async (r: any, action: 'toggle' | 'delete') => {
    if (action === 'delete' && !window.confirm('Delete this review permanently?')) return;
    try {
      if (action === 'delete') await aapi(`/reviews/${r._id}`, { method: 'DELETE' });
      else await aapi(`/reviews/${r._id}`, { method: 'PATCH', body: { isApproved: !r.isApproved } });
      reviews.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const exportSubs = () => {
    const csv = ['email,subscribed_at', ...(subs.data?.items || []).map((s: any) => `${s.email},${s.createdAt}`)].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jive-subscribers.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader title="Inbox & reviews" subtitle="Contact form messages, product reviews and newsletter subscribers." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Contact messages">
          <ErrorNote message={messages.error} />
          {messages.loading && !messages.data ? <Loading /> : !messages.data?.items.length ? <Empty>No messages yet.</Empty> : (
            <ul className="max-h-[640px] divide-y divide-neutral-100 overflow-y-auto">
              {messages.data.items.map((m: any) => (
                <li key={m._id} className="py-4 first:pt-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[14px] font-medium">{m.name} <a href={`mailto:${m.email}?subject=Re: ${encodeURIComponent(m.subject || 'Your message to JIVE')}`} className="ml-1 text-[12px] font-normal underline">{m.email}</a></p>
                    <time className="text-[12px] text-neutral-500">{formatDate(m.createdAt, true)}</time>
                  </div>
                  {m.subject && <p className="mt-1 text-[12px] font-medium uppercase tracking-wider text-neutral-500">{m.subject}{m.phone ? ` · ${m.phone}` : ''}</p>}
                  <p className="mt-2 whitespace-pre-line text-[13px] leading-6 text-neutral-700">{m.message}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card title="Product reviews">
            <ErrorNote message={reviews.error} />
            {reviews.loading && !reviews.data ? <Loading /> : !reviews.data?.items.length ? <Empty>No reviews yet.</Empty> : (
              <ul className="max-h-[480px] divide-y divide-neutral-100 overflow-y-auto">
                {reviews.data.items.map((r: any) => (
                  <li key={r._id} className="py-4 first:pt-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2"><Stars value={r.rating} /><Pill value={r.isApproved ? 'active' : 'hidden'} /></span>
                      <time className="text-[12px] text-neutral-500">{formatDate(r.createdAt)}</time>
                    </div>
                    <p className="mt-2 text-[13px]"><strong>{r.name}</strong> on {r.product ? <Link href={`/products/${r.product.slug}`} target="_blank" className="underline">{r.product.name}</Link> : 'a deleted product'}</p>
                    {r.title && <p className="mt-1 text-[13px] font-medium">{r.title}</p>}
                    <p className="mt-1 text-[13px] leading-6 text-neutral-700">{r.comment}</p>
                    <div className="mt-3 flex gap-2">
                      <button onClick={() => moderate(r, 'toggle')} className={`${abtnGhost} h-8 px-3`}>{r.isApproved ? 'Hide' : 'Approve'}</button>
                      <button onClick={() => moderate(r, 'delete')} className={`${abtnDanger} h-8 px-3`}>Delete</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Newsletter subscribers" actions={<button onClick={exportSubs} disabled={!subs.data?.items.length} className={`${abtnGhost} h-8 px-3`}>Export CSV</button>}>
            <p className="text-2xl font-semibold tabular-nums">{subs.data?.items.length ?? '—'}</p>
            <p className="text-[13px] text-neutral-500">Export the list to import into your email tool.</p>
          </Card>
        </div>
      </div>
    </>
  );
}

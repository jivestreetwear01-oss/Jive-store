'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ainput, Card, Empty, ErrorNote, Loading, money, PageHeader, Pager, Pill, td, th, useLoad } from '@/components/admin/ui';
import { formatDate } from '@/lib/utils';

export default function AdminCustomersPage() {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading } = useLoad<any>(`/customers?page=${page}${term ? `&q=${encodeURIComponent(term)}` : ''}`);

  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <>
      <PageHeader title="Customers" subtitle={data ? `${data.total} registered customer${data.total === 1 ? '' : 's'}` : undefined}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or phone…" aria-label="Search customers" className={`${ainput} w-64`} />
      </PageHeader>
      <ErrorNote message={error} />
      <Card className="overflow-hidden [&>div]:p-0">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty>No customers found.</Empty> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-neutral-200 bg-neutral-50"><tr><th className={th}>Customer</th><th className={th}>Phone</th><th className={th}>Joined</th><th className={th}>Orders</th><th className={th}>Spent</th><th className={th}>Status</th></tr></thead>
                <tbody className="divide-y divide-neutral-100">
                  {data.items.map((c: any) => (
                    <tr key={c.id} className="hover:bg-neutral-50">
                      <td className={td}><Link href={`/admin/customers/${c.id}`} className="block font-medium underline underline-offset-4">{c.name}</Link><span className="text-[12px] text-neutral-500">{c.email}</span></td>
                      <td className={td}>{c.phone || '—'}</td>
                      <td className={`${td} whitespace-nowrap text-neutral-500`}>{formatDate(c.createdAt)}</td>
                      <td className={`${td} tabular-nums`}>{c.orders}</td>
                      <td className={`${td} tabular-nums`}>{money(c.spent)}</td>
                      <td className={td}>{c.isBlocked ? <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-medium text-red-800">Suspended</span> : c.isVerified ? <Pill value="active" /> : <Pill value="pending" />}</td>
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

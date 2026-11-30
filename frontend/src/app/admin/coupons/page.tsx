'use client';

import ResourceManager, { ActivePill } from '@/components/admin/ResourceManager';
import { money, PageHeader } from '@/components/admin/ui';
import { formatDate } from '@/lib/utils';

export default function AdminCouponsPage() {
  return (
    <>
      <PageHeader title="Coupons" subtitle="Discount codes customers can enter in the cart or at checkout." />
      <ResourceManager
        title="Coupon codes"
        singular="Coupon"
        path="/coupons"
        fields={[
          { name: 'code', label: 'Code', required: true, half: true, placeholder: 'JIVE10', help: 'Letters, numbers, - and _ only.' },
          { name: 'type', label: 'Discount type', type: 'select', default: 'percent', half: true, options: [{ value: 'percent', label: 'Percentage (%)' }, { value: 'flat', label: 'Flat amount (₹)' }] },
          { name: 'value', label: 'Value', type: 'number', required: true, half: true, help: '10 means 10% or ₹10, depending on the type.' },
          { name: 'maxDiscount', label: 'Maximum discount (₹)', type: 'number', default: 0, half: true, help: 'Cap for percentage coupons. 0 = no cap.' },
          { name: 'minOrder', label: 'Minimum order (₹)', type: 'number', default: 0, half: true },
          { name: 'usageLimit', label: 'Total usage limit', type: 'number', default: 0, half: true, help: '0 = unlimited.' },
          { name: 'perUserLimit', label: 'Uses per customer', type: 'number', default: 0, half: true, help: '0 = unlimited.' },
          { name: 'description', label: 'Internal note', half: true },
          { name: 'startsAt', label: 'Starts on', type: 'date', half: true },
          { name: 'expiresAt', label: 'Expires on', type: 'date', half: true },
          { name: 'isActive', label: 'Active', type: 'toggle', default: true },
        ]}
        columns={[
          { label: 'Code', render: (c) => (<><span className="block font-mono font-semibold">{c.code}</span><span className="text-[12px] text-neutral-500">{c.description}</span></>) },
          { label: 'Discount', render: (c) => (c.type === 'percent' ? `${c.value}%${c.maxDiscount ? ` (max ${money(c.maxDiscount)})` : ''}` : money(c.value)) },
          { label: 'Min order', render: (c) => (c.minOrder ? money(c.minOrder) : '—') },
          { label: 'Used', render: (c) => `${c.usedCount}${c.usageLimit ? ` / ${c.usageLimit}` : ''}` },
          { label: 'Expires', render: (c) => (c.expiresAt ? formatDate(c.expiresAt) : 'Never') },
          { label: 'Status', render: (c) => <ActivePill on={c.isActive && (!c.expiresAt || new Date(c.expiresAt) > new Date())} /> },
        ]}
      />
    </>
  );
}

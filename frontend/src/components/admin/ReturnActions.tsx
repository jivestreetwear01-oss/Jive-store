'use client';

import { useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { Spinner } from '@/components/Icons';
import { errorMessage } from '@/lib/api';
import { aapi, abtn, abtnDanger, abtnGhost, ainput, Field, Modal, money } from './ui';

const codDelivered = (o: any) => o.paymentMethod === 'cod' && o.paymentStatus === 'pending' && (!!o.deliveredAt || (o.timeline || []).some((t: any) => t.status === 'delivered'));
/** Same rule as the server: paid orders, plus delivered COD orders whose cash was never marked as collected. */
export const refundableOf = (o: any) => (['paid', 'partially_refunded'].includes(o.paymentStatus) || codDelivered(o) ? Math.round((o.total - (o.refundedAmount || 0)) * 100) / 100 : 0);

/** Lets other admin screens (e.g. the sidebar badge) know a return was handled. */
export const RETURNS_CHANGED = 'jive:returns-changed';

/**
 * One-click return handling for an order in "return_requested":
 * Approve = refund the full remaining amount + put items back in stock + email the customer.
 * Reject  = back to "delivered" with a reason emailed to the customer.
 */
export default function ReturnActions({ order, onDone, compact = false }: { order: any; onDone: (order: any) => void; compact?: boolean }) {
  const { toast } = useStore();
  const [busy, setBusy] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const amount = refundableOf(order);
  const online = order.paymentMethod === 'razorpay';

  const done = (o: any, msg: string) => {
    onDone(o);
    window.dispatchEvent(new Event(RETURNS_CHANGED));
    toast(msg);
  };

  const approve = async () => {
    const what = amount > 0 ? (online ? `refund ${money(amount)} to the customer's original payment method (Razorpay)` : `record a ${money(amount)} refund — COD, so pay the customer yourself by UPI / bank`) : 'close the return';
    if (!window.confirm(`Approve the return for ${order.orderNumber}?\n\nThis will ${what}, add the items back to stock and email the customer.${online && amount > 0 ? '\n\nRazorpay refunds cannot be undone.' : ''}`)) return;
    setBusy('approve');
    try {
      const res = await aapi<any>(`/orders/${order._id}/return/approve`, { body: {} });
      done(res.order, amount > 0 ? `Return approved — ${money(res.refunded)} refunded, stock updated` : 'Return approved — stock updated');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy('');
  };

  const reject = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('reject');
    try {
      const res = await aapi<any>(`/orders/${order._id}/return/reject`, { body: { note: reason } });
      setRejecting(false);
      setReason('');
      done(res.order, 'Return declined — customer emailed');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy('');
  };

  return (
    <>
      <div className={`flex flex-wrap items-center gap-2 ${compact ? 'justify-end' : ''}`}>
        <button onClick={approve} disabled={!!busy} className={abtn}>
          {busy === 'approve' ? <Spinner className="h-4 w-4" /> : amount > 0 ? `Approve & refund ${money(amount)}` : 'Approve return (no refund)'}
        </button>
        <button onClick={() => setRejecting(true)} disabled={!!busy} className={abtnDanger}>Reject</button>
      </div>
      {amount === 0 && <p className="mt-2 text-[12px] text-amber-700">Nothing to refund: this order was never paid{order.paymentMethod === 'cod' ? ' (it was not delivered, so no cash was collected)' : ''}. Approving only puts the items back in stock.</p>}
      {!compact && amount > 0 && <p className="mt-2 text-[12px] text-neutral-500">{online ? 'Approve sends the refund back through Razorpay automatically, puts the items back in stock and emails the customer.' : 'COD order: approve records the refund and restocks the items — pay the customer yourself by UPI / bank.'}</p>}
      {rejecting && (
        <Modal title={`Reject return — ${order.orderNumber}`} onClose={() => setRejecting(false)}>
          <form onSubmit={reject} className="space-y-4">
            <p className="text-[13px] text-neutral-600">The order goes back to Delivered and the customer gets an email with your reason.</p>
            <Field label="Reason (emailed to the customer)"><input className={ainput} required minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Item was worn / tags removed" /></Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejecting(false)} className={abtnGhost}>Cancel</button>
              <button type="submit" disabled={busy === 'reject'} className={abtnDanger}>{busy === 'reject' ? <Spinner className="h-4 w-4" /> : 'Reject return'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

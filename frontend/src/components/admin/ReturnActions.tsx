'use client';

import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { Spinner } from '@/components/Icons';
import { errorMessage } from '@/lib/api';
import { aapi, abtn, abtnDanger, abtnGhost, ainput, Field, Modal, money } from './ui';

const codDelivered = (o: any) => o.paymentMethod === 'cod' && o.paymentStatus === 'pending' && (!!o.deliveredAt || (o.timeline || []).some((t: any) => t.status === 'delivered'));
/** Same rule as the server: paid orders, plus delivered COD orders whose cash was never marked as collected. */
export const refundableOf = (o: any) => (['paid', 'partially_refunded'].includes(o.paymentStatus) || codDelivered(o) ? Math.round((o.total - (o.refundedAmount || 0)) * 100) / 100 : 0);

/** Where the customer asked for the refund to go, e.g. "UPI name@okicici". */
export const refundToText = (t: any, full = false) => (!t?.method ? '' : t.method === 'upi' ? `UPI ${t.upiId}` : `Bank: ${t.accountName} · A/c ${full ? t.accountNumber : `••••${String(t.accountNumber).slice(-4)}`} · IFSC ${t.ifsc}`);

/** Whether RazorpayX payouts are switched on (cached for the session). */
let payoutsPromise: Promise<boolean> | null = null;
export function usePayoutsEnabled() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    payoutsPromise ||= aapi<any>('/orders/payouts/status').then((r) => !!r.configured).catch(() => false);
    payoutsPromise.then(setOn);
  }, []);
  return on;
}

/** "Items ₹1,499 − return pickup ₹79 = ₹1,420 · shipping ₹79 not refunded" */
export const quoteText = (q: any) => (!q ? '' : `Items ${money(q.itemsPaid)}${q.returnFee ? ` − return pickup ${money(q.returnFee)}` : ''} = ${money(q.refund)}${q.shippingKept ? ` · shipping/COD ${money(q.shippingKept)} not refunded` : ''}`);

/** Lets other admin screens (e.g. the sidebar badge) know a return was handled. */
export const RETURNS_CHANGED = 'jive:returns-changed';

/**
 * One-click return handling for an order in "return_requested":
 * Approve = refund the item price minus the return pickup fee (shipping is kept), put items back in stock,
 *           book the Shiprocket return pickup and email the customer.
 * Reject  = back to "delivered" with a reason emailed to the customer.
 */
export default function ReturnActions({ order, onDone, compact = false }: { order: any; onDone: (order: any) => void; compact?: boolean }) {
  const { toast } = useStore();
  const [busy, setBusy] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const q = order.returnQuote;
  const amount = q ? q.refund : refundableOf(order);
  const online = order.paymentMethod === 'razorpay';
  const payouts = usePayoutsEnabled();
  const dest = refundToText(order.refundTo);
  const autoCod = !online && !!payouts && !!order.refundTo?.method;

  const done = (o: any, msg: string) => {
    onDone(o);
    window.dispatchEvent(new Event(RETURNS_CHANGED));
    toast(msg);
  };

  const approve = async () => {
    const what = amount > 0 ? (online ? `refund ${money(amount)} from your Razorpay balance to the customer's original payment method` : autoCod ? `send ${money(amount)} from your RazorpayX balance to the customer's ${dest}` : `record a ${money(amount)} refund — pay the customer yourself${dest ? ` to ${dest}` : ''}`) : 'close the return';
    if (!window.confirm(`Approve the return for ${order.orderNumber}?\n\n${q ? `${quoteText(q)}\n\n` : ''}This will ${what}, add the items back to stock, book a Shiprocket return pickup and email the customer.${(online || autoCod) && amount > 0 ? '\n\nThis money transfer cannot be undone.' : ''}`)) return;
    setBusy('approve');
    try {
      const res = await aapi<any>(`/orders/${order._id}/return/approve`, { body: {} });
      const manual = res.order.paymentMethod === 'cod' && res.refunded > 0 && !res.order.payout?.id;
      const pick = res.pickup?.booked ? ` Pickup booked (AWB ${res.order.returnShipment?.awb}).` : ` Pickup NOT booked: ${res.pickup?.error || 'unknown error'} — use “Book return pickup” on the order.`;
      done(res.order, (manual ? `Return approved — now pay the customer ${money(res.refunded)} (Returns → Completed).` : res.refunded > 0 ? `Return approved — ${money(res.refunded)} refunded.` : 'Return approved.') + pick);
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
      {q && amount > 0 && <p className="mt-2 text-[12px] text-neutral-700">{quoteText(q)}</p>}
      {amount === 0 && <p className="mt-2 text-[12px] text-amber-700">{q?.paid ? 'Nothing to refund: the return pickup fee is more than the item price.' : `Nothing to refund: this order was never paid${order.paymentMethod === 'cod' ? ' (it was not delivered, so no cash was collected)' : ''}.`} Approving puts the items back in stock and books the return pickup.</p>}
      {!compact && amount > 0 && <p className="mt-2 text-[12px] text-neutral-500">{online ? 'Approve refunds from your Razorpay balance to the card / UPI the customer paid with, puts the items back in stock and emails the customer.' : autoCod ? `COD order: approve sends the money from your RazorpayX balance to the customer's ${dest}, restocks the items and emails the customer.` : `COD order: approve records the refund and restocks the items — pay the customer yourself${dest ? ` (${dest})` : ''}.${payouts === false ? ' Turn on RazorpayX payouts to send it automatically.' : ''}`}</p>}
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

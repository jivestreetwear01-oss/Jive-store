'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useStore } from '@/components/StoreProvider';
import { Spinner } from '@/components/Icons';
import { errorMessage } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { aapi, abtn, abtnGhost, ainput, money } from './ui';

/** COD refunds the store pays itself (no RazorpayX payout): show how much is owed and where to send it. */
export const needsManualRefund = (o: any) => o.paymentMethod === 'cod' && (o.refundedAmount || 0) > 0 && !o.payout?.id && !!o.refundTo?.method;

/** upi:// link that opens GPay / PhonePe / Paytm with the customer's UPI ID and the amount filled in. */
const upiLink = (o: any) =>
  `upi://pay?${new URLSearchParams({ pa: o.refundTo.upiId, pn: o.refundTo.accountName || o.shippingAddress?.fullName || 'Customer', am: Number(o.refundedAmount).toFixed(2), cu: 'INR', tn: `JIVE refund ${o.orderNumber}` }).toString()}`;

function Copy({ value, label }: { value: string; label: string }) {
  const { toast } = useStore();
  return (
    <button type="button" onClick={() => navigator.clipboard.writeText(value).then(() => toast(`${label} copied`), () => toast('Could not copy', 'error'))} className="ml-2 rounded border border-neutral-300 px-1.5 py-0.5 text-[11px] text-neutral-600 hover:bg-neutral-100">
      Copy
    </button>
  );
}

export default function ManualRefund({ order, onDone }: { order: any; onDone: (o: any) => void }) {
  const { toast } = useStore();
  const [qr, setQr] = useState('');
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const t = order.refundTo || {};
  const sent = order.manualRefund?.sentAt;

  useEffect(() => {
    if (t.method !== 'upi' || sent) return;
    QRCode.toDataURL(upiLink(order), { margin: 1, width: 200 }).then(setQr).catch(() => setQr(''));
  }, [order, t.method, sent]);

  const markSent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await aapi<any>(`/orders/${order._id}/refund/sent`, { body: { reference: ref.trim() } });
      onDone(res.order);
      toast('Marked as sent — customer emailed');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy(false);
  };

  if (!needsManualRefund(order)) return null;

  if (sent) {
    return <p className="rounded-md bg-green-50 px-3 py-2 text-[13px] text-green-800">Refund of {money(order.refundedAmount)} sent to the customer on {formatDate(sent, true)}{order.manualRefund.reference ? ` · Ref ${order.manualRefund.reference}` : ''}.</p>;
  }

  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-[13px]">
      <p className="font-semibold text-amber-900">Pay the customer {money(order.refundedAmount)}{order.refundDueBy ? ` by ${formatDate(order.refundDueBy)}` : ''}</p>
      {t.method === 'upi' ? (
        <div className="mt-3 flex flex-wrap items-start gap-4">
          <div className="space-y-2">
            <p>UPI ID: <span className="font-mono">{t.upiId}</span><Copy value={t.upiId} label="UPI ID" /></p>
            <a href={upiLink(order)} className={abtn}>Pay {money(order.refundedAmount)} with UPI app</a>
            <p className="max-w-xs text-[12px] text-neutral-600">On your phone this opens GPay / PhonePe / Paytm with the UPI ID and amount filled in — just enter your UPI PIN. If one app refuses, try another or copy the UPI ID.</p>
          </div>
          {qr && (
            <div className="hidden text-center sm:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt={`UPI QR code to pay ${money(order.refundedAmount)}`} width={140} height={140} className="rounded bg-white p-1" />
              <p className="mt-1 text-[11px] text-neutral-600">On a computer: scan with your phone</p>
            </div>
          )}
        </div>
      ) : (
        <dl className="mt-3 space-y-1">
          <div>Account holder: <strong>{t.accountName}</strong><Copy value={t.accountName} label="Name" /></div>
          <div>Account number: <span className="font-mono">{t.accountNumber}</span><Copy value={t.accountNumber} label="Account number" /></div>
          <div>IFSC: <span className="font-mono">{t.ifsc}</span><Copy value={t.ifsc} label="IFSC" /></div>
          <p className="pt-1 text-[12px] text-neutral-600">Send it from your banking app by IMPS / NEFT, or add it as a payee in GPay / PhonePe (Pay to bank account).</p>
        </dl>
      )}
      <form onSubmit={markSent} className="mt-4 flex flex-wrap items-end gap-2 border-t border-amber-200 pt-3">
        <label className="min-w-[200px] flex-1">
          <span className="mb-1 block text-[12px] text-neutral-600">After paying: transaction / UTR number (optional)</span>
          <input className={ainput} maxLength={40} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. 4321 0987 6543" />
        </label>
        <button type="submit" disabled={busy} className={abtnGhost}>{busy ? <Spinner className="h-4 w-4" /> : 'Mark refund as sent'}</button>
      </form>
    </div>
  );
}

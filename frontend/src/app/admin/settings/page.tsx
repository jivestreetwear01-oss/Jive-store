'use client';

import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { useAdmin } from '@/components/admin/AdminShell';
import { aapi, abtn, abtnDanger, ainput, Card, ErrorNote, Field, Loading, PageHeader, Toggle, useLoad } from '@/components/admin/ui';
import { Spinner } from '@/components/Icons';
import { errorMessage } from '@/lib/api';

function SaveBar({ busy, error, label = 'Save' }: { busy: boolean; error: string; label?: string }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <button type="submit" disabled={busy} className={abtn}>{busy ? <Spinner className="h-4 w-4" /> : label}</button>
      {error && <span className="text-[13px] text-red-700" role="alert">{error}</span>}
    </div>
  );
}

/** One settings section = one form that saves only its own part of the settings document. */
function Section({ title, section, initial, readOnly, children }: { title: string; section: string; initial: any; readOnly?: boolean; children: (v: any, set: (k: string, x: any) => void) => React.ReactNode }) {
  const { toast } = useStore();
  const [v, setV] = useState<any>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, x: any) => setV((cur: any) => ({ ...cur, [k]: x }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await aapi('/settings', { method: 'PUT', body: { [section]: v } });
      toast(`${title} saved`);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <Card title={title}>
      <form onSubmit={save}>
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">{children(v, set)}</fieldset>
        {readOnly ? <p className="mt-4 text-[12px] text-neutral-500">Only a super admin can change these settings.</p> : <SaveBar busy={busy} error={error} />}
      </form>
    </Card>
  );
}

const num = (set: (k: string, x: any) => void, k: string) => (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value === '' ? '' : Number(e.target.value));

function Account() {
  const { admin, setAdmin } = useAdmin();
  const { toast } = useStore();
  const [profile, setProfile] = useState({ name: admin?.name || '', email: admin?.email || '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState({ profile: '', pw: '' });

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('profile');
    setError((x) => ({ ...x, profile: '' }));
    try {
      const res = await aapi('/auth/profile', { method: 'PATCH', body: profile });
      setAdmin(res.admin);
      toast('Profile saved');
    } catch (err) {
      setError((x) => ({ ...x, profile: errorMessage(err) }));
    }
    setBusy('');
  };
  const savePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('pw');
    setError((x) => ({ ...x, pw: '' }));
    try {
      await aapi('/auth/password', { body: pw });
      setPw({ currentPassword: '', newPassword: '' });
      toast('Password updated');
    } catch (err) {
      setError((x) => ({ ...x, pw: errorMessage(err) }));
    }
    setBusy('');
  };

  return (
    <>
      <Card title="Admin profile">
        <form onSubmit={saveProfile}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name"><input required className={ainput} value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></Field>
            <Field label="Sign-in email"><input type="email" required className={ainput} value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></Field>
          </div>
          <SaveBar busy={busy === 'profile'} error={error.profile} />
        </form>
      </Card>
      <Card title="Password">
        <form onSubmit={savePw}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Current password"><input type="password" required autoComplete="current-password" className={ainput} value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
            <Field label="New password" help="At least 10 characters."><input type="password" required minLength={10} autoComplete="new-password" className={ainput} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
          </div>
          <SaveBar busy={busy === 'pw'} error={error.pw} label="Update password" />
        </form>
      </Card>
    </>
  );
}

function Team() {
  const { admin } = useAdmin();
  const { toast } = useStore();
  const { data, reload } = useLoad<any>(admin?.role === 'superadmin' ? '/team' : null);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'manager' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (admin?.role !== 'superadmin') return null;

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await aapi('/team', { body: form });
      setForm({ name: '', email: '', password: '', role: 'manager' });
      toast('Admin added');
      reload();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };
  const remove = async (a: any) => {
    if (!window.confirm(`Remove ${a.name}'s admin access?`)) return;
    try {
      await aapi(`/team/${a.id}`, { method: 'DELETE' });
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <Card title="Team & roles">
      <p className="mb-4 text-[13px] text-neutral-500">Managers can run the catalogue, orders and content. Only super admins can change payment, tax and shipping settings or manage the team.</p>
      <ul className="mb-5 divide-y divide-neutral-100 text-[13px]">
        {(data?.items || []).map((a: any) => (
          <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
            <span><strong>{a.name}</strong> · {a.email} · <span className="capitalize text-neutral-500">{a.role}</span></span>
            {a.id !== admin.id && <button onClick={() => remove(a)} className={`${abtnDanger} h-8 px-3`}>Remove</button>}
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="grid gap-4 sm:grid-cols-2">
        <Field label="Name"><input required className={ainput} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Email"><input type="email" required className={ainput} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Temporary password" help="At least 10 characters."><input type="text" required minLength={10} className={ainput} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <Field label="Role"><select className={ainput} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="manager">Manager</option><option value="superadmin">Super admin</option></select></Field>
        <div className="sm:col-span-2"><SaveBar busy={busy} error={error} label="Add admin" /></div>
      </form>
    </Card>
  );
}

export default function AdminSettingsPage() {
  const { admin } = useAdmin();
  const { data, error, loading } = useLoad<any>('/settings');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (data) setReady(true);
  }, [data]);

  if (loading && !ready) return <Loading />;
  if (error && !data) return <ErrorNote message={error} />;
  const s = data.settings;
  const ro = admin?.role !== 'superadmin';
  const integ = data.integrations;
  const INTEGRATIONS: [string, boolean, string][] = [
    ['Razorpay payments', integ.razorpay, 'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET'],
    ['Razorpay webhook', integ.razorpayWebhook, 'RAZORPAY_WEBHOOK_SECRET'],
    ['Cloudinary uploads', integ.cloudinary, 'CLOUDINARY_CLOUD_NAME, _API_KEY, _API_SECRET'],
    ['Email (SMTP)', integ.smtp, 'SMTP_HOST, SMTP_USER, SMTP_PASS'],
    ['Google sign-in', integ.google, 'GOOGLE_CLIENT_ID'],
    ['Mobile number codes', !!integ.phoneOtp, 'FAST2SMS_API_KEY, FAST2SMS_OTP_ID'],
  ];

  return (
    <>
      <PageHeader title="Settings" subtitle="Payments, shipping, tax, store details and your admin account." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Payment settings" section="payment" initial={s.payment} readOnly={ro}>
          {(v, set) => (
            <>
              <div className="space-y-3 sm:col-span-2">
                <Toggle checked={v.razorpayEnabled} onChange={(x) => set('razorpayEnabled', x)} label="Accept online payments (UPI, cards, net banking via Razorpay)" />
                <Toggle checked={v.codEnabled} onChange={(x) => set('codEnabled', x)} label="Accept Cash on Delivery" />
              </div>
              <Field label="Prepaid discount (%)" help="Extra discount for paying online. 0 to turn off."><input type="number" min={0} max={50} className={ainput} value={v.prepaidDiscountPercent} onChange={num(set, 'prepaidDiscountPercent')} /></Field>
              <Field label="COD handling fee (₹)"><input type="number" min={0} className={ainput} value={v.codFee} onChange={num(set, 'codFee')} /></Field>
              <Field label="Maximum COD order value (₹)" help="0 = no limit."><input type="number" min={0} className={ainput} value={v.codMaxOrder} onChange={num(set, 'codMaxOrder')} /></Field>
            </>
          )}
        </Section>

        <Section title="Shipping settings" section="shipping" initial={s.shipping} readOnly={ro}>
          {(v, set) => (
            <>
              <Field label="Flat shipping fee (₹)"><input type="number" min={0} className={ainput} value={v.flatRate} onChange={num(set, 'flatRate')} /></Field>
              <Field label="Free shipping above (₹)" help="0 = never free."><input type="number" min={0} className={ainput} value={v.freeAbove} onChange={num(set, 'freeAbove')} /></Field>
              <Field label="Return pickup fee (₹)" help="Deducted from the item refund when a return is approved. Shipping charges are never refunded."><input type="number" min={0} className={ainput} value={v.returnFee ?? 0} onChange={num(set, 'returnFee')} /></Field>
              <Field label="Estimated delivery time" className="sm:col-span-2"><input className={ainput} value={v.estimatedDays} onChange={(e) => set('estimatedDays', e.target.value)} placeholder="4–7 business days" /></Field>
            </>
          )}
        </Section>

        <Section title="Tax settings (GST)" section="tax" initial={s.tax} readOnly={ro}>
          {(v, set) => (
            <>
              <Field label="GST rate (%)" help="Confirm the correct rate for your products with your accountant."><input type="number" min={0} max={40} step="0.1" className={ainput} value={v.rate} onChange={num(set, 'rate')} /></Field>
              <div className="flex items-center"><Toggle checked={v.inclusive} onChange={(x) => set('inclusive', x)} label="Product prices already include GST" /></div>
              <p className="text-[12px] text-neutral-500 sm:col-span-2">When prices include GST, the tax is shown as a breakdown on the order and invoice. When they do not, GST is added on top at checkout.</p>
            </>
          )}
        </Section>

        <Section title="Store details" section="store" initial={s.store}>
          {(v, set) => (
            <>
              <Field label="Store name"><input className={ainput} value={v.name} onChange={(e) => set('name', e.target.value)} /></Field>
              <Field label="Support email"><input type="email" className={ainput} value={v.email} onChange={(e) => set('email', e.target.value)} /></Field>
              <Field label="Support phone"><input className={ainput} value={v.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
              <Field label="GSTIN" help="Printed on invoices."><input className={ainput} value={v.gstin} onChange={(e) => set('gstin', e.target.value.toUpperCase())} /></Field>
              <Field label="Registered address" className="sm:col-span-2"><textarea rows={2} className={`${ainput} h-auto py-2`} value={v.address} onChange={(e) => set('address', e.target.value)} /></Field>
              <Field label="Instagram URL" className="sm:col-span-2"><input type="url" className={ainput} value={v.instagram} onChange={(e) => set('instagram', e.target.value)} placeholder="https://instagram.com/yourbrand" /></Field>
            </>
          )}
        </Section>

        <Account />
        <Team />

        <Card title="Integrations" className="xl:col-span-2">
          <p className="mb-4 text-[13px] text-neutral-500">API keys are secrets, so they live in the server’s environment file (backend/.env) and are never shown or stored here. This list only tells you what is connected.</p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {INTEGRATIONS.map(([name, on, keys]) => (
              <li key={name} className="rounded-md border border-neutral-200 p-3">
                <p className="flex items-center gap-2 text-[13px] font-medium"><span className={`h-2 w-2 rounded-full ${on ? 'bg-emerald-500' : 'bg-red-500'}`} />{name}<span className="font-normal text-neutral-500">{on ? 'Connected' : 'Not configured'}</span></p>
                {!on && <p className="mt-1 font-mono text-[11px] text-neutral-500">Set {keys}</p>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

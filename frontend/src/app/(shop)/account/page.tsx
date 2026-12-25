'use client';

import { useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import AddressFields, { EMPTY_ADDRESS, validateAddress } from '@/components/AddressForm';
import { FormError } from '@/components/auth';
import { Spinner } from '@/components/Icons';
import { api, errorMessage } from '@/lib/api';
import type { Address } from '@/lib/types';

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border border-fog p-5 md:p-8">
      <h2 className="mb-6 text-[13px] font-semibold uppercase tracking-label">{title}</h2>
      {children}
    </section>
  );
}

function Profile() {
  const { user, setUser, toast } = useStore();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api('/users/me', { method: 'PATCH', body: { name: name.trim(), phone: phone.trim() } });
      setUser(res.user);
      toast('Profile updated');
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <Card title="Profile">
      <form onSubmit={save} className="grid gap-5 sm:grid-cols-2">
        <div><label htmlFor="pf-name" className="label">Full name</label><input id="pf-name" required minLength={2} className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
        <div><label htmlFor="pf-phone" className="label">Mobile number</label><input id="pf-phone" inputMode="numeric" maxLength={10} className="input" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} autoComplete="tel-national" /></div>
        <div className="sm:col-span-2"><label htmlFor="pf-email" className="label">Email</label><input id="pf-email" className="input" value={user?.email || ''} disabled /></div>
        <div className="space-y-4 sm:col-span-2"><FormError message={error} /><button type="submit" disabled={busy} className="btn">{busy ? <Spinner /> : 'Save changes'}</button></div>
      </form>
    </Card>
  );
}

function Addresses() {
  const { toast } = useStore();
  const [list, setList] = useState<Address[] | null>(null);
  const [editing, setEditing] = useState<Address | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof Address, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = () => api('/users/me/addresses').then((r) => setList(r.addresses)).catch((e) => setError(errorMessage(e)));
  useEffect(() => {
    load();
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const errs = validateAddress(editing);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError('');
    const body = { fullName: editing.fullName.trim(), phone: editing.phone.trim(), line1: editing.line1.trim(), line2: (editing.line2 || '').trim(), city: editing.city.trim(), state: editing.state, pincode: editing.pincode.trim(), isDefault: !!editing.isDefault };
    try {
      if (editing._id) await api(`/users/me/addresses/${editing._id}`, { method: 'PUT', body });
      else await api('/users/me/addresses', { body });
      await load();
      setEditing(null);
      toast('Address saved');
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  const remove = async (a: Address) => {
    if (!window.confirm('Remove this address?')) return;
    try {
      await api(`/users/me/addresses/${a._id}`, { method: 'DELETE' });
      await load();
      toast('Address removed');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <Card title="Saved addresses">
      {list === null ? (
        <div className="skeleton h-24" />
      ) : editing ? (
        <form onSubmit={save} className="space-y-5">
          <AddressFields value={editing} onChange={setEditing} errors={errors} idPrefix="acc" />
          <label className="flex cursor-pointer items-center gap-3 text-[14px]"><input type="checkbox" checked={!!editing.isDefault} onChange={(e) => setEditing({ ...editing, isDefault: e.target.checked })} className="h-4 w-4 accent-black" /> Make this my default address</label>
          <FormError message={error} />
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className="btn">{busy ? <Spinner /> : 'Save address'}</button>
            <button type="button" onClick={() => { setEditing(null); setErrors({}); }} className="btn-outline">Cancel</button>
          </div>
        </form>
      ) : (
        <>
          {list.length === 0 && <p className="mb-5 text-[14px] text-graphite">You have no saved addresses yet.</p>}
          <ul className="grid gap-4 sm:grid-cols-2">
            {list.map((a) => (
              <li key={a._id} className="border border-fog p-4 text-[14px] leading-6">
                <p className="font-semibold">{a.fullName}{a.isDefault && <span className="ml-2 bg-mist px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">Default</span>}</p>
                <p className="text-graphite">{a.line1}{a.line2 ? `, ${a.line2}` : ''}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</p>
                <p className="mt-3 flex gap-4 text-[12px] font-semibold uppercase tracking-wider">
                  <button onClick={() => setEditing(a)} className="underline underline-offset-4">Edit</button>
                  <button onClick={() => remove(a)} className="text-ash underline underline-offset-4 hover:text-red-700">Remove</button>
                </p>
              </li>
            ))}
          </ul>
          <button onClick={() => setEditing({ ...EMPTY_ADDRESS })} className="btn-outline mt-6">Add new address</button>
          <FormError message={error} />
        </>
      )}
    </Card>
  );
}

function Password() {
  const { toast } = useStore();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/users/me/password', { body: { currentPassword, newPassword } });
      setCurrent('');
      setNew('');
      toast('Password updated');
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  return (
    <Card title="Change password">
      <form onSubmit={save} className="grid gap-5 sm:grid-cols-2">
        <div><label htmlFor="pw-cur" className="label">Current password</label><input id="pw-cur" type="password" autoComplete="current-password" className="input" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} /><p className="mt-1.5 text-[12px] text-ash">Leave empty if you signed up with Google.</p></div>
        <div><label htmlFor="pw-new" className="label">New password</label><input id="pw-new" type="password" required minLength={8} autoComplete="new-password" className="input" value={newPassword} onChange={(e) => setNew(e.target.value)} /><p className="mt-1.5 text-[12px] text-ash">8+ characters, with a letter and a number.</p></div>
        <div className="space-y-4 sm:col-span-2"><FormError message={error} /><button type="submit" disabled={busy} className="btn">{busy ? <Spinner /> : 'Update password'}</button></div>
      </form>
    </Card>
  );
}

export default function AccountPage() {
  const { user } = useStore();
  return (
    <div className="space-y-8">
      <Profile />
      <Addresses />
      {/* Mobile-number accounts sign in with a code, so they have no password to change. */}
      {user?.emailLogin !== false && <Password />}
    </div>
  );
}

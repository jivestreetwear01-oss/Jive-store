'use client';

import { useState } from 'react';
import { useStore } from './StoreProvider';
import { FormError, SubmitButton } from './auth';
import { CheckIcon } from './Icons';
import { api, errorMessage } from '@/lib/api';

const TOPICS = ['Order status', 'Return or exchange', 'Sizing help', 'Payment issue', 'Collaboration', 'Something else'];

export default function ContactForm() {
  const { user } = useStore();
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: TOPICS[0], message: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api('/storefront/contact', { body: { ...form, name: form.name || user?.name || '', email: form.email || user?.email || '' } });
      setSent(res.message);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  if (sent) {
    return (
      <div className="border border-fog p-8 md:p-12" role="status">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-white"><CheckIcon /></span>
        <h2 className="display mt-6 text-4xl">Message sent</h2>
        <p className="mt-3 text-[15px] leading-7 text-graphite">{sent}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
      <div><label htmlFor="c-name" className="label">Name</label><input id="c-name" required minLength={2} autoComplete="name" className="input" value={form.name || user?.name || ''} onChange={set('name')} /></div>
      <div><label htmlFor="c-email" className="label">Email</label><input id="c-email" type="email" required autoComplete="email" className="input" value={form.email || user?.email || ''} onChange={set('email')} /></div>
      <div><label htmlFor="c-phone" className="label">Phone (optional)</label><input id="c-phone" inputMode="tel" autoComplete="tel" maxLength={20} className="input" value={form.phone} onChange={set('phone')} /></div>
      <div><label htmlFor="c-subject" className="label">Topic</label><select id="c-subject" className="input" value={form.subject} onChange={set('subject')}>{TOPICS.map((t) => (<option key={t}>{t}</option>))}</select></div>
      <div className="sm:col-span-2"><label htmlFor="c-message" className="label">Message</label><textarea id="c-message" required minLength={10} maxLength={4000} rows={6} className="input" value={form.message} onChange={set('message')} placeholder="Include your order number if this is about an order." /></div>
      <div className="space-y-4 sm:col-span-2"><FormError message={error} /><div className="sm:max-w-xs"><SubmitButton busy={busy}>Send message</SubmitButton></div></div>
    </form>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAdmin } from '@/components/admin/AdminShell';
import { aapi, abtn, ainput, ErrorNote, Field } from '@/components/admin/ui';
import { Spinner } from '@/components/Icons';
import { ADMIN_TOKEN_KEY, errorMessage } from '@/lib/api';

export default function AdminLoginPage() {
  const router = useRouter();
  const { setAdmin } = useAdmin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (window.localStorage.getItem(ADMIN_TOKEN_KEY)) aapi('/auth/me').then(() => router.replace('/admin')).catch(() => {});
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await aapi('/auth/login', { body: { email, password } });
      window.localStorage.setItem(ADMIN_TOKEN_KEY, res.token);
      setAdmin(res.admin);
      router.replace('/admin');
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-lg border border-neutral-200 bg-white p-8 shadow-sm">
        <div className="text-center">
          <p className="font-display text-4xl tracking-[0.14em]">JIVE</p>
          <h1 className="mt-2 text-[13px] font-medium uppercase tracking-widest text-neutral-500">Admin sign in</h1>
        </div>
        <Field label="Email"><input type="email" required autoComplete="username" className={ainput} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input type="password" required autoComplete="current-password" className={ainput} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <ErrorNote message={error} />
        <button type="submit" disabled={busy} className={`${abtn} h-10 w-full`}>{busy ? <Spinner className="h-4 w-4" /> : 'Sign in'}</button>
        <p className="text-center text-[12px] text-neutral-500">Authorised staff only. All sign-ins are rate-limited.</p>
      </form>
    </div>
  );
}

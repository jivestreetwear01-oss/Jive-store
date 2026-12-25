'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { AuthOptions, AuthShell, FormError, OtpStep, safeNext, SubmitButton } from '@/components/auth';
import { api, ApiError, errorMessage } from '@/lib/api';

function Login() {
  const { user, authReady, login, toast } = useStore();
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verify, setVerify] = useState(false);

  useEffect(() => {
    if (authReady && user) router.replace(next);
  }, [authReady, user, next, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api('/auth/login', { body: { email, password } });
      await login(res.token, res.user);
      toast(`Welcome back, ${res.user.name.split(' ')[0]}`);
      router.replace(next);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'UNVERIFIED') setVerify(true);
      else setError(errorMessage(err));
      setBusy(false);
    }
  };

  const verifyOtp = async (otp: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await api('/auth/verify-otp', { body: { email, otp } });
      await login(res.token, res.user);
      router.replace(next);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  if (verify) {
    return (
      <AuthShell eyebrow="One more step" title="Verify your email">
        <OtpStep email={email} purpose="verify" onVerify={verifyOtp} busy={busy} error={error} />
      </AuthShell>
    );
  }

  return (
    <AuthShell eyebrow="Account" title="Sign in" intro="Welcome back. Sign in to track orders and check out faster." footer={<>New to JIVE? <Link href={`/register?next=${encodeURIComponent(next)}`} className="font-semibold text-ink underline underline-offset-4">Create an account</Link></>}>
      <AuthOptions onDone={(isNew) => { toast(isNew ? 'Welcome to JIVE' : 'You are signed in'); router.replace(next); }} onError={setError}>
      <form onSubmit={submit} className="space-y-5">
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" type="email" required autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor="password" className="label !mb-0">Password</label>
            <Link href="/forgot-password" className="text-[12px] underline underline-offset-4">Forgot password?</Link>
          </div>
          <div className="relative">
            <input id="password" type={show ? 'text' : 'password'} required autoComplete="current-password" className="input pr-16" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold uppercase tracking-wider text-ash">{show ? 'Hide' : 'Show'}</button>
          </div>
        </div>
        <FormError message={error} />
        <SubmitButton busy={busy}>Sign in</SubmitButton>
      </form>
      </AuthOptions>
      <p className="mt-6 text-center text-[13px] text-ash">Store owner? <Link href="/admin/login" rel="nofollow" prefetch={false} className="font-semibold text-ink underline underline-offset-4">Admin sign in</Link></p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return <Suspense fallback={<div className="min-h-[80vh]" />}><Login /></Suspense>;
}

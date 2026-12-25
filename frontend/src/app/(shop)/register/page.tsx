'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { AuthOptions, AuthShell, FormError, OtpStep, safeNext, SubmitButton } from '@/components/auth';
import { api, errorMessage } from '@/lib/api';

function Register() {
  const { user, authReady, login, toast } = useStore();
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (authReady && user) router.replace(next);
  }, [authReady, user, next, router]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const passwordOk = form.password.length >= 8 && /[A-Za-z]/.test(form.password) && /\d/.test(form.password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordOk) return setError('Use at least 8 characters with a letter and a number.');
    setBusy(true);
    setError('');
    try {
      await api('/auth/register', { body: { ...form, email: form.email.trim(), name: form.name.trim() } });
      setStep('otp');
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  const verifyOtp = async (otp: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await api('/auth/verify-otp', { body: { email: form.email.trim(), otp } });
      await login(res.token, res.user);
      toast('Welcome to JIVE');
      router.replace(next);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  if (step === 'otp') {
    return (
      <AuthShell eyebrow="Almost there" title="Verify your email" footer={<button onClick={() => { setStep('form'); setError(''); }} className="underline underline-offset-4">Use a different email</button>}>
        <OtpStep email={form.email.trim()} purpose="verify" onVerify={verifyOtp} busy={busy} error={error} />
      </AuthShell>
    );
  }

  return (
    <AuthShell eyebrow="Join JIVE" title="Create account" intro="Early access to drops, faster checkout and order tracking." footer={<>Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-ink underline underline-offset-4">Sign in</Link></>}>
      <AuthOptions onDone={(isNew) => { toast(isNew === false ? 'Welcome back' : 'Welcome to JIVE'); router.replace(next); }} onError={setError}>
      <form onSubmit={submit} className="space-y-5">
        <div><label htmlFor="name" className="label">Full name</label><input id="name" required minLength={2} maxLength={80} autoComplete="name" className="input" value={form.name} onChange={set('name')} /></div>
        <div><label htmlFor="email" className="label">Email</label><input id="email" type="email" required autoComplete="email" className="input" value={form.email} onChange={set('email')} /></div>
        <div><label htmlFor="phone" className="label">Mobile number (optional)</label><input id="phone" inputMode="numeric" maxLength={10} pattern="[6-9]\d{9}" title="10-digit Indian mobile number" autoComplete="tel-national" className="input" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/\D/g, '') }))} /></div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className="input" value={form.password} onChange={set('password')} aria-describedby="pw-hint" />
          <p id="pw-hint" className={`mt-1.5 text-[12px] ${form.password && !passwordOk ? 'text-red-700' : 'text-ash'}`}>At least 8 characters, with a letter and a number.</p>
        </div>
        <FormError message={error} />
        <SubmitButton busy={busy}>Create account</SubmitButton>
      </form>
      </AuthOptions>
      <p className="mt-6 text-center text-[12px] leading-5 text-ash">By creating an account you agree to our <Link href="/policies/terms" className="underline">Terms</Link> and <Link href="/policies/privacy" className="underline">Privacy Policy</Link>.</p>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return <Suspense fallback={<div className="min-h-[80vh]" />}><Register /></Suspense>;
}

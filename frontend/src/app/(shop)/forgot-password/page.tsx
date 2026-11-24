'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useStore } from '@/components/StoreProvider';
import { AuthShell, FormError, SubmitButton } from '@/components/auth';
import { api, errorMessage } from '@/lib/api';

export default function ForgotPasswordPage() {
  const { login, toast } = useStore();
  const router = useRouter();
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const requestCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/forgot-password', { body: { email: email.trim() } });
      setStep('reset');
      setNote('If an account exists for this email, a 6-digit code has been sent.');
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return setError('Use at least 8 characters with a letter and a number.');
    setBusy(true);
    setError('');
    try {
      const res = await api('/auth/reset-password', { body: { email: email.trim(), otp, password } });
      await login(res.token, res.user);
      toast('Password updated — you are signed in');
      router.replace('/account');
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const footer = <>Remembered it? <Link href="/login" className="font-semibold text-ink underline underline-offset-4">Back to sign in</Link></>;

  if (step === 'email') {
    return (
      <AuthShell eyebrow="Account" title="Forgot password" intro="Enter your email and we will send you a code to reset your password." footer={footer}>
        <form onSubmit={requestCode} className="space-y-5">
          <div><label htmlFor="email" className="label">Email</label><input id="email" type="email" required autoComplete="email" autoFocus className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <FormError message={error} />
          <SubmitButton busy={busy}>Send reset code</SubmitButton>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell eyebrow="Account" title="Reset password" footer={footer}>
      <form onSubmit={reset} className="space-y-5">
        {note && <p className="bg-bone px-4 py-3 text-[13px] text-graphite" role="status">{note}</p>}
        <div>
          <label htmlFor="otp" className="label">6-digit code</label>
          <input id="otp" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} pattern="\d{6}" className="input h-14 text-center text-2xl tracking-[0.5em]" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} />
        </div>
        <div>
          <label htmlFor="new-password" className="label">New password</label>
          <input id="new-password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="mt-1.5 text-[12px] text-ash">At least 8 characters, with a letter and a number.</p>
        </div>
        <FormError message={error} />
        <SubmitButton busy={busy}>Reset password</SubmitButton>
        <p className="text-center text-[13px]"><button type="button" onClick={() => requestCode()} disabled={busy} className="underline underline-offset-4">Send a new code</button></p>
      </form>
    </AuthShell>
  );
}

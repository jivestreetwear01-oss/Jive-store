'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useStore } from './StoreProvider';
import { Spinner } from './Icons';
import { api, errorMessage } from '@/lib/api';

/** Only allow same-site redirects after sign-in. */
export const safeNext = (next: string | null) => (next && next.startsWith('/') && !next.startsWith('//') ? next : '/account');

export function AuthShell({ eyebrow, title, intro, children, footer }: { eyebrow: string; title: string; intro?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section className="grid min-h-[80vh] lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <div className="absolute inset-0 flex flex-col justify-between p-14 text-white">
          <Link href="/" className="font-display text-4xl tracking-[0.12em]">JIVE</Link>
          <div>
            <p className="display text-[9vw] leading-[0.85] text-white/10" aria-hidden>BUILT<br />HEAVY.<br />WORN<br />LOOSE.</p>
            <p className="mt-8 max-w-sm text-[14px] leading-6 text-white/60">Members get early access to drops, faster checkout, order tracking and a saved wishlist.</p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center px-5 py-14 md:py-20">
        <div className="w-full max-w-md">
          <p className="eyebrow mb-3">{eyebrow}</p>
          <h1 className="display text-5xl md:text-6xl">{title}</h1>
          {intro && <p className="mt-4 text-[15px] leading-7 text-graphite">{intro}</p>}
          <div className="mt-9">{children}</div>
          {footer && <div className="mt-8 border-t border-fog pt-6 text-[14px] text-graphite">{footer}</div>}
        </div>
      </div>
    </section>
  );
}

export const FormError = ({ message }: { message: string }) => (message ? <p className="border border-red-700 bg-red-50 px-4 py-3 text-[13px] text-red-800" role="alert">{message}</p> : null);

export function SubmitButton({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return <button type="submit" disabled={busy} className="btn w-full">{busy ? <Spinner /> : children}</button>;
}

/** Six-digit code entry with resend cooldown. Calls onVerify(code). */
export function OtpStep({ email, purpose, onVerify, busy, error }: { email: string; purpose: 'verify' | 'reset'; onVerify: (otp: string) => void; busy: boolean; error: string }) {
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(30);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const resend = async () => {
    setNote('');
    try {
      await api('/auth/resend-otp', { body: { email, purpose } });
      setNote('A new code is on its way.');
      setCooldown(30);
    } catch (err) {
      setNote(errorMessage(err));
    }
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (otp.length === 6) onVerify(otp);
      }}
    >
      <p className="text-[14px] leading-6 text-graphite">Enter the 6-digit code we sent to <strong className="text-ink">{email}</strong>. It expires in 10 minutes.</p>
      <div>
        <label htmlFor="otp" className="label">Verification code</label>
        <input id="otp" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} pattern="\d{6}" required value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} className="input h-14 text-center text-2xl tracking-[0.5em]" placeholder="••••••" />
      </div>
      <FormError message={error} />
      <SubmitButton busy={busy}>Verify</SubmitButton>
      <p className="text-center text-[13px] text-graphite" role="status">
        {note && <span className="mb-2 block">{note}</span>}
        {cooldown > 0 ? `Resend code in ${cooldown}s` : <button type="button" onClick={resend} className="underline underline-offset-4">Resend code</button>}
      </p>
    </form>
  );
}

declare global {
  interface Window { google?: any }
}

/** Google Identity Services button. Hidden when NEXT_PUBLIC_GOOGLE_CLIENT_ID is not set. */
export function GoogleButton({ onDone, onError }: { onDone: () => void; onError: (m: string) => void }) {
  const { login } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const handlers = useRef({ onDone, onError, login });
  handlers.current = { onDone, onError, login };

  useEffect(() => {
    if (!clientId) return;
    const init = () => {
      if (!window.google || !ref.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (resp: { credential: string }) => {
          try {
            const { token, user } = await api('/auth/google', { body: { credential: resp.credential } });
            await handlers.current.login(token, user);
            handlers.current.onDone();
          } catch (err) {
            handlers.current.onError(errorMessage(err));
          }
        },
      });
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', width: Math.min(400, ref.current.offsetWidth || 400) });
    };
    if (window.google) return init();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = init;
    document.head.appendChild(s);
  }, [clientId]);

  if (!clientId) return null;
  return (
    <>
      <div className="my-7 flex items-center gap-4 text-[11px] uppercase tracking-label text-ash"><span className="h-px flex-1 bg-fog" />or<span className="h-px flex-1 bg-fog" /></div>
      <div ref={ref} className="flex min-h-[44px] justify-center" />
    </>
  );
}

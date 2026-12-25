'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useStore } from './StoreProvider';
import { Spinner } from './Icons';
import { api, ApiError, errorMessage } from '@/lib/api';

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

/** Six-digit code entry with resend cooldown. Calls onVerify(code). `onResend` replaces the email resend (mobile codes). */
export function OtpStep({ email, purpose, onVerify, onResend, busy, error }: { email: string; purpose: 'verify' | 'reset'; onVerify: (otp: string) => void; onResend?: () => Promise<unknown>; busy: boolean; error: string }) {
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
      if (onResend) await onResend();
      else await api('/auth/resend-otp', { body: { email, purpose } });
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

type Methods = { phone: boolean; googleClientId: string | null };
let methodsRequest: Promise<Methods> | null = null;

/** Extra sign-in options the store has keys for (set on the API). Email always works, so a failure just hides the others. */
export function useAuthMethods(): Methods {
  const [m, setM] = useState<Methods>({ phone: false, googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || null });
  useEffect(() => {
    let on = true;
    methodsRequest = methodsRequest || api<Methods>('/auth/methods');
    methodsRequest
      .then((r) => on && setM((old) => ({ phone: !!r.phone, googleClientId: r.googleClientId || old.googleClientId })))
      .catch(() => { methodsRequest = null; });
    return () => { on = false; };
  }, []);
  return m;
}

/**
 * Sign in or sign up with a mobile number: number, then code, then (new customers only) name and email.
 * One flow for both pages, so nobody has to know whether they already have an account.
 */
export function PhoneAuth({ onDone }: { onDone: (isNew: boolean) => void }) {
  const { login } = useStore();
  const [step, setStep] = useState<'phone' | 'code' | 'details'>('phone');
  const [phone, setPhone] = useState('');
  const [ticket, setTicket] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TICKET') setStep('phone');
      setError(errorMessage(err));
    }
    setBusy(false);
  };
  const send = () => api('/auth/phone/send', { body: { phone } });
  const verify = (otp: string) =>
    run(async () => {
      const r = await api('/auth/phone/verify', { body: { phone, otp } });
      if (r.needsDetails) {
        setTicket(r.ticket);
        setStep('details');
        return;
      }
      await login(r.token, r.user);
      onDone(false);
    });

  if (step === 'code') {
    return (
      <>
        <OtpStep email={`+91 ${phone}`} purpose="verify" onVerify={verify} onResend={send} busy={busy} error={error} />
        <p className="mt-4 text-center text-[13px]"><button type="button" onClick={() => { setStep('phone'); setError(''); }} className="underline underline-offset-4">Use a different number</button></p>
      </>
    );
  }

  if (step === 'details') {
    return (
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const r = await api('/auth/phone/complete', { body: { ticket, name: name.trim(), email: email.trim() } });
            await login(r.token, r.user);
            onDone(true);
          });
        }}
      >
        <p className="text-[14px] leading-6 text-graphite">Your number is verified. Just two details to finish your account.</p>
        <div><label htmlFor="ph-name" className="label">Full name</label><input id="ph-name" required minLength={2} maxLength={80} autoFocus autoComplete="name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><label htmlFor="ph-email" className="label">Email for order updates</label><input id="ph-email" type="email" required autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <FormError message={error} />
        <SubmitButton busy={busy}>Create account</SubmitButton>
      </form>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await send();
          setStep('code');
        });
      }}
    >
      <div>
        <label htmlFor="ph-number" className="label">Mobile number</label>
        <div className="flex">
          <span className="flex items-center border border-r-0 border-line px-4 text-[15px] text-graphite" aria-hidden>+91</span>
          <input id="ph-number" type="tel" inputMode="numeric" required maxLength={10} pattern="[6-9][0-9]{9}" title="10-digit Indian mobile number" autoComplete="tel-national" className="input min-w-0 flex-1" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').replace(/^(?:91|0)(?=[6-9]\d{9}$)/, '').slice(0, 10))} />
        </div>
      </div>
      <FormError message={error} />
      <SubmitButton busy={busy}>Send code</SubmitButton>
    </form>
  );
}

/** Google on top, then Mobile / Email tabs. With no extra keys set up it shows only the email form (children). */
export function AuthOptions({ onDone, onError, children }: { onDone: (isNew?: boolean) => void; onError: (m: string) => void; children: React.ReactNode }) {
  const { phone, googleClientId } = useAuthMethods();
  const [picked, setPicked] = useState<'phone' | 'email' | null>(null);
  const tab = phone ? picked || 'phone' : 'email';
  return (
    <>
      {googleClientId && <GoogleButton clientId={googleClientId} onDone={() => onDone()} onError={onError} />}
      {phone && (
        <div role="tablist" aria-label="How to continue" className="mb-7 grid grid-cols-2 border border-line">
          {(['phone', 'email'] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setPicked(t)} className={`h-12 text-[12px] font-semibold uppercase tracking-wider transition-colors ${tab === t ? 'bg-ink text-white' : 'text-graphite hover:text-ink'}`}>{t === 'phone' ? 'Mobile number' : 'Email'}</button>
          ))}
        </div>
      )}
      {tab === 'phone' ? <PhoneAuth onDone={onDone} /> : children}
    </>
  );
}

/** Google Identity Services button. Not shown inside the JIVE phone app: Google refuses sign-in from in-app web views. */
export function GoogleButton({ clientId, onDone, onError }: { clientId: string; onDone: () => void; onError: (m: string) => void }) {
  const { login } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const [inApp, setInApp] = useState(false);
  const handlers = useRef({ onDone, onError, login });
  handlers.current = { onDone, onError, login };

  useEffect(() => {
    if (/JIVEApp\//.test(navigator.userAgent)) return setInApp(true);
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

  if (inApp) return null;
  return (
    <>
      <div ref={ref} className="flex min-h-[44px] justify-center" />
      <div className="my-7 flex items-center gap-4 text-[11px] uppercase tracking-label text-ash"><span className="h-px flex-1 bg-fog" />or<span className="h-px flex-1 bg-fog" /></div>
    </>
  );
}

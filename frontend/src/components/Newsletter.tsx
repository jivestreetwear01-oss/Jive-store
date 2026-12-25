'use client';

import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { ArrowIcon, Spinner } from './Icons';

export default function Newsletter({ dark = false }: { dark?: boolean }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'done' | 'error'; message?: string }>({ status: 'idle' });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState({ status: 'loading' });
    try {
      const res = await api('/storefront/newsletter', { body: { email } });
      setState({ status: 'done', message: res.message });
      setEmail('');
    } catch (err) {
      setState({ status: 'error', message: errorMessage(err) });
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className={`flex border-b ${dark ? 'border-white/40 focus-within:border-white' : 'border-ink'}`}>
        <label htmlFor={`nl-${dark ? 'd' : 'l'}`} className="sr-only">Email address</label>
        <input id={`nl-${dark ? 'd' : 'l'}`} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className={`min-w-0 h-12 flex-1 bg-transparent focus:outline-none ${dark ? 'text-white placeholder:text-white/40' : 'placeholder:text-ash'}`} />
        <button type="submit" disabled={state.status === 'loading'} aria-label="Subscribe" className="px-3 transition-transform hover:translate-x-1">
          {state.status === 'loading' ? <Spinner /> : <ArrowIcon className="h-5 w-5" />}
        </button>
      </div>
      {state.message && <p role="status" className={`mt-3 text-[13px] ${state.status === 'error' ? 'text-red-400' : dark ? 'text-white/80' : 'text-graphite'}`}>{state.message}</p>}
    </form>
  );
}

'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from '../StoreProvider';
import Img from '../Img';
import { CloseIcon, Spinner } from '../Icons';
import { api, errorMessage } from '@/lib/api';

/** Admin API call — uses the admin JWT, never the customer one. */
export const aapi = <T = any,>(path: string, opts: { method?: string; body?: unknown; form?: FormData; text?: boolean } = {}) => api<T>(`/admin${path}`, { ...opts, admin: true });

/** Loads data on mount and whenever deps change. Returns { data, error, loading, reload, setData }. */
export function useLoad<T = any>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    if (!path) return;
    const id = ++seq.current;
    setLoading(true);
    try {
      const res = await aapi<T>(path);
      if (id === seq.current) {
        setData(res);
        setError('');
      }
    } catch (err) {
      if (id === seq.current) setError(errorMessage(err));
    }
    if (id === seq.current) setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, error, loading, reload, setData };
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-neutral-500">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export const Card = ({ title, children, className = '', actions }: { title?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) => (
  <section className={`rounded-lg border border-neutral-200 bg-white ${className}`}>
    {title && (
      <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-3.5">
        <h2 className="text-[13px] font-semibold uppercase tracking-wider text-neutral-700">{title}</h2>
        {actions}
      </div>
    )}
    <div className="p-5">{children}</div>
  </section>
);

export const abtn = 'inline-flex h-9 items-center justify-center gap-2 rounded-md bg-neutral-900 px-4 text-[13px] font-medium text-white transition-colors hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-50';
export const abtnGhost = 'inline-flex h-9 items-center justify-center gap-2 rounded-md border border-neutral-300 bg-white px-4 text-[13px] font-medium text-neutral-800 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50';
export const abtnDanger = 'inline-flex h-9 items-center justify-center gap-2 rounded-md border border-red-200 bg-white px-4 text-[13px] font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50';
export const ainput = 'block h-10 w-full rounded-md border border-neutral-300 bg-white px-3 !text-[14px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none disabled:bg-neutral-100';
export const th = 'whitespace-nowrap px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-neutral-500';
export const td = 'px-4 py-3 align-middle text-[13px]';

export function Field({ label, help, children, className = '' }: { label: string; help?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[12px] font-medium text-neutral-700">{label}</span>
      {children}
      {help && <span className="mt-1 block text-[12px] text-neutral-500">{help}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-[13px]">
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? 'bg-neutral-900' : 'bg-neutral-300'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </button>
      {label}
    </label>
  );
}

export const ErrorNote = ({ message }: { message: string }) => (message ? <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800" role="alert">{message}</p> : null);

export const Loading = () => (<div className="flex justify-center py-20 text-neutral-400"><Spinner className="h-6 w-6" /></div>);

export const Empty = ({ children }: { children: React.ReactNode }) => (<p className="px-4 py-14 text-center text-[13px] text-neutral-500">{children}</p>);

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 md:p-10" onClick={onClose}>
      <div className={`w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} rounded-lg bg-white shadow-xl`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-1 rounded p-1 hover:bg-neutral-100"><CloseIcon /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-[13px]">
      <span className="text-neutral-500">Page {page} of {pages}</span>
      <div className="flex gap-2">
        <button className={abtnGhost} disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <button className={abtnGhost} disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}

export const BackLink = ({ href, children }: { href: string; children: React.ReactNode }) => (<Link href={href} className="mb-4 inline-block text-[13px] text-neutral-500 hover:text-neutral-900">← {children}</Link>);

const PILL: Record<string, string> = {
  delivered: 'bg-emerald-100 text-emerald-800', paid: 'bg-emerald-100 text-emerald-800', active: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-red-100 text-red-800', failed: 'bg-red-100 text-red-800', returned: 'bg-red-100 text-red-800', hidden: 'bg-neutral-200 text-neutral-700',
  refunded: 'bg-amber-100 text-amber-800', partially_refunded: 'bg-amber-100 text-amber-800', return_requested: 'bg-amber-100 text-amber-800', return_approved: 'bg-sky-100 text-sky-800', pending: 'bg-amber-100 text-amber-800',
  shipped: 'bg-sky-100 text-sky-800', out_for_delivery: 'bg-sky-100 text-sky-800', confirmed: 'bg-indigo-100 text-indigo-800', processing: 'bg-indigo-100 text-indigo-800',
};
export const Pill = ({ value }: { value: string }) => (<span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${PILL[value] || 'bg-neutral-100 text-neutral-700'}`}>{value.replace(/_/g, ' ')}</span>);

/** Uploads files to Cloudinary through the API and returns [{url, publicId, poster}]. */
export async function uploadFiles(files: FileList | File[]) {
  const form = new FormData();
  Array.from(files).forEach((f) => form.append('files', f));
  const res = await aapi<{ files: { url: string; publicId: string; resourceType: string; poster: string }[] }>('/upload', { method: 'POST', form });
  return res.files;
}

/** A URL field with an upload button and a small preview. Works for images and videos. */
export function MediaInput({ value, onChange, kind = 'image', label }: { value: string; onChange: (url: string) => void; kind?: 'image' | 'video'; label: string }) {
  const { toast } = useStore();
  const [busy, setBusy] = useState(false);
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    setBusy(true);
    try {
      const [file] = await uploadFiles(e.target.files);
      onChange(file.url);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    setBusy(false);
    e.target.value = '';
  };
  return (
    <div>
      <span className="mb-1.5 block text-[12px] font-medium text-neutral-700">{label}</span>
      <div className="flex gap-2">
        {kind === 'image' && <span className="relative block h-10 w-10 shrink-0 overflow-hidden rounded-md border border-neutral-200 bg-neutral-100">{value && <Img src={value} alt="" sizes="40px" />}</span>}
        <input className={ainput} value={value} onChange={(e) => onChange(e.target.value)} placeholder={kind === 'image' ? 'Image URL, or upload →' : 'Video URL (.mp4), or upload →'} aria-label={label} />
        <label className={`${abtnGhost} shrink-0 cursor-pointer`}>
          {busy ? <Spinner className="h-4 w-4" /> : 'Upload'}
          <input type="file" accept={kind === 'image' ? 'image/jpeg,image/png,image/webp,image/avif' : 'video/mp4,video/webm,video/quicktime'} className="sr-only" onChange={pick} disabled={busy} />
        </label>
      </div>
    </div>
  );
}

export const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

'use client';

import { useState } from 'react';
import { useStore } from '../StoreProvider';
import Img from '../Img';
import { aapi, abtn, abtnDanger, abtnGhost, ainput, Card, Empty, ErrorNote, Field, Loading, MediaInput, Modal, Pill, td, th, Toggle, useLoad } from './ui';
import { Spinner } from '../Icons';
import { errorMessage } from '@/lib/api';

export interface FieldDef {
  name: string;
  label: string;
  type?: 'text' | 'textarea' | 'number' | 'toggle' | 'select' | 'image' | 'video' | 'date';
  options?: { value: string; label: string }[];
  default?: any;
  help?: string;
  required?: boolean;
  placeholder?: string;
  half?: boolean;
}

export interface ColumnDef { label: string; render: (item: any) => React.ReactNode }

/**
 * List + create/edit modal + delete for a simple admin resource.
 * Used for categories, collections, coupons, banners and videos.
 */
export default function ResourceManager({ title, singular, path, fields, columns, intro }: { title: string; singular: string; path: string; fields: FieldDef[]; columns: ColumnDef[]; intro?: string }) {
  const { toast } = useStore();
  const { data, error, loading, reload } = useLoad<{ items: any[] }>(path);
  const [editing, setEditing] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const blank = () => Object.fromEntries(fields.map((f) => [f.name, f.default ?? (f.type === 'toggle' ? false : '')]));
  const open = (item?: any) => {
    setFormError('');
    if (!item) return setEditing(blank());
    const values: any = { _id: item._id };
    for (const f of fields) {
      let v = item[f.name];
      if (v && typeof v === 'object' && v._id) v = v._id; // populated reference
      if (f.type === 'date') v = v ? String(v).slice(0, 10) : '';
      values[f.name] = v ?? (f.type === 'toggle' ? false : '');
    }
    setEditing(values);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    const { _id, ...rest } = editing;
    const body: any = {};
    for (const f of fields) body[f.name] = f.type === 'number' ? Number(rest[f.name]) || 0 : rest[f.name];
    try {
      if (_id) await aapi(`${path}/${_id}`, { method: 'PUT', body });
      else await aapi(path, { body });
      toast(`${singular} saved`);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(errorMessage(err));
    }
    setBusy(false);
  };

  const remove = async (item: any) => {
    if (!window.confirm(`Delete this ${singular.toLowerCase()}? This cannot be undone.`)) return;
    try {
      await aapi(`${path}/${item._id}`, { method: 'DELETE' });
      toast(`${singular} deleted`);
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const setValue = (name: string, value: any) => setEditing((v: any) => ({ ...v, [name]: value }));

  return (
    <>
      <Card title={title} className="overflow-hidden" actions={<button onClick={() => open()} className={`${abtn} h-8 px-3`}>Add {singular.toLowerCase()}</button>}>
        {intro && <p className="mb-4 text-[13px] text-neutral-500">{intro}</p>}
        <ErrorNote message={error} />
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty>Nothing here yet.</Empty> : (
          <div className="-mx-5 -mb-5 overflow-x-auto border-t border-neutral-200">
            <table className="w-full">
              <thead className="border-b border-neutral-200 bg-neutral-50"><tr>{columns.map((c) => (<th key={c.label} className={th}>{c.label}</th>))}<th className={th}><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-neutral-100">
                {data.items.map((item) => (
                  <tr key={item._id} className="hover:bg-neutral-50">
                    {columns.map((c) => (<td key={c.label} className={td}>{c.render(item)}</td>))}
                    <td className={`${td} whitespace-nowrap text-right`}>
                      <button onClick={() => open(item)} className={`${abtnGhost} mr-2 h-8 px-3`}>Edit</button>
                      <button onClick={() => remove(item)} className={`${abtnDanger} h-8 px-3`}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && (
        <Modal title={`${editing._id ? 'Edit' : 'Add'} ${singular.toLowerCase()}`} onClose={() => setEditing(null)} wide>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            {fields.map((f) => {
              const v = editing[f.name];
              const span = f.half ? '' : 'sm:col-span-2';
              if (f.type === 'toggle') return <div key={f.name} className={`${span} flex items-center`}><Toggle checked={!!v} onChange={(x) => setValue(f.name, x)} label={f.label} /></div>;
              if (f.type === 'image' || f.type === 'video') return <div key={f.name} className={span}><MediaInput kind={f.type} label={f.label} value={v || ''} onChange={(x) => setValue(f.name, x)} />{f.help && <span className="mt-1 block text-[12px] text-neutral-500">{f.help}</span>}</div>;
              return (
                <Field key={f.name} label={f.label} help={f.help} className={span}>
                  {f.type === 'textarea' ? (
                    <textarea rows={3} className={`${ainput} h-auto py-2`} value={v} required={f.required} placeholder={f.placeholder} onChange={(e) => setValue(f.name, e.target.value)} />
                  ) : f.type === 'select' ? (
                    <select className={ainput} value={v ?? ''} required={f.required} onChange={(e) => setValue(f.name, e.target.value)}>{(f.options || []).map((o) => (<option key={o.value} value={o.value}>{o.label}</option>))}</select>
                  ) : (
                    <input type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} step={f.type === 'number' ? 'any' : undefined} min={f.type === 'number' ? 0 : undefined} className={ainput} value={v ?? ''} required={f.required} placeholder={f.placeholder} onChange={(e) => setValue(f.name, e.target.value)} />
                  )}
                </Field>
              );
            })}
            <div className="space-y-3 sm:col-span-2">
              <ErrorNote message={formError} />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditing(null)} className={abtnGhost}>Cancel</button>
                <button type="submit" disabled={busy} className={abtn}>{busy ? <Spinner className="h-4 w-4" /> : 'Save'}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Small helpers for table cells. */
export const Thumb = ({ src }: { src?: string }) => (<span className="relative block h-12 w-10 overflow-hidden rounded bg-neutral-100">{src && <Img src={src} alt="" sizes="40px" />}</span>);
export const ActivePill = ({ on }: { on: boolean }) => <Pill value={on ? 'active' : 'hidden'} />;

'use client';

import type { Address } from '@/lib/types';
import { INDIAN_STATES } from '@/lib/utils';

export const EMPTY_ADDRESS: Address = { fullName: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '', isDefault: false };

/** Returns a map of field → message. Empty object means the address is valid. */
export function validateAddress(a: Address): Partial<Record<keyof Address, string>> {
  const e: Partial<Record<keyof Address, string>> = {};
  if (a.fullName.trim().length < 2) e.fullName = 'Enter the full name';
  if (!/^[6-9]\d{9}$/.test(a.phone.trim())) e.phone = 'Enter a valid 10-digit mobile number';
  if (a.line1.trim().length < 3) e.line1 = 'Enter house number and street';
  if (a.city.trim().length < 2) e.city = 'Enter the city';
  if (!a.state) e.state = 'Select a state';
  if (!/^[1-9]\d{5}$/.test(a.pincode.trim())) e.pincode = 'Enter a valid 6-digit PIN code';
  return e;
}

export default function AddressFields({ value, onChange, errors = {}, idPrefix = 'addr' }: { value: Address; onChange: (a: Address) => void; errors?: Partial<Record<keyof Address, string>>; idPrefix?: string }) {
  const set = (k: keyof Address) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...value, [k]: e.target.value });
  const field = (k: keyof Address, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, span = '') => (
    <div className={span}>
      <label htmlFor={`${idPrefix}-${k}`} className="label">{label}</label>
      <input id={`${idPrefix}-${k}`} className={`input ${errors[k] ? 'border-red-700' : ''}`} value={(value[k] as string) || ''} onChange={set(k)} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `${idPrefix}-${k}-err` : undefined} {...props} />
      {errors[k] && <p id={`${idPrefix}-${k}-err`} className="field-error">{errors[k]}</p>}
    </div>
  );
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {field('fullName', 'Full name', { autoComplete: 'name' })}
      {field('phone', 'Mobile number', { autoComplete: 'tel-national', inputMode: 'numeric', maxLength: 10, placeholder: '10-digit number' })}
      {field('line1', 'Address (house no, building, street)', { autoComplete: 'address-line1' }, 'sm:col-span-2')}
      {field('line2', 'Area / landmark (optional)', { autoComplete: 'address-line2' }, 'sm:col-span-2')}
      {field('pincode', 'PIN code', { autoComplete: 'postal-code', inputMode: 'numeric', maxLength: 6 })}
      {field('city', 'City', { autoComplete: 'address-level2' })}
      <div className="sm:col-span-2">
        <label htmlFor={`${idPrefix}-state`} className="label">State</label>
        <select id={`${idPrefix}-state`} className={`input ${errors.state ? 'border-red-700' : ''}`} value={value.state} onChange={set('state')} autoComplete="address-level1" aria-invalid={!!errors.state}>
          <option value="">Select state</option>
          {INDIAN_STATES.map((s) => (<option key={s} value={s}>{s}</option>))}
        </select>
        {errors.state && <p className="field-error">{errors.state}</p>}
      </div>
    </div>
  );
}

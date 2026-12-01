export const TOKEN_KEY = 'jive_token';
export const ADMIN_TOKEN_KEY = 'jive_admin_token';

const PUBLIC_API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
// On the server you can point at a private/internal address (e.g. inside Docker) with API_INTERNAL_URL.
export const API_URL = typeof window === 'undefined' ? (process.env.API_INTERNAL_URL || PUBLIC_API).replace(/\/$/, '') : PUBLIC_API;

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type Options = { method?: string; body?: unknown; admin?: boolean; form?: FormData; text?: boolean; blob?: boolean };

/** Browser-side API call. Attaches the customer (or admin) JWT automatically. */
export async function api<T = any>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = typeof window !== 'undefined' ? window.localStorage.getItem(opts.admin ? ADMIN_TOKEN_KEY : TOKEN_KEY) : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }

  let res: Response;
  try {
    res = await fetch(API_URL + path, { method: opts.method || (body ? 'POST' : 'GET'), headers, body, cache: 'no-store' });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0, 'NETWORK');
  }

  if (opts.text && res.ok) return (await res.text()) as T;
  if (opts.blob && res.ok) return (await res.blob()) as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.code === 'UNAUTHENTICATED' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(opts.admin ? 'jive:admin-unauth' : 'jive:unauth'));
    }
    throw new ApiError(data.message || 'Something went wrong. Please try again.', res.status, data.code);
  }
  return data as T;
}

/** Downloads a file (e.g. the PDF invoice) from an authenticated endpoint. */
export async function downloadFile(path: string, filename: string, admin = false) {
  const blob = await api<Blob>(path, { admin, blob: true });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Server-component fetch. Returns null instead of throwing so pages can render a friendly fallback. */
export async function serverGet<T = any>(path: string): Promise<T | null> {
  try {
    const res = await fetch(API_URL + path, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.');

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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Server-side GET. Returns null when the API answers 4xx (e.g. 404 = really not there).
 * The API runs on Render's free plan, which sleeps when idle and answers 502/503 (or times out) for ~30-50 s
 * while it wakes up, so 5xx and network errors are retried for up to ~45 s. With `strict`, a failure that is
 * still not a 4xx afterwards throws (the page shows the error screen with "Try again") instead of returning
 * null — so a sleeping API never turns into a fake "404 page not found".
 */
export async function serverGet<T = any>(path: string, opts: { strict?: boolean } = {}): Promise<T | null> {
  const started = Date.now();
  let last = 'unknown error';
  for (let attempt = 0; ; attempt += 1) {
    try {
      const res = await fetch(API_URL + path, {
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
        headers: { 'User-Agent': 'jive-storefront/1.0 (+https://jivestreetwear.in)', Accept: 'application/json' },
      });
      if (res.ok) return (await res.json()) as T;
      // Only a real "not there" answer means not found. Anything else (rate limit 429, a 403 from the
      // proxy in front of the API, 5xx while it wakes up) is temporary: wait and ask again.
      if (res.status === 404 || res.status === 400 || res.status === 410) {
        if (opts.strict) console.warn(`serverGet ${path}: HTTP ${res.status}`);
        return null;
      }
      last = `HTTP ${res.status}`;
      console.error(`serverGet ${path}: ${last} (attempt ${attempt + 1})`);
    } catch (err) {
      last = err instanceof Error ? err.message : String(err);
    }
    if (Date.now() - started > 45000 || attempt >= 6) break;
    await sleep(Math.min(2000 * (attempt + 1), 6000));
  }
  if (opts.strict) throw new Error(`API unavailable (${last}) for ${path}`);
  return null;
}

export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.');

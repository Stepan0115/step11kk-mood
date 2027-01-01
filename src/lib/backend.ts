const env = import.meta.env;

/**
 * Адрес облачного backend (Convex HTTP API).
 * Зашит рабочий deployment по умолчанию, чтобы сборка на GitHub Pages
 * и APK сразу поддерживали аккаунт и синхронизацию без .env.local.
 */
export const BACKEND_URL = (
  env.VITE_BACKEND_URL ||
  env.VITE_CONVEX_SITE_URL ||
  'https://uncommon-fly-895.convex.site'
)
  .trim()
  .replace(/\/+$/, '');

export const VAPID_PUBLIC_KEY = (env.VITE_VAPID_PUBLIC_KEY ?? '').trim();

export const isBackendConfigured = /^https?:\/\//.test(BACKEND_URL);

export interface BackendResponse<T = unknown> {
  status: number;
  data: T;
}

/** POST JSON на backend. Сетевые ошибки пробрасываются, HTTP-ответ возвращается как есть. */
export async function backendPost<T = unknown>(
  path: string,
  body: unknown,
  timeoutMs = 15000,
): Promise<BackendResponse<T>> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(`${BACKEND_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });
    let data: T;
    try {
      data = (await response.json()) as T;
    } catch {
      data = {} as T;
    }
    return { status: response.status, data };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** GET с query-параметрами. */
export async function backendGet<T = unknown>(
  path: string,
  query: Record<string, string> = {},
  timeoutMs = 15000,
): Promise<BackendResponse<T>> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const params = new URLSearchParams(query).toString();
    const response = await fetch(`${BACKEND_URL}${path}${params ? `?${params}` : ''}`, {
      method: 'GET',
      signal: controller?.signal,
    });
    let data: T;
    try {
      data = (await response.json()) as T;
    } catch {
      data = {} as T;
    }
    return { status: response.status, data };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

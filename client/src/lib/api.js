const API_ORIGIN = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
export const API_BASE = `${API_ORIGIN}/api/v1`;

export class ApiError extends Error {
  constructor({ status, code, message, fields, details }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
    // Machine-readable context, e.g. { productId, available } for INSUFFICIENT_STOCK.
    this.details = details;
  }

  /**
   * True when the API could not be reached: offline, CORS, a proxy answering for it while
   * it wakes up, or the API's plain-text 503 while it can't reach its database. The API's
   * own errors are JSON with an `error` object, so they never count.
   */
  get isNetwork() {
    return this.code === 'NETWORK_ERROR';
  }
}

const GATEWAY_STATUSES = new Set([502, 503, 504]);
const NETWORK_MESSAGE = 'Cannot reach the server. Check your connection and try again.';

function buildUrl(path, query) {
  const url = new URL(`${API_BASE}${path}`, window.location.origin);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

async function send(method, path, { body, query, signal, headers, blob = false } = {}) {
  const isForm = body instanceof FormData;
  let response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      signal,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: NETWORK_MESSAGE });
  }

  if (response.status === 204) return null;

  const type = response.headers.get('content-type') ?? '';
  if (blob && response.ok) return { blob: await response.blob(), headers: response.headers };
  const payload = type.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    if (GATEWAY_STATUSES.has(response.status) && !payload?.error) {
      throw new ApiError({
        status: response.status,
        code: 'NETWORK_ERROR',
        message: NETWORK_MESSAGE,
      });
    }
    const error = payload?.error ?? {};
    throw new ApiError({
      status: response.status,
      code: error.code ?? 'HTTP_ERROR',
      message: error.message ?? `Request failed (${response.status}).`,
      fields: error.fields,
      details: error.details,
    });
  }
  return payload;
}

// Endpoints whose 401 means "wrong credentials", not "access token expired".
const NO_REFRESH = new Set(['/auth/login', '/auth/demo', '/auth/refresh', '/auth/logout']);

const sessionListeners = { refreshed: () => {}, expired: () => {} };

/** Let the session module react to silent refreshes and expiry without a circular import. */
export function onSessionEvents({ refreshed, expired }) {
  if (refreshed) sessionListeners.refreshed = refreshed;
  if (expired) sessionListeners.expired = expired;
}

let refreshInFlight = null;

/** One refresh at a time, however many requests hit a 401 together. */
function refreshSession() {
  refreshInFlight ??= send('POST', '/auth/refresh')
    .then((payload) => {
      sessionListeners.refreshed(payload?.user ?? null);
      return payload;
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

/**
 * fetch wrapper: JSON in/out, cookies included, one error type. An expired access token
 * is refreshed transparently and the request retried once.
 * Usage: api.get('/products', { query: { page: 1 } }), api.post('/sales', body)
 */
async function request(method, path, options) {
  try {
    return await send(method, path, options);
  } catch (err) {
    if (err?.status !== 401 || NO_REFRESH.has(path)) throw err;
    try {
      await refreshSession();
    } catch (refreshError) {
      if (refreshError?.status === 401) sessionListeners.expired();
      throw err;
    }
    return send(method, path, options);
  }
}

export const api = {
  get: (path, options) => request('GET', path, options),
  post: (path, body, options) => request('POST', path, { ...options, body }),
  put: (path, body, options) => request('PUT', path, { ...options, body }),
  patch: (path, body, options) => request('PATCH', path, { ...options, body }),
  delete: (path, options) => request('DELETE', path, options),
  /** GET a file: { blob, headers }. Errors still arrive as ApiError. */
  blob: (path, options) => request('GET', path, { ...options, blob: true }),
  url: (path, query) => buildUrl(path, query).toString(),
};

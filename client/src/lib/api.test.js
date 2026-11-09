import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

const reply = (status, body, type = 'application/json') =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': type },
  });

beforeEach(() => {
  vi.stubGlobal('window', { location: { origin: 'https://shop.example' } });
});
afterEach(() => vi.unstubAllGlobals());

describe('api errors', () => {
  it('treats an unreachable server as a network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api.get('/health')).rejects.toMatchObject({ status: 0, isNetwork: true });
  });

  it('treats a proxy answering 502-504 while the API wakes as a network error', async () => {
    for (const status of [502, 503, 504]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(status, '<html>', 'text/html')));
      const error = await api.get('/health').catch((err) => err);
      expect(error).toMatchObject({ status, code: 'NETWORK_ERROR', isNetwork: true });
    }
  });

  it('keeps the API’s own errors as they are', async () => {
    const body = { error: { code: 'INSUFFICIENT_STOCK', message: 'Only 2 left' } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(409, body)));
    const error = await api.post('/sales', {}).catch((err) => err);
    expect(error).toMatchObject({ status: 409, code: 'INSUFFICIENT_STOCK', isNetwork: false });
  });
});

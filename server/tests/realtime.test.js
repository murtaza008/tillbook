import http from 'node:http';
import { io as connect } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attachRealtime, closeRealtime } from '#src/lib/realtime.js';
import { app, createProduct, createUser, findCostFields, PASSWORD, useTestDb } from './helpers.js';

useTestDb();

let server;
let url;
const sockets = [];

beforeAll(async () => {
  server = http.createServer(app);
  attachRealtime(server);
  await new Promise((resolve) => server.listen(0, resolve));
  url = `http://localhost:${server.address().port}`;
});

afterAll(async () => {
  for (const s of sockets) s.close();
  closeRealtime();
  await new Promise((resolve) => server.close(resolve));
});

/** Sign in over real HTTP and return the cookie header a browser would send. */
async function cookieFor(role) {
  const user = await createUser({ role });
  const res = await fetch(`${url}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: PASSWORD }),
  });
  const cookies = res.headers.getSetCookie().map((c) => c.split(';')[0]);
  return cookies.join('; ');
}

function open(cookie) {
  const socket = connect(url, {
    transports: ['websocket'],
    extraHeaders: cookie ? { cookie } : {},
    reconnection: false,
  });
  sockets.push(socket);
  return socket;
}

const once = (socket, event) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No ${event} within 5s`)), 5000);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

describe('realtime', () => {
  it('refuses connections without a valid session', async () => {
    const socket = open(null);
    const error = await once(socket, 'connect_error');
    expect(error.message).toBe('UNAUTHENTICATED');

    const forged = open('tb_at=not-a-token');
    expect((await once(forged, 'connect_error')).message).toBe('UNAUTHENTICATED');
  });

  it('accepts a one-minute ticket instead of the cookie, but not an access token', async () => {
    const cookie = await cookieFor('staff');
    expect((await fetch(`${url}/api/v1/realtime/ticket`, { method: 'POST' })).status).toBe(401);

    const res = await fetch(`${url}/api/v1/realtime/ticket`, {
      method: 'POST',
      headers: { cookie },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const { ticket } = await res.json();

    const withTicket = connect(url, { transports: ['websocket'], auth: { ticket } });
    sockets.push(withTicket);
    await once(withTicket, 'connect');

    // The access token itself is a different kind of token and is refused as a ticket.
    const accessToken = cookie.match(/tb_at=([^;]+)/)[1];
    const misused = connect(url, {
      transports: ['websocket'],
      auth: { ticket: accessToken },
      reconnection: false,
    });
    sockets.push(misused);
    expect((await once(misused, 'connect_error')).message).toBe('UNAUTHENTICATED');
  });

  it('tells every signed-in client about a sale and the new stock, without cost', async () => {
    const staffCookie = await cookieFor('staff');
    const listener = open(await cookieFor('admin'));
    await once(listener, 'connect');

    const product = await createProduct({ stock: 5, buyingPrice: 400 });
    const saleEvent = once(listener, 'sale:created');
    const stockEvent = once(listener, 'stock:updated');

    const res = await fetch(`${url}/api/v1/sales`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie: staffCookie },
      body: JSON.stringify({
        lines: [{ product: String(product._id), quantity: 2 }],
        paymentMethod: 'card',
      }),
    });
    expect(res.status).toBe(201);
    const sale = (await res.json()).data;

    const announced = await saleEvent;
    expect(announced).toMatchObject({ id: sale.id, invoiceNo: sale.invoiceNo, total: sale.total });
    expect(findCostFields(announced)).toEqual([]);
    expect(await stockEvent).toEqual({ products: [{ id: String(product._id), stock: 3 }] });

    // A return is announced too, and the stock goes back up.
    const returnEvent = once(listener, 'return:created');
    const restock = once(listener, 'stock:updated');
    await fetch(`${url}/api/v1/sales/${sale.id}/returns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie: staffCookie },
      body: JSON.stringify({
        lines: [{ product: String(product._id), quantity: 1 }],
        reason: 'damaged',
        refundMethod: 'card',
      }),
    });
    expect(await returnEvent).toMatchObject({ saleId: sale.id, invoiceNo: sale.invoiceNo });
    expect(await restock).toEqual({ products: [{ id: String(product._id), stock: 4 }] });
  });

  it('says nothing when a sale fails', async () => {
    const listener = open(await cookieFor('staff'));
    await once(listener, 'connect');
    const product = await createProduct({ stock: 0 });
    let heard = false;
    listener.on('sale:created', () => {
      heard = true;
    });
    const res = await fetch(`${url}/api/v1/sales`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie: await cookieFor('staff') },
      body: JSON.stringify({
        lines: [{ product: String(product._id), quantity: 1 }],
        paymentMethod: 'card',
      }),
    });
    expect(res.status).toBe(409);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(heard).toBe(false);
  });
});

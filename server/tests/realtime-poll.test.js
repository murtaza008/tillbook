import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disableEventLog, enableEventLog } from '#src/lib/realtime.js';
import { app, createProduct, findCostFields, signInAs, useTestDb } from './helpers.js';

useTestDb();

// No Socket.IO server here, as on Vercel: live events go to a log that clients poll.
beforeAll(() => enableEventLog());
afterAll(() => disableEventLog());

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('live events by polling', () => {
  it('tells the client to poll', async () => {
    const res = await request(app).get('/api/v1/health').expect(200);
    expect(res.body.realtime).toBe('poll');
  });

  it('needs a session', async () => {
    await request(app).get('/api/v1/realtime/events').expect(401);
  });

  it('returns a sale and the new stock after the cursor, without cost', async () => {
    const { agent } = await signInAs('staff');
    const poll = async (since) => {
      const res = await agent
        .get('/api/v1/realtime/events')
        .query(since ? { since } : {})
        .expect(200);
      expect(res.headers['cache-control']).toBe('no-store');
      return res.body;
    };

    // The first poll only sets the cursor.
    const first = await poll();
    expect(first.events).toEqual([]);

    const product = await createProduct({ stock: 5, buyingPrice: 400 });
    const { body } = await agent
      .post('/api/v1/sales')
      .send({ lines: [{ product: String(product._id), quantity: 2 }], paymentMethod: 'card' })
      .expect(201);
    const sale = body.data;

    // Event writes finish just after the response; give them a moment.
    let events = [];
    for (let i = 0; i < 30 && events.length < 2; i += 1) {
      await pause(50);
      ({ events } = await poll(first.now));
    }
    const byType = Object.fromEntries(events.map((e) => [e.type, e.payload]));
    expect(byType['sale:created']).toMatchObject({ id: sale.id, invoiceNo: sale.invoiceNo });
    expect(byType['stock:updated']).toEqual({
      products: [{ id: String(product._id), stock: 3 }],
    });
    expect(findCostFields(events)).toEqual([]);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);

    // Nothing new after the latest cursor.
    await pause(20);
    const later = await poll(new Date().toISOString());
    expect(later.events).toEqual([]);
  });

  it('rejects a cursor that is not a date', async () => {
    const { agent } = await signInAs('staff');
    await agent.get('/api/v1/realtime/events').query({ since: 'yesterday' }).expect(400);
  });
});

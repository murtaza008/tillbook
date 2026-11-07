import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { Customer } from '#src/models/Customer.js';
import { Sale } from '#src/models/Sale.js';
import { app, createProduct, findCostFields, signInAs, useTestDb } from './helpers.js';

useTestDb();

let admin;
let staff;

beforeAll(async () => {
  admin = await signInAs('admin');
  staff = await signInAs('staff');
});

let n = 0;
async function addCustomer(values = {}, agent = staff.agent) {
  n += 1;
  const res = await agent
    .post('/api/v1/customers')
    .send({
      name: `Customer ${n}`,
      phone: `+1 555 01${String(n).padStart(2, '0')} ${n}`,
      ...values,
    })
    .expect(201);
  return res.body.data;
}

async function sellTo(customer, product, quantity = 1) {
  const res = await staff.agent
    .post('/api/v1/sales')
    .send({
      lines: [{ product: String(product._id), quantity }],
      paymentMethod: 'card',
      customer: customer.id,
    })
    .expect(201);
  return res.body.data;
}

describe('customers', () => {
  it('lists customers with visits, net spend and last purchase', async () => {
    const product = await createProduct({ sellingPrice: 2500, buyingPrice: 1000, stock: 50 });
    const regular = await addCustomer({ name: 'Zainab Regular' });
    const once = await addCustomer({ name: 'Yusuf Once' });
    await addCustomer({ name: 'Xavier Never' });

    await sellTo(regular, product, 2);
    const last = await sellTo(regular, product, 1);
    await sellTo(once, product, 1);
    // A refund comes off what they spent.
    await staff.agent
      .post(`/api/v1/sales/${last.id}/returns`)
      .send({
        lines: [{ product: String(product._id), quantity: 1 }],
        reason: 'not_needed',
        refundMethod: 'card',
      })
      .expect(201);

    const res = await staff.agent.get('/api/v1/customers?sort=-totalSpent&limit=100').expect(200);
    const byName = Object.fromEntries(res.body.data.map((c) => [c.name, c]));
    expect(byName['Zainab Regular']).toMatchObject({ visits: 2, totalSpent: 5000 });
    const zainab = await staff.agent.get(`/api/v1/customers/${regular.id}`).expect(200);
    // 3 bought, 1 returned: 2 kept.
    expect(zainab.body.data.summary).toMatchObject({ items: 2, refunded: 2500 });
    expect(byName['Zainab Regular'].lastPurchaseAt).toBe(
      (await Sale.findById(last.id).lean()).createdAt.toISOString(),
    );
    expect(byName['Yusuf Once']).toMatchObject({ visits: 1, totalSpent: 2500 });
    expect(byName['Xavier Never']).toMatchObject({
      visits: 0,
      totalSpent: 0,
      lastPurchaseAt: null,
    });

    const order = res.body.data.map((c) => c.name);
    expect(order.indexOf('Zainab Regular')).toBeLessThan(order.indexOf('Yusuf Once'));
    expect(order.indexOf('Yusuf Once')).toBeLessThan(order.indexOf('Xavier Never'));

    // Paging still works and counts every match.
    const paged = await staff.agent.get('/api/v1/customers?limit=2&page=1').expect(200);
    expect(paged.body.data).toHaveLength(2);
    expect(paged.body.total).toBeGreaterThanOrEqual(3);
  });

  it('shows a customer with their purchase summary and favourite products', async () => {
    const cable = await createProduct({
      name: 'Fav cable',
      sellingPrice: 1000,
      buyingPrice: 400,
      stock: 50,
    });
    const case_ = await createProduct({
      name: 'Fav case',
      sellingPrice: 2000,
      buyingPrice: 900,
      stock: 50,
    });
    const customer = await addCustomer({ name: 'Priya Natarajan', email: 'PRIYA@example.com' });
    expect(customer.email).toBe('priya@example.com');

    await sellTo(customer, cable, 3);
    await sellTo(customer, case_, 1);

    const asStaff = await staff.agent.get(`/api/v1/customers/${customer.id}`).expect(200);
    expect(asStaff.body.data).toMatchObject({
      name: 'Priya Natarajan',
      visits: 2,
      totalSpent: 5000,
      summary: { refunded: 0, items: 4, averageSale: 2500 },
      topProducts: [
        { name: 'Fav cable', quantity: 3 },
        { name: 'Fav case', quantity: 1 },
      ],
    });
    expect(findCostFields(asStaff.body)).toEqual([]);

    const asAdmin = await admin.agent.get(`/api/v1/customers/${customer.id}`).expect(200);
    expect(asAdmin.body.data.summary.profit).toBe(3 * 600 + 1100);

    // Their purchase history is the sales list filtered to them.
    const history = await staff.agent.get(`/api/v1/sales?customer=${customer.id}`).expect(200);
    expect(history.body.total).toBe(2);
  });

  it('edits a customer and logs only what changed', async () => {
    const customer = await addCustomer({ name: 'Marcus Webb', notes: '' });
    const res = await staff.agent
      .patch(`/api/v1/customers/${customer.id}`)
      .send({ notes: 'Prefers WhatsApp', email: 'marcus@example.com' })
      .expect(200);
    expect(res.body.data).toMatchObject({
      name: 'Marcus Webb',
      notes: 'Prefers WhatsApp',
      email: 'marcus@example.com',
    });

    const log = await ActivityLog.findOne({
      entity: 'customer',
      entityId: customer.id,
      action: 'update',
    }).lean();
    expect(log.changes).toEqual({
      before: { email: '', notes: '' },
      after: { email: 'marcus@example.com', notes: 'Prefers WhatsApp' },
    });

    // Saving the same values writes no new entry.
    await staff.agent.patch(`/api/v1/customers/${customer.id}`).send({ notes: 'Prefers WhatsApp' });
    expect(
      await ActivityLog.countDocuments({
        entity: 'customer',
        entityId: customer.id,
        action: 'update',
      }),
    ).toBe(1);
  });

  it('keeps phone numbers unique, ignoring formatting, but lets a customer keep theirs', async () => {
    const a = await addCustomer({ name: 'Lena Ortiz', phone: '(555) 0177-123' });
    const b = await addCustomer({ name: 'Omar Haddad', phone: '555 0188 456' });

    const dup = await staff.agent
      .patch(`/api/v1/customers/${b.id}`)
      .send({ phone: '+555-0177-123' })
      .expect(409);
    expect(dup.body.error.fields.phone).toBe('Already used by Lena Ortiz');

    await staff.agent
      .patch(`/api/v1/customers/${a.id}`)
      .send({ phone: '555 0177 123' })
      .expect(200);
  });

  it('soft deletes for admins only, keeps past sales, and restores', async () => {
    const product = await createProduct({ stock: 10 });
    const customer = await addCustomer({ name: 'Gone Soon', phone: '555 0999 111' });
    const sale = await sellTo(customer, product);

    await staff.agent.delete(`/api/v1/customers/${customer.id}`).expect(403);
    await admin.agent.delete(`/api/v1/customers/${customer.id}`).expect(204);

    expect((await Customer.findById(customer.id).lean()).deletedAt).toBeInstanceOf(Date);
    const list = await staff.agent.get('/api/v1/customers?q=Gone Soon').expect(200);
    expect(list.body.data).toHaveLength(0);
    const deleted = await admin.agent.get('/api/v1/customers?status=deleted&q=Gone').expect(200);
    expect(deleted.body.data.map((c) => c.id)).toEqual([customer.id]);
    // Staff can't ask for deleted ones.
    const staffDeleted = await staff.agent
      .get('/api/v1/customers?status=deleted&q=Gone')
      .expect(200);
    expect(staffDeleted.body.data).toHaveLength(0);

    // The invoice still names them, and they can't be edited or sold to.
    const invoice = await staff.agent.get(`/api/v1/sales/${sale.id}`).expect(200);
    expect(invoice.body.data.customer.name).toBe('Gone Soon');
    await staff.agent.patch(`/api/v1/customers/${customer.id}`).send({ notes: 'x' }).expect(404);

    const restored = await admin.agent.post(`/api/v1/customers/${customer.id}/restore`).expect(200);
    expect(restored.body.data).toMatchObject({ deletedAt: null, visits: 1 });
    const actions = await ActivityLog.find({ entity: 'customer', entityId: customer.id })
      .sort({ createdAt: 1 })
      .lean();
    expect(actions.map((a) => a.action)).toEqual(['create', 'delete', 'restore']);
  });

  it('won’t restore a customer whose phone was taken meanwhile', async () => {
    const old = await addCustomer({ name: 'Old Record', phone: '555 0321 999' });
    await admin.agent.delete(`/api/v1/customers/${old.id}`).expect(204);
    await addCustomer({ name: 'New Record', phone: '5550321999' });
    const res = await admin.agent.post(`/api/v1/customers/${old.id}/restore`).expect(409);
    expect(res.body.error.fields.phone).toBe('Already used by New Record');
  });

  it('validates input and requires sign-in', async () => {
    await staff.agent.post('/api/v1/customers').send({ name: 'A' }).expect(400);
    await staff.agent.post('/api/v1/customers').send({ name: 'Ann', email: 'nope' }).expect(400);
    await staff.agent.post('/api/v1/customers').send({ name: 'Ann', phone: 'abc' }).expect(400);
    await staff.agent.get('/api/v1/customers/0123456789abcdef01234567').expect(404);
    await request(app).get('/api/v1/customers').expect(401);
  });
});

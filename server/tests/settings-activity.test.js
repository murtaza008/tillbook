import { beforeAll, describe, expect, it } from 'vitest';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { Settings } from '#src/models/Settings.js';
import { createCategory, createProduct, signInAs, useTestDb } from './helpers.js';

useTestDb();

let admin;
let staff;

beforeAll(async () => {
  admin = await signInAs('admin');
  staff = await signInAs('staff');
});

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const patch = (agent, body) => agent.patch('/api/v1/settings').send(body);
const settingsLogs = () => ActivityLog.find({ entity: 'settings' }).sort({ createdAt: 1 }).lean();

describe('PATCH /settings', () => {
  it('lets admins change shop details and logs only what changed', async () => {
    const res = await patch(admin.agent, {
      shopName: 'Northside Electronics & Repairs',
      address: '214 Market Street\nSpringfield',
      receiptFooter: 'Returns within 14 days with this receipt.',
    }).expect(200);
    expect(res.body.data).toMatchObject({
      shopName: 'Northside Electronics & Repairs',
      address: '214 Market Street\nSpringfield',
      receiptFooter: 'Returns within 14 days with this receipt.',
      currency: 'USD',
    });

    const [log] = await settingsLogs();
    expect(log).toMatchObject({ action: 'update', label: 'Shop settings' });
    expect(Object.keys(log.changes.after).sort()).toEqual(['address', 'receiptFooter', 'shopName']);
    expect(log.changes.before.shopName).toBe('Northside Electronics');

    // Same values again: nothing new in the log.
    await patch(admin.agent, { shopName: 'Northside Electronics & Repairs' }).expect(200);
    expect(await settingsLogs()).toHaveLength(1);

    // Everyone signed in can read them; only admins can change them.
    const read = await staff.agent.get('/api/v1/settings').expect(200);
    expect(read.body.data.shopName).toBe('Northside Electronics & Repairs');
    await patch(staff.agent, { shopName: 'Hacked' }).expect(403);
  });

  it('stores a small PNG/JPEG logo but never copies it into the log', async () => {
    await patch(admin.agent, { logoUrl: PNG }).expect(200);
    expect((await Settings.findById('shop').lean()).logoUrl).toBe(PNG);
    const last = (await settingsLogs()).at(-1);
    expect(last.changes).toEqual({
      before: { logoUrl: 'No logo' },
      after: { logoUrl: 'Logo set' },
    });

    await patch(admin.agent, { logoUrl: 'data:image/svg+xml;base64,PHN2Zz4=' }).expect(400);
    await patch(admin.agent, { logoUrl: `data:image/png;base64,${'A'.repeat(310_000)}` }).expect(
      400,
    );
    await patch(admin.agent, { logoUrl: 'https://example.com/logo.png' }).expect(400);
    await patch(admin.agent, { logoUrl: '' }).expect(200);
  });

  it('applies a new tax rate to the next sale', async () => {
    await patch(admin.agent, { taxRate: 8.25 }).expect(200);
    try {
      const product = await createProduct({ sellingPrice: 1000, stock: 5 });
      const sale = await staff.agent
        .post('/api/v1/sales')
        .send({ lines: [{ product: String(product._id), quantity: 1 }], paymentMethod: 'card' })
        .expect(201);
      expect(sale.body.data).toMatchObject({ taxRate: 8.25, taxTotal: 83, total: 1083 });
    } finally {
      await patch(admin.agent, { taxRate: 0 }).expect(200);
    }
  });

  it('switches currency only between ones with the same decimals once prices exist', async () => {
    await createProduct();
    const euros = await patch(admin.agent, { currency: 'EUR' }).expect(200);
    expect(euros.body.data.currency).toBe('EUR');

    const yen = await patch(admin.agent, { currency: 'JPY' }).expect(409);
    expect(yen.body.error.message).toMatch(/JPY uses 0 decimal places and EUR uses 2/);
    expect(yen.body.error.fields.currency).toBe('Needs 2 decimal places');

    await patch(admin.agent, { currency: 'XYZ' }).expect(400);
    await patch(admin.agent, { currency: 'USD' }).expect(200);
  });

  it('validates every field', async () => {
    await patch(admin.agent, {}).expect(400);
    await patch(admin.agent, { shopName: 'A' }).expect(400);
    await patch(admin.agent, { taxRate: 45 }).expect(400);
    await patch(admin.agent, { taxRate: 8.255 }).expect(400);
    await patch(admin.agent, { defaultReorderLevel: -1 }).expect(400);
  });

  it('uses the default reorder level for new products and the import template', async () => {
    await patch(admin.agent, { defaultReorderLevel: 12 }).expect(200);
    try {
      const category = await createCategory();
      const res = await admin.agent
        .post('/api/v1/products')
        .send({
          name: 'Default reorder cable',
          sku: 'DEF-REORDER-1',
          category: String(category._id),
          buyingPrice: 100,
          sellingPrice: 200,
        })
        .expect(201);
      expect(res.body.data.reorderLevel).toBe(12);
    } finally {
      await patch(admin.agent, { defaultReorderLevel: 5 }).expect(200);
    }
  });
});

describe('GET /activity', () => {
  it('lists who did what, filterable by entity, action, user and label', async () => {
    const category = await admin.agent
      .post('/api/v1/categories')
      .send({ name: 'Audit cables' })
      .expect(201);
    await admin.agent
      .patch(`/api/v1/categories/${category.body.data.id}`)
      .send({ name: 'Audit cables & leads' })
      .expect(200);

    const all = await admin.agent.get('/api/v1/activity?limit=100').expect(200);
    expect(all.body.total).toBeGreaterThan(0);
    expect(all.body.data[0]).not.toHaveProperty('changes');

    const updates = await admin.agent
      .get(`/api/v1/activity?entity=category&action=update&user=${admin.user.id}`)
      .expect(200);
    expect(updates.body.data).toHaveLength(1);
    expect(updates.body.data[0]).toMatchObject({
      action: 'update',
      entity: 'category',
      entityId: category.body.data.id,
      label: 'Audit cables & leads',
      user: { name: admin.user.name },
      fields: ['name'],
    });

    const byLabel = await admin.agent.get('/api/v1/activity?q=audit cables').expect(200);
    expect(byLabel.body.data.length).toBe(2);

    const byEntity = await admin.agent
      .get(`/api/v1/activity?entityId=${category.body.data.id}`)
      .expect(200);
    expect(byEntity.body.data.map((e) => e.action).sort()).toEqual(['create', 'update']);

    const detail = await admin.agent.get(`/api/v1/activity/${updates.body.data[0].id}`).expect(200);
    expect(detail.body.data.changes).toEqual({
      before: { name: 'Audit cables' },
      after: { name: 'Audit cables & leads' },
    });
  });

  it('is for admins only and validates filters', async () => {
    await staff.agent.get('/api/v1/activity').expect(403);
    await admin.agent.get('/api/v1/activity?entity=spaceship').expect(400);
    await admin.agent.get('/api/v1/activity/0123456789abcdef01234567').expect(404);
  });
});

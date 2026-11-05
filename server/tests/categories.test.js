import { beforeAll, describe, expect, it } from 'vitest';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { createProduct, signInAs, useTestDb } from './helpers.js';

useTestDb();

let admin;
let staff;

beforeAll(async () => {
  admin = await signInAs('admin');
  staff = await signInAs('staff');
});

describe('categories', () => {
  it('lists with product counts for everyone, but only admins can change them', async () => {
    const created = await admin.agent
      .post('/api/v1/categories')
      .send({ name: 'Chargers' })
      .expect(201);
    const id = created.body.data.id;
    await createProduct({ category: id });
    await createProduct({ category: id });
    const deleted = await createProduct({ category: id });
    await admin.agent.delete(`/api/v1/products/${deleted._id}`);

    const list = await staff.agent.get('/api/v1/categories').expect(200);
    expect(list.body.data.find((c) => c.id === id)).toEqual({
      id,
      name: 'Chargers',
      productCount: 2,
    });

    await staff.agent.post('/api/v1/categories').send({ name: 'Nope' }).expect(403);
  });

  it('rejects names that differ only by case', async () => {
    await admin.agent.post('/api/v1/categories').send({ name: 'Earbuds' }).expect(201);
    const res = await admin.agent
      .post('/api/v1/categories')
      .send({ name: ' earbuds ' })
      .expect(409);
    expect(res.body.error.fields).toEqual({ name: 'Already exists' });
  });

  it('renames and logs the change', async () => {
    const { body } = await admin.agent.post('/api/v1/categories').send({ name: 'Adaptors' });
    await admin.agent
      .patch(`/api/v1/categories/${body.data.id}`)
      .send({ name: 'Adapters' })
      .expect(200);
    const log = await ActivityLog.findOne({ entityId: body.data.id, action: 'update' }).lean();
    expect(log.changes).toEqual({ before: { name: 'Adaptors' }, after: { name: 'Adapters' } });
  });

  it('refuses to delete a category that still has products', async () => {
    const { body } = await admin.agent.post('/api/v1/categories').send({ name: 'Cases' });
    await createProduct({ category: body.data.id });
    const res = await admin.agent.delete(`/api/v1/categories/${body.data.id}`).expect(409);
    expect(res.body.error.message).toMatch(/has 1 product/);

    const empty = await admin.agent.post('/api/v1/categories').send({ name: 'Empty one' });
    await admin.agent.delete(`/api/v1/categories/${empty.body.data.id}`).expect(204);
  });
});

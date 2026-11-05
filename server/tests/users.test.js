import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { ActivityLog } from '#src/models/ActivityLog.js';
import { User } from '#src/models/User.js';
import { ensureDemoUsers } from '#src/services/auth.service.js';
import { app, createUser, signIn, signInAs, useTestDb } from './helpers.js';

useTestDb();

let admin;
let adminAgent;

beforeAll(async () => {
  ({ user: admin, agent: adminAgent } = await signInAs('admin'));
});

describe('access', () => {
  it('requires sign-in', async () => {
    await request(app).get('/api/v1/users').expect(401);
  });

  it('is admin-only', async () => {
    const { agent } = await signInAs('staff');
    const res = await agent.get('/api/v1/users').expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    await agent
      .post('/api/v1/users')
      .send({ name: 'Sneaky', email: 'sneaky@shop.test', role: 'admin', password: 'password123' })
      .expect(403);
  });
});

describe('GET /users', () => {
  it('paginates, searches and never exposes password hashes', async () => {
    await createUser({ name: 'Zainab Searchable' });
    const res = await adminAgent.get('/api/v1/users?q=searchable&limit=5').expect(200);
    expect(res.body).toMatchObject({ page: 1, limit: 5, total: 1 });
    expect(res.body.data[0].name).toBe('Zainab Searchable');
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash/);
  });

  it('rejects unknown sort fields', async () => {
    await adminAgent.get('/api/v1/users?sort=passwordHash').expect(400);
  });
});

describe('POST /users', () => {
  it('creates a user who can then sign in, and logs it', async () => {
    const res = await adminAgent
      .post('/api/v1/users')
      .send({
        name: 'Priya Shah',
        email: 'Priya@Shop.test',
        role: 'staff',
        password: 'welcome-123',
      })
      .expect(201);
    expect(res.body.data).toMatchObject({ name: 'Priya Shah', email: 'priya@shop.test' });

    await signIn({ email: 'priya@shop.test' }, { password: 'welcome-123' });

    const log = await ActivityLog.findOne({ entity: 'user', entityId: res.body.data.id }).lean();
    expect(log).toMatchObject({ action: 'create', userName: admin.name, label: 'Priya Shah' });
    expect(log.changes.before).toBeNull();
    expect(log.changes.after).toEqual({
      name: 'Priya Shah',
      email: 'priya@shop.test',
      role: 'staff',
      active: true,
    });
  });

  it('rejects duplicate emails with a field error', async () => {
    const existing = await createUser();
    const res = await adminAgent
      .post('/api/v1/users')
      .send({ name: 'Copy', email: existing.email, role: 'staff', password: 'welcome-123' })
      .expect(409);
    expect(res.body.error.fields).toEqual({ email: 'Already in use' });
  });
});

describe('PATCH /users/:id', () => {
  it('logs only the fields that changed', async () => {
    const user = await createUser({ role: 'staff' });
    await adminAgent.patch(`/api/v1/users/${user._id}`).send({ role: 'admin', name: user.name });

    const log = await ActivityLog.findOne({ entityId: user._id, action: 'update' }).lean();
    expect(log.changes).toEqual({ before: { role: 'staff' }, after: { role: 'admin' } });
  });

  it('does not log an update that changes nothing', async () => {
    const user = await createUser();
    await adminAgent.patch(`/api/v1/users/${user._id}`).send({ name: user.name }).expect(200);
    expect(await ActivityLog.countDocuments({ entityId: user._id, action: 'update' })).toBe(0);
  });

  it('signs out a user as soon as they are deactivated', async () => {
    const user = await createUser();
    const agent = await signIn(user);
    await adminAgent.patch(`/api/v1/users/${user._id}`).send({ active: false }).expect(200);
    await agent.get('/api/v1/auth/me').expect(401);
    await agent.post('/api/v1/auth/refresh').expect(401);
  });

  it('resets a password without logging the password', async () => {
    const user = await createUser();
    await adminAgent
      .patch(`/api/v1/users/${user._id}`)
      .send({ password: 'reset-by-admin-1' })
      .expect(200);
    await signIn(user, { password: 'reset-by-admin-1' });
    const log = await ActivityLog.findOne({ entityId: user._id, action: 'update' }).lean();
    expect(log.changes.after).toEqual({ password: 'reset by admin' });
  });

  it('stops admins locking themselves out', async () => {
    await adminAgent.patch(`/api/v1/users/${admin._id}`).send({ active: false }).expect(403);
    await adminAgent.patch(`/api/v1/users/${admin._id}`).send({ role: 'staff' }).expect(403);
    expect((await User.findById(admin._id)).active).toBe(true);
  });

  it('protects the shared demo accounts', async () => {
    await ensureDemoUsers();
    const demoAdmin = await User.findOne({ isDemo: true, role: 'admin' });
    const res = await adminAgent
      .patch(`/api/v1/users/${demoAdmin._id}`)
      .send({ active: false })
      .expect(403);
    expect(res.body.error.message).toMatch(/Demo accounts/);
  });

  it('returns 404 for unknown ids and 400 for malformed ones', async () => {
    await adminAgent
      .patch('/api/v1/users/64b7f0f0f0f0f0f0f0f0f0f0')
      .send({ name: 'Nope' })
      .expect(404);
    await adminAgent.patch('/api/v1/users/not-an-id').send({ name: 'Nope' }).expect(400);
  });
});

import crypto from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, inject } from 'vitest';
import { createApp } from '#src/app.js';
import { hashPassword } from '#src/lib/password.js';
import { User } from '#src/models/User.js';

export const app = createApp();
export const PASSWORD = 'correct-horse-battery';

/** Connect this test file to its own database on the shared replica set. */
export function useTestDb() {
  beforeAll(async () => {
    await mongoose.connect(inject('mongoUri'), {
      dbName: `test_${crypto.randomUUID().slice(0, 8)}`,
    });
    await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()));
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

let counter = 0;
export async function createUser({ role = 'staff', password = PASSWORD, ...rest } = {}) {
  counter += 1;
  return User.create({
    name: `${role === 'admin' ? 'Admin' : 'Staff'} ${counter}`,
    email: `${role}${counter}-${crypto.randomUUID().slice(0, 6)}@shop.test`,
    role,
    passwordHash: await hashPassword(password),
    ...rest,
  });
}

/** Supertest agent with auth cookies set, like a signed-in browser. */
export async function signIn(user, { password = PASSWORD, remember = true } = {}) {
  const agent = request.agent(app);
  await agent
    .post('/api/v1/auth/login')
    .send({ email: user.email, password, remember })
    .expect(200);
  return agent;
}

export async function signInAs(role) {
  const user = await createUser({ role });
  return { user, agent: await signIn(user) };
}

/** Parse Set-Cookie headers into { name: { value, attrs } }. */
export function parseCookies(res) {
  const out = {};
  for (const line of res.headers['set-cookie'] ?? []) {
    const [pair, ...attrs] = line.split(';').map((part) => part.trim());
    const [name, ...value] = pair.split('=');
    out[name] = { value: value.join('='), attrs: attrs.map((a) => a.toLowerCase()) };
  }
  return out;
}

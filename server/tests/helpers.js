import crypto from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, inject } from 'vitest';
import { createApp } from '#src/app.js';
import { hashPassword } from '#src/lib/password.js';
import { Category } from '#src/models/Category.js';
import { Product } from '#src/models/Product.js';
import { User } from '#src/models/User.js';
import { COST_FIELDS } from '#src/serializers/visibility.js';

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

/** Every path in `body` whose key reveals cost or profit (see COST_FIELDS). */
export function findCostFields(body, path = '$') {
  if (Array.isArray(body)) return body.flatMap((item, i) => findCostFields(item, `${path}[${i}]`));
  if (!body || typeof body !== 'object') return [];
  return Object.entries(body).flatMap(([key, value]) => [
    ...(COST_FIELDS.includes(key) ? [`${path}.${key}`] : []),
    ...findCostFields(value, `${path}.${key}`),
  ]);
}

let catCounter = 0;
export async function createCategory(name) {
  catCounter += 1;
  return Category.create({
    name: name ?? `Category ${catCounter}-${crypto.randomUUID().slice(0, 4)}`,
  });
}

let productCounter = 0;
/** Insert a product directly (bypasses the API). `stock` here is test setup only. */
export async function createProduct(overrides = {}) {
  productCounter += 1;
  const category = overrides.category ?? (await createCategory())._id;
  return Product.create({
    name: `Test product ${productCounter}`,
    sku: `TST-${productCounter}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    buyingPrice: 500,
    sellingPrice: 1000,
    reorderLevel: 5,
    stock: 20,
    ...overrides,
    category,
  });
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

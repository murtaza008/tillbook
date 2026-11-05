import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '#src/app.js';
import { errorHandler } from '#src/middleware/error.js';
import { validate } from '#src/middleware/validate.js';

describe('app shell', () => {
  const app = createApp();

  it('reports health', async () => {
    const res = await request(app).get('/api/v1/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'down' });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('sets security headers and hides the framework', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('allows only the client origin', async () => {
    const allowed = await request(app).get('/api/v1/health').set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const other = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns the standard error shape for unknown routes', async () => {
    const res = await request(app).get('/api/v1/nope').expect(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'No route for GET /api/v1/nope' },
    });
  });

  it('rejects malformed JSON with a validation error', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('validate middleware', () => {
  const app = express();
  app.use(express.json());
  app.post(
    '/items/:id',
    validate({
      params: z.object({ id: z.string().length(3) }),
      query: z.object({ page: z.coerce.number().int().min(1).default(1) }),
      body: z.object({ sku: z.string().min(1, 'Required') }),
    }),
    (req, res) => res.json(req.valid),
  );
  app.use(errorHandler);

  it('passes parsed values through', async () => {
    const res = await request(app).post('/items/abc?page=2').send({ sku: 'X1' }).expect(200);
    expect(res.body).toEqual({ params: { id: 'abc' }, query: { page: 2 }, body: { sku: 'X1' } });
  });

  it('maps issues to field messages', async () => {
    const res = await request(app).post('/items/abc').send({ sku: '' }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.fields).toEqual({ sku: 'Required' });
  });
});

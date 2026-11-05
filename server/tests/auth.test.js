import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { Session } from '#src/models/Session.js';
import { User } from '#src/models/User.js';
import { ensureDemoUsers } from '#src/services/auth.service.js';
import { PASSWORD, app, createUser, parseCookies, signIn, useTestDb } from './helpers.js';

useTestDb();

const refreshWith = (token) =>
  request(app).post('/api/v1/auth/refresh').set('Cookie', `tb_rt=${token}`);

describe('POST /auth/login', () => {
  it('sets httpOnly cookies and returns the user without secrets', async () => {
    const user = await createUser({ role: 'admin' });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email.toUpperCase(), password: PASSWORD })
      .expect(200);

    expect(res.body.user).toMatchObject({ email: user.email, role: 'admin', name: user.name });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);

    const cookies = parseCookies(res);
    expect(cookies.tb_at.attrs).toEqual(
      expect.arrayContaining(['httponly', 'path=/', 'samesite=lax']),
    );
    expect(cookies.tb_rt.attrs).toEqual(
      expect.arrayContaining(['httponly', 'path=/api/v1/auth', 'samesite=lax']),
    );
    expect(cookies.tb_rt.attrs.some((a) => a.startsWith('max-age='))).toBe(true);

    const fresh = await User.findById(user._id);
    expect(fresh.lastLoginAt).toBeInstanceOf(Date);
  });

  it('makes the refresh cookie a browser-session cookie without "remember me"', async () => {
    const user = await createUser();
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: PASSWORD, remember: false })
      .expect(200);
    const { tb_rt: refresh } = parseCookies(res);
    expect(refresh.attrs.some((a) => a.startsWith('max-age=') || a.startsWith('expires='))).toBe(
      false,
    );
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const user = await createUser();
    const wrong = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'not-the-password' })
      .expect(401);
    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@shop.test', password: 'whatever-it-is' })
      .expect(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('refuses deactivated accounts', async () => {
    const user = await createUser({ active: false });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(401);
    expect(res.body.error.message).toMatch(/deactivated/);
  });

  it('validates the body', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'x' }).expect(400);
    expect(Object.keys(res.body.error.fields)).toEqual(
      expect.arrayContaining(['email', 'password']),
    );
  });
});

describe('GET /auth/me', () => {
  it('requires a session', async () => {
    const res = await request(app).get('/api/v1/auth/me').expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects a forged access token', async () => {
    await request(app).get('/api/v1/auth/me').set('Cookie', 'tb_at=abc.def.ghi').expect(401);
  });

  it('returns the current user', async () => {
    const user = await createUser({ role: 'staff' });
    const agent = await signIn(user);
    const res = await agent.get('/api/v1/auth/me').expect(200);
    expect(res.body.user).toMatchObject({ id: String(user._id), role: 'staff' });
  });

  it('stops working as soon as the user is deactivated', async () => {
    const user = await createUser();
    const agent = await signIn(user);
    await User.updateOne({ _id: user._id }, { active: false });
    await agent.get('/api/v1/auth/me').expect(401);
  });
});

describe('POST /auth/refresh', () => {
  it('rotates the refresh token', async () => {
    const user = await createUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const first = parseCookies(login).tb_rt.value;

    const res = await refreshWith(first).expect(200);
    const second = parseCookies(res).tb_rt.value;
    expect(second).toBeTruthy();
    expect(second).not.toBe(first);
    expect(parseCookies(res).tb_at.value).toBeTruthy();
  });

  it('revokes the session when an old refresh token is replayed', async () => {
    const user = await createUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const t1 = parseCookies(login).tb_rt.value;
    const t2 = parseCookies(await refreshWith(t1).expect(200)).tb_rt.value;
    const t3 = parseCookies(await refreshWith(t2).expect(200)).tb_rt.value;

    // t1 is two rotations old: treated as stolen.
    await refreshWith(t1).expect(401);
    // ...and the legitimate holder of t3 is signed out too.
    await refreshWith(t3).expect(401);

    const session = await Session.findOne({ user: user._id });
    expect(session.revokedReason).toBe('reuse_detected');
  });

  it('accepts the just-rotated token briefly (two tabs refreshing at once)', async () => {
    const user = await createUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const t1 = parseCookies(login).tb_rt.value;
    await refreshWith(t1).expect(200);
    await refreshWith(t1).expect(200);
  });

  it('fails without a cookie and clears cookies', async () => {
    const res = await request(app).post('/api/v1/auth/refresh').expect(401);
    const cookies = parseCookies(res);
    expect(cookies.tb_at.value).toBe('');
  });
});

describe('POST /auth/logout', () => {
  it('ends the session so the refresh token no longer works', async () => {
    const user = await createUser();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const token = parseCookies(login).tb_rt.value;

    await request(app).post('/api/v1/auth/logout').set('Cookie', `tb_rt=${token}`).expect(204);
    await refreshWith(token).expect(401);
  });
});

describe('demo sign-in', () => {
  beforeAll(async () => {
    await ensureDemoUsers();
    await ensureDemoUsers(); // idempotent
  });

  it.each(['admin', 'staff'])('signs in as the %s demo account', async (role) => {
    const res = await request(app).post('/api/v1/auth/demo').send({ role }).expect(200);
    expect(res.body.user).toMatchObject({ role, isDemo: true });
    expect(await User.countDocuments({ isDemo: true, role })).toBe(1);
  });

  it('rejects unknown roles', async () => {
    await request(app).post('/api/v1/auth/demo').send({ role: 'owner' }).expect(400);
  });

  it('does not let demo accounts change their password', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/demo').send({ role: 'admin' }).expect(200);
    const res = await agent
      .post('/api/v1/auth/password')
      .send({
        currentPassword: 'tillbook-demo',
        newPassword: 'hijacked-password',
        confirmPassword: 'hijacked-password',
      })
      .expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});

describe('POST /auth/password', () => {
  it('checks the current password', async () => {
    const agent = await signIn(await createUser());
    await agent
      .post('/api/v1/auth/password')
      .send({
        currentPassword: 'wrong-password',
        newPassword: 'brand-new-password',
        confirmPassword: 'brand-new-password',
      })
      .expect(401);
  });

  it('changes the password and signs out other devices only', async () => {
    const user = await createUser();
    const laptop = await signIn(user);
    const phone = await signIn(user);

    await laptop
      .post('/api/v1/auth/password')
      .send({
        currentPassword: PASSWORD,
        newPassword: 'brand-new-password',
        confirmPassword: 'brand-new-password',
      })
      .expect(204);

    await laptop.post('/api/v1/auth/refresh').expect(200);
    await phone.post('/api/v1/auth/refresh').expect(401);

    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(401);
    await signIn(user, { password: 'brand-new-password' });
  });
});

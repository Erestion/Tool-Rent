import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db.js';

const app = createApp();

beforeEach(async () => {
  await query('TRUNCATE users RESTART IDENTITY CASCADE');
});
afterAll(async () => {
  await pool.end();
});

const valid = { name: 'Олег', email: 'oleg@example.com', password: 'password123' };

describe('POST /api/register', () => {
  it('реєструє користувача та повертає токен', async () => {
    const res = await request(app).post('/api/register').send(valid);
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({ email: 'oleg@example.com', role: 'user' });
    expect(res.body.user.password_hash).toBeUndefined();
  });

  it('зберігає пароль у вигляді хешу', async () => {
    await request(app).post('/api/register').send(valid);
    const { rows } = await query('SELECT password_hash FROM users');
    expect(rows[0].password_hash).not.toBe(valid.password);
    expect(rows[0].password_hash.startsWith('$2')).toBe(true);
  });

  it('відхиляє короткий пароль та некоректний e-mail', async () => {
    const res = await request(app).post('/api/register').send({ name: 'Олег', email: 'bad', password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.fields.email).toBeTruthy();
    expect(res.body.fields.password).toBeTruthy();
  });

  it('відхиляє дубль e-mail', async () => {
    await request(app).post('/api/register').send(valid);
    const res = await request(app).post('/api/register').send(valid);
    expect(res.status).toBe(409);
    expect(res.body.fields.email).toBeTruthy();
  });
});

describe('POST /api/login та захищені маршрути', () => {
  it('видає токен при вірних даних', async () => {
    await request(app).post('/api/register').send(valid);
    const res = await request(app).post('/api/login').send({ email: valid.email, password: valid.password });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
  });

  it('повертає 401 при невірному паролі', async () => {
    await request(app).post('/api/register').send(valid);
    const res = await request(app).post('/api/login').send({ email: valid.email, password: 'wrongpass1' });
    expect(res.status).toBe(401);
  });

  it('GET /api/me недоступний без токена', async () => {
    const res = await request(app).get('/api/me');
    expect(res.status).toBe(401);
  });

  it('GET /api/me працює з токеном, logout повертає 204', async () => {
    const reg = await request(app).post('/api/register').send(valid);
    const auth = { Authorization: `Bearer ${reg.body.token}` };
    const me = await request(app).get('/api/me').set(auth);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(valid.email);
    const out = await request(app).post('/api/logout').set(auth);
    expect(out.status).toBe(204);
  });
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool, query } from '../src/db.js';
import { app, auth, register, resetDb, toolBody } from './helpers.js';

beforeEach(resetDb);
afterAll(async () => {
  await pool.end();
});

async function admin() {
  await register('admin@example.com');
  await query("UPDATE users SET role = 'admin' WHERE email = 'admin@example.com'");
  const res = await request(app).post('/api/login').send({ email: 'admin@example.com', password: 'password123' });
  return res.body.token as string;
}

describe('Модерація (SCRUM-25)', () => {
  it('звичайний користувач не має доступу', async () => {
    const user = await register('user@example.com');
    expect((await request(app).get('/api/admin/tools').set(auth(user))).status).toBe(403);
  });

  it('схвалення показує в каталозі, зняття прибирає і власник не обходить перевірку', async () => {
    const owner = await register('owner@example.com');
    const boss = await admin();
    const id = (await request(app).post('/api/tools').set(auth(owner)).send(await toolBody())).body.tool.id;
    await query("UPDATE tools SET status = 'pending' WHERE id = $1", [id]);

    const queue = await request(app).get('/api/admin/tools').set(auth(boss));
    expect(queue.body.tools.map((t: { id: number }) => t.id)).toEqual([id]);
    expect((await request(app).patch(`/api/admin/tools/${id}/approve`).set(auth(boss))).status).toBe(200);
    expect((await request(app).get('/api/tools')).body.total).toBe(1);

    expect((await request(app).patch(`/api/admin/tools/${id}/remove`).set(auth(boss))).status).toBe(200);
    expect((await request(app).get('/api/tools')).body.total).toBe(0);
    expect((await request(app).patch(`/api/tools/${id}/unpublish`).set(auth(owner))).status).toBe(409);
    const republish = await request(app).patch(`/api/tools/${id}/publish`).set(auth(owner));
    expect(republish.body.tool.status).toBe('pending');
  });
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/db.js';
import { app, auth, createActiveTool, register, resetDb, toolBody } from './helpers.js';

beforeEach(resetDb);
afterAll(async () => {
  await pool.end();
});

describe('PUT /api/tools/:id (SCRUM-24)', () => {
  it('власник змінює дані та фото', async () => {
    const owner = await register('owner@example.com');
    const id = await createActiveTool(owner);
    const body = { ...(await toolBody()), title: 'Нова назва', price_per_day: 300, photos: ['https://example.com/new.jpg'] };
    const res = await request(app).put(`/api/tools/${id}`).set(auth(owner)).send(body);
    expect(res.status).toBe(200);
    const card = await request(app).get(`/api/tools/${id}`).set(auth(owner));
    expect(card.body.tool.title).toBe('Нова назва');
    expect(card.body.tool.photos).toEqual(['https://example.com/new.jpg']);
  });

  it('чужому користувачу 403, некоректні дані 400', async () => {
    const owner = await register('owner@example.com');
    const other = await register('other@example.com');
    const id = await createActiveTool(owner);
    expect((await request(app).put(`/api/tools/${id}`).set(auth(other)).send(await toolBody())).status).toBe(403);
    const bad = await request(app).put(`/api/tools/${id}`).set(auth(owner)).send({ ...(await toolBody()), title: 'ab' });
    expect(bad.status).toBe(400);
    expect(bad.body.fields.title).toBeTruthy();
  });
});

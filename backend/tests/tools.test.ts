import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db.js';

const app = createApp();
let token = '';
let otherToken = '';
let categoryId = 0;

async function register(email: string) {
  const r = await request(app).post('/api/register').send({ name: 'Тест', email, password: 'password123' });
  return r.body.token as string;
}

const validTool = () => ({
  title: 'Перфоратор Bosch',
  description: 'Потужний',
  category_id: categoryId,
  price_per_day: 250,
  deposit: 1000,
  city: 'Дніпро',
  photos: ['https://example.com/1.jpg', 'https://example.com/2.jpg'],
});

beforeEach(async () => {
  await query('TRUNCATE users RESTART IDENTITY CASCADE');
  token = await register('owner@example.com');
  otherToken = await register('other@example.com');
  categoryId = (await query('SELECT id FROM categories ORDER BY id LIMIT 1')).rows[0].id;
});
afterAll(async () => {
  await pool.end();
});

describe('GET /api/categories', () => {
  it('повертає список категорій', async () => {
    const res = await request(app).get('/api/categories');
    expect(res.status).toBe(200);
    expect(res.body.categories.length).toBeGreaterThanOrEqual(5);
  });
});

describe('POST /api/tools', () => {
  it('потребує авторизації', async () => {
    const res = await request(app).post('/api/tools').send(validTool());
    expect(res.status).toBe(401);
  });

  it('створює оголошення зі статусом pending та фото', async () => {
    const res = await request(app).post('/api/tools').set('Authorization', `Bearer ${token}`).send(validTool());
    expect(res.status).toBe(201);
    expect(res.body.tool.status).toBe('pending');
    const photos = await query('SELECT count(*)::int AS n FROM tool_photos');
    expect(photos.rows[0].n).toBe(2);
  });

  it('валідує обовʼязкові поля', async () => {
    const res = await request(app)
      .post('/api/tools')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'ab', category_id: categoryId, price_per_day: 0, city: '' });
    expect(res.status).toBe(400);
    expect(res.body.fields.title).toBeTruthy();
    expect(res.body.fields.price_per_day).toBeTruthy();
    expect(res.body.fields.city).toBeTruthy();
  });

  it('відхиляє більше 5 фото та неіснуючу категорію', async () => {
    const many = { ...validTool(), photos: Array.from({ length: 6 }, (_, i) => `https://e.com/${i}.jpg`) };
    const r1 = await request(app).post('/api/tools').set('Authorization', `Bearer ${token}`).send(many);
    expect(r1.status).toBe(400);
    const r2 = await request(app).post('/api/tools').set('Authorization', `Bearer ${token}`).send({ ...validTool(), category_id: 99999 });
    expect(r2.status).toBe(400);
  });
});

describe('GET /api/tools та /api/tools/:id', () => {
  async function createTool(t = validTool(), tk = token) {
    return (await request(app).post('/api/tools').set('Authorization', `Bearer ${tk}`).send(t)).body.tool.id as number;
  }

  it('каталог не показує pending-оголошення, показує active', async () => {
    const id = await createTool();
    let res = await request(app).get('/api/tools');
    expect(res.body.total).toBe(0);
    await query("UPDATE tools SET status = 'active' WHERE id = $1", [id]);
    res = await request(app).get('/api/tools');
    expect(res.body.total).toBe(1);
    expect(res.body.tools[0]).toMatchObject({ id, title: 'Перфоратор Bosch', photo: 'https://example.com/1.jpg' });
  });

  it('фільтрує за категорією та пагінує', async () => {
    const cats = (await query('SELECT id FROM categories ORDER BY id LIMIT 2')).rows;
    for (let i = 0; i < 3; i++) await createTool({ ...validTool(), title: `Інструмент ${i}`, category_id: cats[0].id });
    await createTool({ ...validTool(), title: 'Інший', category_id: cats[1].id });
    await query("UPDATE tools SET status = 'active'");
    const byCat = await request(app).get(`/api/tools?category=${cats[0].id}`);
    expect(byCat.body.total).toBe(3);
    const page = await request(app).get('/api/tools?limit=2&page=2');
    expect(page.body.tools.length).toBe(2);
    expect(page.body.total).toBe(4);
  });

  it('картка: active видна всім, pending лише власнику', async () => {
    const id = await createTool();
    expect((await request(app).get(`/api/tools/${id}`)).status).toBe(404);
    expect((await request(app).get(`/api/tools/${id}`).set('Authorization', `Bearer ${otherToken}`)).status).toBe(404);
    const own = await request(app).get(`/api/tools/${id}`).set('Authorization', `Bearer ${token}`);
    expect(own.status).toBe(200);
    expect(own.body.tool.photos).toHaveLength(2);
    await query("UPDATE tools SET status = 'active' WHERE id = $1", [id]);
    const pub = await request(app).get(`/api/tools/${id}`);
    expect(pub.status).toBe(200);
    expect(pub.body.tool).toMatchObject({ title: 'Перфоратор Bosch', owner_name: 'Тест', category_name: expect.any(String) });
  });

  it('неіснуючий інструмент → 404', async () => {
    expect((await request(app).get('/api/tools/99999')).status).toBe(404);
    expect((await request(app).get('/api/tools/abc')).status).toBe(404);
  });
});

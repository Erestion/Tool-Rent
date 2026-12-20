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

describe('Зняття з публікації та видалення (SCRUM-60)', () => {
  async function activeTool() {
    const r = await request(app).post('/api/tools').set('Authorization', `Bearer ${token}`).send(validTool());
    await query("UPDATE tools SET status = 'active' WHERE id = $1", [r.body.tool.id]);
    return r.body.tool.id as number;
  }

  it('власник знімає оголошення з публікації — воно зникає з каталогу', async () => {
    const id = await activeTool();
    const res = await request(app).patch(`/api/tools/${id}/unpublish`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.tool.status).toBe('inactive');
    expect((await request(app).get('/api/tools')).body.total).toBe(0);
    expect((await request(app).get(`/api/tools/${id}`)).status).toBe(404);
    const own = await request(app).get(`/api/tools/${id}`).set('Authorization', `Bearer ${token}`);
    expect(own.body.tool.status).toBe('inactive');
  });

  it('власник видаляє оголошення разом із фото', async () => {
    const id = await activeTool();
    const res = await request(app).delete(`/api/tools/${id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(204);
    expect((await query('SELECT 1 FROM tools WHERE id = $1', [id])).rowCount).toBe(0);
    expect((await query('SELECT 1 FROM tool_photos WHERE tool_id = $1', [id])).rowCount).toBe(0);
  });

  it('чуже оголошення змінити або видалити не можна (403)', async () => {
    const id = await activeTool();
    const del = await request(app).delete(`/api/tools/${id}`).set('Authorization', `Bearer ${otherToken}`);
    const unp = await request(app).patch(`/api/tools/${id}/unpublish`).set('Authorization', `Bearer ${otherToken}`);
    expect(del.status).toBe(403);
    expect(unp.status).toBe(403);
    expect((await query('SELECT status FROM tools WHERE id = $1', [id])).rows[0].status).toBe('active');
  });

  it('без авторизації 401, неіснуюче оголошення 404', async () => {
    const id = await activeTool();
    expect((await request(app).delete(`/api/tools/${id}`)).status).toBe(401);
    expect((await request(app).delete('/api/tools/99999').set('Authorization', `Bearer ${token}`)).status).toBe(404);
  });
});

describe('Мої оголошення та повернення в публікацію (SCRUM-60)', () => {
  it('власник бачить усі свої оголошення, зокрема зняті; чужих не бачить', async () => {
    const a = await request(app).post('/api/tools').set('Authorization', `Bearer ${token}`).send(validTool());
    await request(app).post('/api/tools').set('Authorization', `Bearer ${otherToken}`).send(validTool());
    await request(app).patch(`/api/tools/${a.body.tool.id}/unpublish`).set('Authorization', `Bearer ${token}`);
    const mine = await request(app).get('/api/my/tools').set('Authorization', `Bearer ${token}`);
    expect(mine.status).toBe(200);
    expect(mine.body.tools).toHaveLength(1);
    expect(mine.body.tools[0].status).toBe('inactive');
    expect((await request(app).get('/api/my/tools')).status).toBe(401);
  });

  it('власник повертає оголошення в публікацію, чужий не може (403)', async () => {
    const a = await request(app).post('/api/tools').set('Authorization', `Bearer ${token}`).send(validTool());
    const id = a.body.tool.id;
    await request(app).patch(`/api/tools/${id}/unpublish`).set('Authorization', `Bearer ${token}`);
    expect((await request(app).patch(`/api/tools/${id}/publish`).set('Authorization', `Bearer ${otherToken}`)).status).toBe(403);
    const res = await request(app).patch(`/api/tools/${id}/publish`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(['active', 'pending']).toContain(res.body.tool.status);
  });
});

describe('Пошук та фільтрація (SCRUM-16)', () => {
  beforeEach(async () => {
    const cats = (await query('SELECT id FROM categories ORDER BY id LIMIT 2')).rows;
    const mk = (title: string, city: string, price: number, cat: number) =>
      request(app).post('/api/tools').set('Authorization', `Bearer ${token}`)
        .send({ ...validTool(), title, city, price_per_day: price, category_id: cat });
    await mk('Перфоратор Bosch', 'Дніпро', 250, cats[0].id);
    await mk('Перфоратор Makita', 'Київ', 400, cats[0].id);
    await mk('Плиткоріз', 'Дніпро', 150, cats[1].id);
    await mk('Знижка 50% диск', 'Львів', 100, cats[1].id);
    await query("UPDATE tools SET status = 'active'");
  });
  const get = (qs: string) => request(app).get(`/api/tools?${qs}`);

  it('шукає за назвою без урахування регістру', async () => {
    const res = await get('q=' + encodeURIComponent('перфоратор'));
    expect(res.body.total).toBe(2);
  });

  it('фільтрує за містом та ціною разом із категорією', async () => {
    expect((await get('city=' + encodeURIComponent('дніпро'))).body.total).toBe(2);
    expect((await get('minPrice=200&maxPrice=300')).body.total).toBe(1);
    const cat = (await query('SELECT id FROM categories ORDER BY id LIMIT 1')).rows[0].id;
    const res = await get(`category=${cat}&city=${encodeURIComponent('Дніпро')}&maxPrice=300`);
    expect(res.body.total).toBe(1);
    expect(res.body.tools[0].title).toBe('Перфоратор Bosch');
  });

  it('нічого не знайдено → порожній список, спецсимволи не діють як шаблон', async () => {
    expect((await get('q=' + encodeURIComponent('нема такого'))).body).toMatchObject({ tools: [], total: 0 });
    expect((await get('q=' + encodeURIComponent('%'))).body.total).toBe(1);
    expect((await get('q=' + encodeURIComponent('_'))).body.total).toBe(0);
  });

  it('зберігає пагінацію разом із пошуком', async () => {
    const res = await get('q=' + encodeURIComponent('перфоратор') + '&limit=1&page=2');
    expect(res.body).toMatchObject({ total: 2, page: 2 });
    expect(res.body.tools).toHaveLength(1);
  });

  it('некоректні параметри → 400', async () => {
    expect((await get('minPrice=500&maxPrice=100')).status).toBe(400);
    expect((await get('minPrice=abc')).status).toBe(400);
  });
});

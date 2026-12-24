import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool, query } from '../src/db.js';
import { app, auth, register, resetDb, toolBody } from './helpers.js';

// Наскрізні сценарії (SCRUM-35): повний шлях користувача через API без прямих правок БД,
// крім призначення ролі адміністратора.
let owner = '';
let renter = '';
let admin = '';

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const patch = (path: string, token: string) => request(app).patch(`/api${path}`).set(auth(token));

beforeEach(async () => {
  await resetDb();
  owner = await register('owner@example.com');
  renter = await register('renter@example.com');
  await register('admin@example.com');
  await query("UPDATE users SET role = 'admin' WHERE email = 'admin@example.com'");
  const login = await request(app).post('/api/login').send({ email: 'admin@example.com', password: 'password123' });
  admin = login.body.token;
});
afterAll(async () => {
  await pool.end();
});

describe('Сценарій: оголошення від створення до повернення інструменту', () => {
  it('модерація → пошук → бронювання → підтвердження → видача → повернення', async () => {
    // 1. Власник створює оголошення: до модерації його не бачать у каталозі
    const created = await request(app).post('/api/tools').set(auth(owner)).send(await toolBody());
    expect(created.status).toBe(201);
    const id = created.body.tool.id as number;
    expect(created.body.tool.status).toBe('pending');
    expect((await request(app).get('/api/tools?q=Перфоратор')).body.total).toBe(0);
    expect((await request(app).get('/api/admin/tools').set(auth(renter))).status).toBe(403);

    // 2. Адміністратор схвалює — оголошення з'являється в пошуку
    const queue = await request(app).get('/api/admin/tools?status=pending').set(auth(admin));
    expect(queue.body.tools.map((t: { id: number }) => t.id)).toContain(id);
    expect((await patch(`/admin/tools/${id}/approve`, admin)).status).toBe(200);
    const found = await request(app).get('/api/tools?q=перфоратор&city=дніпро&maxPrice=300');
    expect(found.body.total).toBe(1);

    // 3. Орендар бачить вільний календар і бронює 3 доби
    expect((await request(app).get(`/api/tools/${id}/availability`)).body.busy).toEqual([]);
    const booked = await request(app)
      .post(`/api/tools/${id}/bookings`)
      .set(auth(renter))
      .send({ start_date: day(3), end_date: day(5) });
    expect(booked.status).toBe(201);
    const bookingId = booked.body.booking.id as number;
    expect(Number(booked.body.booking.total_price)).toBe(750);

    // 4. Заявка ще не блокує календар; чужий не може її підтвердити
    expect((await request(app).get(`/api/tools/${id}/availability`)).body.busy).toEqual([]);
    expect((await patch(`/bookings/${bookingId}/confirm`, renter)).status).toBe(403);
    const incoming = await request(app).get('/api/my/tool-bookings').set(auth(owner));
    expect(incoming.body.bookings).toHaveLength(1);

    // 5. Власник підтверджує — дати стають зайнятими, нове бронювання на них неможливе
    expect((await patch(`/bookings/${bookingId}/confirm`, owner)).status).toBe(200);
    expect((await request(app).get(`/api/tools/${id}/availability`)).body.busy).toHaveLength(1);
    const conflict = await request(app)
      .post(`/api/tools/${id}/bookings`)
      .set(auth(admin))
      .send({ start_date: day(4), end_date: day(6) });
    expect(conflict.status).toBe(409);

    // 6. Видача та повернення суворо по порядку
    expect((await patch(`/bookings/${bookingId}/return`, owner)).status).toBe(409);
    expect((await patch(`/bookings/${bookingId}/issue`, owner)).status).toBe(200);
    expect((await patch(`/bookings/${bookingId}/cancel`, renter)).status).toBe(409);
    expect((await patch(`/bookings/${bookingId}/return`, owner)).status).toBe(200);

    const mine = await request(app).get('/api/my/bookings').set(auth(renter));
    expect(mine.body.bookings[0].status).toBe('returned');
  });

  it('скасування орендарем звільняє дати для інших', async () => {
    const created = await request(app).post('/api/tools').set(auth(owner)).send(await toolBody());
    const id = created.body.tool.id as number;
    await patch(`/admin/tools/${id}/approve`, admin);
    const b = await request(app).post(`/api/tools/${id}/bookings`).set(auth(renter)).send({ start_date: day(10), end_date: day(11) });
    await patch(`/bookings/${b.body.booking.id}/confirm`, owner);
    expect((await patch(`/bookings/${b.body.booking.id}/cancel`, renter)).status).toBe(200);
    expect((await request(app).get(`/api/tools/${id}/availability`)).body.busy).toEqual([]);
    const again = await request(app).post(`/api/tools/${id}/bookings`).set(auth(admin)).send({ start_date: day(10), end_date: day(11) });
    expect(again.status).toBe(201);
  });
});

describe('Сценарій: керування оголошенням', () => {
  it('редагування, зняття з публікації, повернення та видалення', async () => {
    const created = await request(app).post('/api/tools').set(auth(owner)).send(await toolBody());
    const id = created.body.tool.id as number;
    await patch(`/admin/tools/${id}/approve`, admin);

    // Чужий не редагує; власник редагує
    const edited = { ...(await toolBody()), title: 'Перфоратор Makita', price_per_day: 300 };
    expect((await request(app).put(`/api/tools/${id}`).set(auth(renter)).send(edited)).status).toBe(403);
    expect((await request(app).put(`/api/tools/${id}`).set(auth(owner)).send(edited)).status).toBe(200);
    expect((await request(app).get(`/api/tools/${id}`).set(auth(owner))).body.tool.title).toBe('Перфоратор Makita');

    // Після редагування за увімкненої модерації оголошення знову очікує схвалення
    expect((await query('SELECT status FROM tools WHERE id = $1', [id])).rows[0].status).toBe('pending');
    await patch(`/admin/tools/${id}/approve`, admin);

    // Знімаємо з публікації: зникає з каталогу, але лишається у «Моїх оголошеннях»
    await patch(`/tools/${id}/unpublish`, owner);
    expect((await request(app).get('/api/tools')).body.total).toBe(0);
    expect((await request(app).get('/api/my/tools').set(auth(owner))).body.tools).toHaveLength(1);
    expect((await request(app).post(`/api/tools/${id}/bookings`).set(auth(renter)).send({ start_date: day(2), end_date: day(3) })).status).toBe(404);

    // Видалення оголошення
    expect((await request(app).delete(`/api/tools/${id}`).set(auth(renter))).status).toBe(403);
    expect((await request(app).delete(`/api/tools/${id}`).set(auth(owner))).status).toBe(204);
    expect((await request(app).get('/api/my/tools').set(auth(owner))).body.tools).toHaveLength(0);
  });

  it('відхилене адміністратором оголошення не потрапляє в каталог', async () => {
    const created = await request(app).post('/api/tools').set(auth(owner)).send(await toolBody());
    const id = created.body.tool.id as number;
    expect((await patch(`/admin/tools/${id}/reject`, admin)).status).toBe(200);
    expect((await request(app).get('/api/tools')).body.total).toBe(0);
    expect((await patch(`/admin/tools/${id}/approve`, admin)).status).toBe(409);
  });
});

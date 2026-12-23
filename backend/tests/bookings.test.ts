import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool, query } from '../src/db.js';
import { app, auth, createActiveTool, register, resetDb } from './helpers.js';

let owner = '';
let renter = '';
let toolId = 0;

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const book = (from: number, to: number, token = renter) =>
  request(app).post(`/api/tools/${toolId}/bookings`).set(auth(token)).send({ start_date: day(from), end_date: day(to) });
const setStatus = (id: number, status: string) => query('UPDATE bookings SET status = $2 WHERE id = $1', [id, status]);

beforeEach(async () => {
  await resetDb();
  owner = await register('owner@example.com');
  renter = await register('renter@example.com');
  toolId = await createActiveTool(owner);
});
afterAll(async () => {
  await pool.end();
});

describe('Бронювання (SCRUM-19)', () => {
  it('рахує вартість за добу включно, застава окремо', async () => {
    const res = await book(5, 7);
    expect(res.status).toBe(201);
    expect(res.body.booking.status).toBe('pending');
    expect(Number(res.body.booking.total_price)).toBe(750);
    expect(Number(res.body.booking.deposit)).toBe(1000);
  });

  it('потребує входу і забороняє бронювати власний інструмент', async () => {
    expect((await request(app).post(`/api/tools/${toolId}/bookings`).send({})).status).toBe(401);
    expect((await book(5, 7, owner)).status).toBe(403);
  });

  it('відхиляє минулі та переплутані дати', async () => {
    expect((await book(-5, -3)).status).toBe(400);
    expect((await book(7, 5)).status).toBe(400);
  });

  it('відхиляє дати, зайняті підтвердженим бронюванням', async () => {
    await setStatus((await book(5, 7)).body.booking.id, 'confirmed');
    expect((await book(7, 9)).status).toBe(409);
    expect((await book(8, 9)).status).toBe(201);
  });
});

describe('Календар доступності (SCRUM-18)', () => {
  it('показує лише підтверджені бронювання', async () => {
    await setStatus((await book(5, 7)).body.booking.id, 'confirmed');
    await book(10, 11);
    const res = await request(app).get(`/api/tools/${toolId}/availability`);
    expect(res.status).toBe(200);
    expect(res.body.busy).toEqual([{ start_date: day(5), end_date: day(7) }]);
  });
});

const act = (id: number, action: string, token = owner) => request(app).patch(`/api/bookings/${id}/${action}`).set(auth(token));

describe('Підтвердження та відхилення (SCRUM-21)', () => {
  it('власник бачить заявку й підтверджує, друга на ті самі дати не проходить', async () => {
    const first = (await book(5, 7)).body.booking.id;
    const second = (await book(6, 8)).body.booking.id;
    const list = await request(app).get('/api/my/tool-bookings').set(auth(owner));
    expect(list.body.bookings).toHaveLength(2);
    expect((await act(first, 'confirm')).status).toBe(200);
    expect((await act(second, 'confirm')).status).toBe(409);
    expect((await act(second, 'reject')).status).toBe(200);
  });

  it('орендар не може підтвердити, інструмент з орендою не видаляється', async () => {
    const id = (await book(5, 7)).body.booking.id;
    expect((await act(id, 'confirm', renter)).status).toBe(403);
    await act(id, 'confirm');
    expect((await request(app).delete(`/api/tools/${toolId}`).set(auth(owner))).status).toBe(409);
  });
});

describe('Мої бронювання та скасування (SCRUM-23)', () => {
  it('орендар бачить своє бронювання, скасування звільняє дати', async () => {
    const id = (await book(5, 7)).body.booking.id;
    await act(id, 'confirm');
    const list = await request(app).get('/api/my/bookings').set(auth(renter));
    expect(list.body.bookings[0]).toMatchObject({ id, status: 'confirmed', start_date: day(5) });
    expect((await act(id, 'cancel', owner)).status).toBe(403);
    expect((await act(id, 'cancel', renter)).status).toBe(200);
    expect((await book(5, 7)).status).toBe(201);
  });

  it('бронювання, що вже почалося, не скасовується', async () => {
    const id = (await book(5, 7)).body.booking.id;
    await query('UPDATE bookings SET start_date = $2 WHERE id = $1', [id, day(-2)]);
    expect((await act(id, 'cancel', renter)).status).toBe(409);
  });
});

describe('Видача та повернення (SCRUM-61)', () => {
  it('статуси змінюються лише по порядку', async () => {
    const id = (await book(5, 7)).body.booking.id;
    expect((await act(id, 'issue')).status).toBe(409);
    await act(id, 'confirm');
    expect((await act(id, 'return')).status).toBe(409);
    expect((await act(id, 'issue')).status).toBe(200);
    expect((await act(id, 'return')).status).toBe(200);
  });
});

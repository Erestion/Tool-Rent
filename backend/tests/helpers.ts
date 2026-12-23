import request from 'supertest';
import { createApp } from '../src/app.js';
import { query } from '../src/db.js';

export const app = createApp();
export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function resetDb() {
  await query('TRUNCATE users RESTART IDENTITY CASCADE');
}

export async function register(email: string) {
  const r = await request(app).post('/api/register').send({ name: 'Тест', email, password: 'password123' });
  return r.body.token as string;
}

export async function toolBody() {
  const category = await query('SELECT id FROM categories ORDER BY id LIMIT 1');
  return {
    title: 'Перфоратор Bosch',
    description: 'Потужний',
    category_id: category.rows[0].id as number,
    price_per_day: 250,
    deposit: 1000,
    city: 'Дніпро',
    photos: ['https://example.com/1.jpg'],
  };
}

export async function createActiveTool(token: string) {
  const r = await request(app).post('/api/tools').set(auth(token)).send(await toolBody());
  const id = r.body.tool.id as number;
  await query("UPDATE tools SET status = 'active' WHERE id = $1", [id]);
  return id;
}

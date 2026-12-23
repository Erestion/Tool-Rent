import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query, transaction } from '../db.js';
import { validationError } from '../validation.js';
import { today } from '../utils.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';

export const toolsRouter = Router();

toolsRouter.get('/categories', async (_req, res) => {
  const { rows } = await query('SELECT id, name FROM categories ORDER BY name');
  res.json({ categories: rows });
});

const listSchema = z.object({
  category: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

toolsRouter.get('/tools', async (req, res) => {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'Некоректні параметри запиту' });
  const { category, q, city, minPrice, maxPrice, page, limit } = parsed.data;
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    return res.status(400).json({ error: 'Мінімальна ціна не може перевищувати максимальну' });
  }

  const params: unknown[] = [];
  let where = "t.status = 'active'";
  if (category) {
    params.push(category);
    where += ` AND t.category_id = $${params.length}`;
  }

  // Екранування спецсимволів LIKE, щоб «%» і «_» шукались як звичайні символи
  const like = (v: string) => `%${v.replace(/[\\%_]/g, '\\$&')}%`;
  if (q) {
    params.push(like(q));
    where += ` AND t.title ILIKE $${params.length}`;
  }
  if (city) {
    params.push(like(city));
    where += ` AND t.city ILIKE $${params.length}`;
  }
  if (minPrice !== undefined) {
    params.push(minPrice);
    where += ` AND t.price_per_day >= $${params.length}`;
  }
  if (maxPrice !== undefined) {
    params.push(maxPrice);
    where += ` AND t.price_per_day <= $${params.length}`;
  }

  const total = await query<{ count: string }>(`SELECT count(*) FROM tools t WHERE ${where}`, params);
  params.push(limit, (page - 1) * limit);
  const { rows } = await query(
    `SELECT t.id, t.title, t.price_per_day, t.city, t.category_id, c.name AS category_name,
            (SELECT url FROM tool_photos p WHERE p.tool_id = t.id ORDER BY position, id LIMIT 1) AS photo
       FROM tools t JOIN categories c ON c.id = t.category_id
      WHERE ${where}
      ORDER BY t.created_at DESC, t.id DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json({ tools: rows, total: Number(total.rows[0].count), page, limit });
});

// Мої оголошення (усі статуси) — SCRUM-60: власник бачить і знятe з публікації
toolsRouter.get('/my/tools', requireAuth, async (req, res) => {
  const { rows } = await query(
    `SELECT t.id, t.title, t.price_per_day, t.city, t.status, t.category_id, c.name AS category_name,
            (SELECT url FROM tool_photos p WHERE p.tool_id = t.id ORDER BY position, id LIMIT 1) AS photo
       FROM tools t JOIN categories c ON c.id = t.category_id
      WHERE t.owner_id = $1
      ORDER BY t.created_at DESC, t.id DESC`,
    [req.user!.id],
  );
  res.json({ tools: rows });
});

toolsRouter.get('/tools/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).json({ error: 'Інструмент не знайдено' });

  const { rows } = await query(
    `SELECT t.id, t.title, t.description, t.price_per_day, t.deposit, t.city, t.status,
            t.category_id, c.name AS category_name, t.owner_id, u.name AS owner_name
       FROM tools t JOIN categories c ON c.id = t.category_id JOIN users u ON u.id = t.owner_id
      WHERE t.id = $1`,
    [id],
  );
  const tool = rows[0];
  if (!tool) return res.status(404).json({ error: 'Інструмент не знайдено' });

  // Неопубліковане оголошення бачить лише власник (модерація — Спринт 3)
  if (tool.status !== 'active') {
    const viewer = tryGetUserId(req.headers.authorization);
    if (viewer !== tool.owner_id) return res.status(404).json({ error: 'Інструмент не знайдено' });
  }

  const photos = await query('SELECT url FROM tool_photos WHERE tool_id = $1 ORDER BY position, id', [id]);
  res.json({ tool: { ...tool, photos: photos.rows.map((p) => p.url) } });
});

function tryGetUserId(header?: string): number | null {
  if (!header?.startsWith('Bearer ')) return null;
  try {
    return (jwt.verify(header.slice(7), config.jwtSecret) as { id: number }).id;
  } catch {
    return null;
  }
}

const createSchema = z.object({
  title: z.string().trim().min(3, 'Назва має містити щонайменше 3 символи').max(150),
  description: z.string().trim().max(5000).default(''),
  category_id: z.coerce.number({ message: 'Оберіть категорію' }).int().positive('Оберіть категорію'),
  price_per_day: z.coerce.number({ message: 'Вкажіть ціну' }).positive('Ціна має бути більшою за 0').max(1_000_000),
  deposit: z.coerce.number().min(0, 'Застава не може бути відʼємною').max(10_000_000).default(0),
  city: z.string().trim().min(2, 'Вкажіть місто').max(100),
  photos: z.array(z.string().trim().url('Некоректне посилання на фото')).max(5, 'Не більше 5 фото').default([]),
});

toolsRouter.post('/tools', requireAuth, async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);
  const d = parsed.data;

  const cat = await query('SELECT 1 FROM categories WHERE id = $1', [d.category_id]);
  if (!cat.rowCount) return res.status(400).json({ error: 'Помилка валідації', fields: { category_id: 'Категорію не знайдено' } });

  const status = config.toolsAutoApprove ? 'active' : 'pending';
  const { rows } = await query<{ id: number }>(
    `INSERT INTO tools (owner_id, category_id, title, description, price_per_day, deposit, city, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [req.user!.id, d.category_id, d.title, d.description, d.price_per_day, d.deposit, d.city, status],
  );
  const toolId = rows[0].id;
  for (const [i, url] of d.photos.entries()) {
    await query('INSERT INTO tool_photos (tool_id, url, position) VALUES ($1,$2,$3)', [toolId, url, i]);
  }
  res.status(201).json({ tool: { id: toolId, status } });
});

// Редагування оголошення (SCRUM-24): лише власник, та сама валідація, що й при створенні
toolsRouter.put('/tools/:id', requireAuth, async (req, res) => {
  const tool = await findOwnTool(req, res);
  if (!tool) return;
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);
  const d = parsed.data;

  const cat = await query('SELECT 1 FROM categories WHERE id = $1', [d.category_id]);
  if (!cat.rowCount) return res.status(400).json({ error: 'Помилка валідації', fields: { category_id: 'Категорію не знайдено' } });

  // За увімкненої модерації змінене активне чи відхилене оголошення перевіряється повторно
  const recheck = tool.status === 'rejected' || (tool.status !== 'pending' && !config.toolsAutoApprove);
  const status = recheck ? 'pending' : tool.status;

  await transaction(async (db) => {
    await db.query(
      `UPDATE tools SET category_id = $2, title = $3, description = $4, price_per_day = $5,
              deposit = $6, city = $7, status = $8 WHERE id = $1`,
      [tool.id, d.category_id, d.title, d.description, d.price_per_day, d.deposit, d.city, status],
    );
    await db.query('DELETE FROM tool_photos WHERE tool_id = $1', [tool.id]);
    for (const [i, url] of d.photos.entries()) {
      await db.query('INSERT INTO tool_photos (tool_id, url, position) VALUES ($1,$2,$3)', [tool.id, url, i]);
    }
  });
  res.json({ tool: { id: tool.id, status } });
});

// Зняття з публікації (SCRUM-60): лише власник
toolsRouter.patch('/tools/:id/unpublish', requireAuth, async (req, res) => {
  const tool = await findOwnTool(req, res);
  if (!tool) return;
  if (tool.status === 'rejected') return res.status(409).json({ error: 'Оголошення відхилене модератором' });
  await query("UPDATE tools SET status = 'inactive' WHERE id = $1", [tool.id]);
  res.json({ tool: { id: tool.id, status: 'inactive' } });
});

// Повернення в публікацію (SCRUM-60): за увімкненої модерації оголошення знову йде на перевірку
toolsRouter.patch('/tools/:id/publish', requireAuth, async (req, res) => {
  const tool = await findOwnTool(req, res);
  if (!tool) return;
  const status = config.toolsAutoApprove && tool.status !== 'rejected' ? 'active' : 'pending';
  await query('UPDATE tools SET status = $2 WHERE id = $1', [tool.id, status]);
  res.json({ tool: { id: tool.id, status } });
});

// Видалення оголошення (SCRUM-60): лише власник; фото видаляються каскадом
toolsRouter.delete('/tools/:id', requireAuth, async (req, res) => {
  const tool = await findOwnTool(req, res);
  if (!tool) return;
  const active = await query(
    `SELECT 1 FROM bookings WHERE tool_id = $1
       AND (status = 'issued' OR (status = 'confirmed' AND end_date >= $2))`,
    [tool.id, today()],
  );
  if (active.rowCount) return res.status(409).json({ error: 'Є активні бронювання: зніміть оголошення з публікації' });
  await query('DELETE FROM tools WHERE id = $1', [tool.id]);
  res.status(204).end();
});

async function findOwnTool(req: import('express').Request, res: import('express').Response) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(404).json({ error: 'Інструмент не знайдено' });
    return null;
  }
  const { rows } = await query<{ id: number; owner_id: number; status: string }>('SELECT id, owner_id, status FROM tools WHERE id = $1', [id]);
  const tool = rows[0];
  if (!tool) {
    res.status(404).json({ error: 'Інструмент не знайдено' });
    return null;
  }
  if (tool.owner_id !== req.user!.id) {
    res.status(403).json({ error: 'Ви можете змінювати лише власні оголошення' });
    return null;
  }
  return tool;
}

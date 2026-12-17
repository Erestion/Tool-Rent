import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query } from '../db.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, "Ім'я має містити щонайменше 2 символи").max(100),
  email: z.string().trim().toLowerCase().email('Некоректний e-mail'),
  password: z.string().min(8, 'Пароль має містити щонайменше 8 символів').max(72),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Некоректний e-mail'),
  password: z.string().min(1, 'Вкажіть пароль'),
});

function formatErrors(error: z.ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

function signToken(user: { id: number; role: string }) {
  return jwt.sign({ id: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Помилка валідації', fields: formatErrors(parsed.error) });
  }
  const { name, email, password } = parsed.data;

  const existing = await query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (existing.rowCount) {
    return res.status(409).json({ error: 'Помилка валідації', fields: { email: 'Цей e-mail вже зареєстровано' } });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const { rows } = await query<{ id: number; name: string; email: string; role: string }>(
    'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, role',
    [name, email, passwordHash],
  );
  const user = rows[0];
  return res.status(201).json({ user, token: signToken(user) });
});

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Помилка валідації', fields: formatErrors(parsed.error) });
  }
  const { email, password } = parsed.data;

  const { rows } = await query<{ id: number; name: string; email: string; role: string; password_hash: string }>(
    'SELECT id, name, email, role, password_hash FROM users WHERE email = $1',
    [email],
  );
  const row = rows[0];
  const ok = row ? await bcrypt.compare(password, row.password_hash) : false;
  if (!row || !ok) {
    return res.status(401).json({ error: 'Невірний e-mail або пароль' });
  }
  const user = { id: row.id, name: row.name, email: row.email, role: row.role };
  return res.json({ user, token: signToken(user) });
});

// JWT не зберігається на сервері: вихід = клієнт видаляє токен. Ендпоінт потрібен для єдиного API-контракту.
authRouter.post('/logout', requireAuth, (_req, res) => {
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const { rows } = await query('SELECT id, name, email, role FROM users WHERE id = $1', [req.user!.id]);
  if (!rows[0]) return res.status(401).json({ error: 'Користувача не знайдено' });
  return res.json({ user: rows[0] });
});

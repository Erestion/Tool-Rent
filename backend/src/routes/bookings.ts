import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { validationError } from '../validation.js';
import { parseId, today } from '../utils.js';

export const bookingsRouter = Router();

const isoDate = z.iso.date('Вкажіть дату у форматі РРРР-ММ-ДД');
const createSchema = z
  .object({ start_date: isoDate, end_date: isoDate })
  .refine((d) => d.start_date >= today(), { path: ['start_date'], message: 'Дата початку вже минула' })
  .refine((d) => d.end_date >= d.start_date, { path: ['end_date'], message: 'Дата завершення раніше за дату початку' })
  .refine((d) => days(d.start_date, d.end_date) <= 365, { path: ['end_date'], message: 'Не більше 365 діб' });

// Обидві межі включно: з 1 по 1 число — одна доба
function days(start: string, end: string) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
}

// Бронювання на обрані дати (SCRUM-19)
bookingsRouter.post('/tools/:id/bookings', requireAuth, async (req, res) => {
  const toolId = parseId(req.params.id);
  const found = toolId
    ? await query<{ id: number; owner_id: number; price_per_day: string; deposit: string }>(
        "SELECT id, owner_id, price_per_day, deposit FROM tools WHERE id = $1 AND status = 'active'",
        [toolId],
      )
    : null;
  const tool = found?.rows[0];
  if (!tool) return res.status(404).json({ error: 'Інструмент не знайдено' });
  if (tool.owner_id === req.user!.id) return res.status(403).json({ error: 'Не можна бронювати власний інструмент' });

  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);
  const { start_date, end_date } = parsed.data;

  const busy = await query(
    `SELECT 1 FROM bookings WHERE tool_id = $1 AND status IN ('confirmed', 'issued')
        AND start_date <= $3 AND end_date >= $2`,
    [tool.id, start_date, end_date],
  );
  if (busy.rowCount) return res.status(409).json({ error: 'Інструмент уже заброньовано на ці дати' });

  // Рахуємо в копійках, щоб уникнути похибок дробових чисел
  const total = (Math.round(Number(tool.price_per_day) * 100) * days(start_date, end_date)) / 100;
  const { rows } = await query(
    `INSERT INTO bookings (tool_id, renter_id, start_date, end_date, total_price, deposit)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING id, tool_id, start_date::text, end_date::text, total_price, deposit, status`,
    [tool.id, req.user!.id, start_date, end_date, total, tool.deposit],
  );
  res.status(201).json({ booking: rows[0] });
});

// Зайняті дати для календаря (SCRUM-18): лише підтверджені та видані бронювання
bookingsRouter.get('/tools/:id/availability', async (req, res) => {
  const toolId = parseId(req.params.id);
  const tool = toolId ? await query("SELECT 1 FROM tools WHERE id = $1 AND status = 'active'", [toolId]) : null;
  if (!tool?.rowCount) return res.status(404).json({ error: 'Інструмент не знайдено' });

  const from = today();
  const { rows } = await query(
    `SELECT start_date::text, end_date::text FROM bookings
      WHERE tool_id = $1 AND status IN ('confirmed', 'issued') AND end_date >= $2
      ORDER BY start_date`,
    [toolId, from],
  );
  res.json({ today: from, busy: rows });
});

const listSql = `SELECT b.id, b.tool_id, t.title AS tool_title, b.start_date::text, b.end_date::text,
       b.total_price, b.deposit, b.status`;

// Заявки на мої інструменти (SCRUM-21)
bookingsRouter.get('/my/tool-bookings', requireAuth, async (req, res) => {
  const { rows } = await query(
    `${listSql}, u.name AS renter_name
       FROM bookings b JOIN tools t ON t.id = b.tool_id JOIN users u ON u.id = b.renter_id
      WHERE t.owner_id = $1
      ORDER BY b.created_at DESC, b.id DESC`,
    [req.user!.id],
  );
  res.json({ bookings: rows });
});

type Status = 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'issued' | 'returned';

// Зміна статусу власником інструменту: дозволена лише з указаного попереднього статусу
function ownerAction(action: string, from: Status, to: Status) {
  bookingsRouter.patch(`/bookings/:id/${action}`, requireAuth, async (req, res) => {
    const id = parseId(req.params.id);
    const found = id
      ? await query<{ owner_id: number; status: Status; start_date: string }>(
          `SELECT t.owner_id, b.status, b.start_date::text FROM bookings b JOIN tools t ON t.id = b.tool_id
            WHERE b.id = $1`,
          [id],
        )
      : null;
    const booking = found?.rows[0];
    if (!booking) return res.status(404).json({ error: 'Бронювання не знайдено' });
    if (booking.owner_id !== req.user!.id) return res.status(403).json({ error: 'Це не ваш інструмент' });
    if (booking.status !== from) return res.status(409).json({ error: 'Дія недоступна для поточного статусу' });
    if (to === 'confirmed' && booking.start_date < today()) {
      return res.status(409).json({ error: 'Дата початку вже минула' });
    }
    try {
      // Умова на статус захищає від одночасної зміни (наприклад, скасування орендарем)
      const updated = await query('UPDATE bookings SET status = $2 WHERE id = $1 AND status = $3', [id, to, from]);
      if (!updated.rowCount) return res.status(409).json({ error: 'Дія недоступна для поточного статусу' });
    } catch (e) {
      // 23P01 — порушення обмеження bookings_no_overlap
      if ((e as { code?: string }).code === '23P01') {
        return res.status(409).json({ error: 'Інструмент уже заброньовано на ці дати' });
      }
      throw e;
    }
    res.json({ booking: { id, status: to } });
  });
}

ownerAction('confirm', 'pending', 'confirmed');
ownerAction('reject', 'pending', 'rejected');

// Мої бронювання (SCRUM-23)
bookingsRouter.get('/my/bookings', requireAuth, async (req, res) => {
  const { rows } = await query(
    `${listSql} FROM bookings b JOIN tools t ON t.id = b.tool_id
      WHERE b.renter_id = $1
      ORDER BY b.start_date DESC, b.id DESC`,
    [req.user!.id],
  );
  res.json({ bookings: rows });
});

// Скасувати можна лише бронювання, що ще не розпочалося
bookingsRouter.patch('/bookings/:id/cancel', requireAuth, async (req, res) => {
  const id = parseId(req.params.id);
  const found = id
    ? await query<{ renter_id: number }>('SELECT renter_id FROM bookings WHERE id = $1', [id])
    : null;
  if (!found?.rows[0]) return res.status(404).json({ error: 'Бронювання не знайдено' });
  if (found.rows[0].renter_id !== req.user!.id) return res.status(403).json({ error: 'Це не ваше бронювання' });

  const updated = await query(
    `UPDATE bookings SET status = 'cancelled'
      WHERE id = $1 AND status IN ('pending', 'confirmed') AND start_date > $2`,
    [id, today()],
  );
  if (!updated.rowCount) return res.status(409).json({ error: 'Це бронювання вже не можна скасувати' });
  res.json({ booking: { id, status: 'cancelled' } });
});

// Видача та повернення (SCRUM-61): підтверджено → видано → повернуто
ownerAction('issue', 'confirmed', 'issued');
ownerAction('return', 'issued', 'returned');

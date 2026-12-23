import { Router } from 'express';
import { query } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parseId } from '../utils.js';

// Модерація оголошень (SCRUM-25): доступно лише адміністратору
export const adminRouter = Router();

const guard = [requireAuth, requireRole('admin')];
const statuses = ['pending', 'active', 'rejected', 'inactive'];

adminRouter.get('/admin/tools', ...guard, async (req, res) => {
  const status = String(req.query.status ?? 'pending');
  if (!statuses.includes(status)) return res.status(400).json({ error: 'Некоректні параметри запиту' });
  const { rows } = await query(
    `SELECT t.id, t.title, t.description, t.price_per_day, t.deposit, t.city, t.status,
            c.name AS category_name, u.name AS owner_name,
            (SELECT url FROM tool_photos p WHERE p.tool_id = t.id ORDER BY position, id LIMIT 1) AS photo
       FROM tools t JOIN categories c ON c.id = t.category_id JOIN users u ON u.id = t.owner_id
      WHERE t.status = $1
      ORDER BY t.created_at, t.id`,
    [status],
  );
  res.json({ tools: rows });
});

function moderate(action: string, from: string, to: string) {
  adminRouter.patch(`/admin/tools/:id/${action}`, ...guard, async (req, res) => {
    const id = parseId(req.params.id);
    const found = id ? await query('SELECT 1 FROM tools WHERE id = $1', [id]) : null;
    if (!found?.rowCount) return res.status(404).json({ error: 'Інструмент не знайдено' });
    const updated = await query('UPDATE tools SET status = $2 WHERE id = $1 AND status = $3', [id, to, from]);
    if (!updated.rowCount) return res.status(409).json({ error: 'Дія недоступна для поточного статусу' });
    res.json({ tool: { id, status: to } });
  });
}

moderate('approve', 'pending', 'active');
moderate('reject', 'pending', 'rejected');
moderate('remove', 'active', 'rejected');

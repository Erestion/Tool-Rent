import { pool, query } from './db.js';
import bcrypt from 'bcryptjs';

// Демо-дані для розробки: npm run seed
const owner = { name: 'Демо Орендодавець', email: 'owner@toolrent.test', password: 'password123' };

const tools = [
  ['Перфоратор Bosch GBH 2-26', 'Електроінструмент', 250, 1500, 'Дніпро', 'Потужний перфоратор SDS-plus, комплект бурів.'],
  ['Шуруповерт Makita DDF485', 'Електроінструмент', 150, 800, 'Дніпро', 'Акумуляторний шуруповерт, 2 батареї.'],
  ['Болгарка DeWalt 125 мм', 'Електроінструмент', 120, 700, 'Запоріжжя', 'Кутова шліфмашина з набором дисків.'],
  ['Набір ключів 108 предметів', 'Ручний інструмент', 80, 400, 'Київ', 'Торцеві головки та ключі в кейсі.'],
  ['Бензопила Husqvarna 135', 'Садовий інструмент', 300, 2000, 'Львів', 'Для обрізки дерев та дров.'],
  ['Газонокосарка електрична', 'Садовий інструмент', 180, 900, 'Дніпро', 'Ширина захвату 38 см.'],
  ['Бетономішалка 160 л', 'Будівельне обладнання', 220, 1200, 'Запоріжжя', 'Для замішування бетону та розчину.'],
  ['Лазерний нівелір Bosch', 'Вимірювальні прилади', 140, 1000, 'Київ', 'Самовирівнювальний, 3 лінії.'],
] as const;

async function main() {
  const hash = await bcrypt.hash(owner.password, 10);
  const u = await query<{ id: number }>(
    `INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [owner.name, owner.email, hash],
  );
  const ownerId = u.rows[0].id;
  // Демо-адміністратор для модерації (лише для локальної розробки та демо)
  await query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ('Демо Адмін', 'admin@toolrent.test', $1, 'admin')
     ON CONFLICT (email) DO NOTHING`,
    [hash],
  );
  for (const [title, cat, price, deposit, city, description] of tools) {
    const exists = await query('SELECT 1 FROM tools WHERE title = $1 AND owner_id = $2', [title, ownerId]);
    if (exists.rowCount) continue;
    await query(
      `INSERT INTO tools (owner_id, category_id, title, description, price_per_day, deposit, city, status)
       SELECT $1, id, $2, $3, $4, $5, $6, 'active' FROM categories WHERE name = $7`,
      [ownerId, title, description, price, deposit, city, cat],
    );
  }
  console.log(`Seed done. Demo owner: ${owner.email}, admin: admin@toolrent.test, password: ${owner.password}`);
  await pool.end();
}
main();

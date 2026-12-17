# ToolRent

Веб-сервіс оренди інструменту: орендодавці публікують оголошення, орендарі переглядають каталог і бронюють інструмент, адміністратор модерує оголошення.
Навчальний проєкт з курсу «Agile-методи розробки ПЗ» (команда з 3 осіб, Jira: проєкт SCRUM).

## Стек
- Frontend: React + Vite + TypeScript
- Backend: Node.js, Express, TypeScript, JWT (jsonwebtoken), bcryptjs, zod
- БД: PostgreSQL 16, SQL-міграції через `node-pg-migrate`
- Тести: Vitest + Supertest; CI: GitHub Actions

## Структура
```
backend/    API, міграції (backend/migrations), тести
frontend/   клієнтська частина
```

## Локальний запуск
Потрібні Node.js 22+ та PostgreSQL 16.

1. Створити базу даних:
   ```
   psql -U postgres -c "CREATE DATABASE toolrent"
   psql -U postgres -c "CREATE DATABASE toolrent_test"
   ```
2. Backend:
   ```
   cd backend
   cp .env.example .env      # вкажіть свій пароль Postgres у DATABASE_URL
   npm install
   npm run migrate           # створює таблиці та категорії
   npm run dev               # http://localhost:3000
   ```
3. Frontend (в іншому терміналі):
   ```
   cd frontend
   npm install
   npm run dev               # http://localhost:5173 (запити /api проксуються на :3000)
   ```

## Тести
```
cd backend
DATABASE_URL=postgres://postgres:ПАРОЛЬ@localhost:5432/toolrent_test npm run migrate
DATABASE_URL=postgres://postgres:ПАРОЛЬ@localhost:5432/toolrent_test npm test
```
(у PowerShell: `$env:DATABASE_URL="..."; npm test`). Тести очищають таблицю users, тому використовуйте окрему тестову БД.

## Робочий процес
Гілки `feature/<SCRUM-NN>-короткий-опис` від `main`, pull request, ревʼю іншим учасником, CI має бути зеленим (Definition of Done).

## Демо-дані
```
cd backend
npm run seed    # 8 активних інструментів; демо-орендодавець owner@toolrent.test / password123
```
У `backend/.env` встановіть `TOOLS_AUTO_APPROVE=true`, щоб нові оголошення зʼявлялись у каталозі одразу (до появи модерації у Спринті 3 вони інакше мають статус `pending` і видимі лише власнику).

## API (Спринт 1)
| Метод | Шлях | Опис |
|---|---|---|
| POST | /api/register | Реєстрація, повертає `user` і `token` |
| POST | /api/login | Вхід, повертає `user` і `token` |
| POST | /api/logout | Вихід (потрібен токен; клієнт видаляє токен) |
| GET | /api/me | Поточний користувач |
| GET | /api/categories | Список категорій |
| GET | /api/tools?category=&page=&limit= | Каталог активних оголошень з пагінацією |
| GET | /api/tools/:id | Картка інструменту (неактивну бачить лише власник) |
| POST | /api/tools | Створення оголошення (потрібен токен) |

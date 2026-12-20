# Запуск і розробка

Потрібні: Node.js 22+, PostgreSQL 16, Git. Команди нижче — для PowerShell (Windows).

## 1. База даних
```powershell
psql -U postgres -c "CREATE DATABASE toolrent"
psql -U postgres -c "CREATE DATABASE toolrent_test"
```

## 2. Backend
```powershell
cd backend
Copy-Item .env.example .env     # відкрийте .env і вкажіть свій пароль Postgres у DATABASE_URL
npm install
npm run migrate                 # створює таблиці та категорії
npm run seed                    # (необовʼязково) демо-інструменти
npm run dev                     # http://localhost:3000
```
Демо-орендодавець після `seed`: `owner@toolrent.test` / `password123`.

У `backend/.env` встановіть `TOOLS_AUTO_APPROVE=true`, щоб нові оголошення зʼявлялись у каталозі одразу. Без цього вони мають статус `pending` і видимі лише власнику (модерація буде реалізована у Спринті 3).

## 3. Frontend (в іншому терміналі)
```powershell
cd frontend
npm install
npm run dev                     # http://localhost:5173, запити /api проксуються на :3000
```

## Тести
Тести очищають таблицю `users`, тому використовуйте окрему тестову БД.
```powershell
cd backend
$env:DATABASE_URL = "postgres://postgres:ПАРОЛЬ@localhost:5432/toolrent_test"
npm run migrate
npm test
Remove-Item Env:DATABASE_URL
```

## Робочий процес
1. `git checkout main; git pull`
2. `git checkout -b feature/SCRUM-NN-короткий-опис`
3. Зміни, коміти, `git push -u origin feature/SCRUM-NN-короткий-опис`
4. Pull request у `main`. Мерж можливий, коли CI зелений.

## Примітка про базу даних
Пошук за назвою та містом ігнорує регістр через `ILIKE`. Щоб це працювало для кирилиці, база має бути створена з UTF-8 локаллю (звичайні налаштування PostgreSQL на Windows підходять). Якщо база створена з локаллю `C`, великі й малі літери кирилиці в пошуку розрізнятимуться.

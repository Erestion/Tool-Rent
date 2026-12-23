# API

Базовий шлях: `/api`. Авторизація: заголовок `Authorization: Bearer <token>`. Помилки валідації повертаються як `{ "error": "...", "fields": { "поле": "повідомлення" } }`.

| Метод | Шлях | Опис |
|---|---|---|
| GET | /api/health | Перевірка стану сервера |
| POST | /api/register | Реєстрація (`name`, `email`, `password`), повертає `user` і `token` |
| POST | /api/login | Вхід (`email`, `password`), повертає `user` і `token` |
| POST | /api/logout | Вихід (потрібен токен; клієнт видаляє токен) |
| GET | /api/me | Поточний користувач |
| GET | /api/categories | Список категорій |
| GET | /api/tools?category=&q=&city=&minPrice=&maxPrice=&page=&limit= | Каталог активних оголошень з пагінацією; `q` — пошук за назвою, `city` — місто, `minPrice`/`maxPrice` — ціна за добу (усі фільтри комбінуються, регістр не важливий) |
| GET | /api/tools/:id | Картка інструменту (неактивне оголошення бачить лише власник) |
| POST | /api/tools | Створення оголошення (потрібен токен): `title`, `category_id`, `price_per_day`, `deposit`, `city`, `description`, `photos` (до 5 посилань) |
| PUT | /api/tools/:id | Редагування власного оголошення: ті самі поля й валідація, що й при створенні; фото замінюються повністю. За увімкненої модерації статус стає `pending` |
| PATCH | /api/tools/:id/unpublish | Зняття з публікації (лише власник, інакше 403): статус стає `inactive` |
| PATCH | /api/tools/:id/publish | Повернення в публікацію (лише власник): `active`, а за увімкненої модерації `pending` |
| GET | /api/my/tools | Усі оголошення поточного користувача, зокрема зняті (потрібен токен) |
| DELETE | /api/tools/:id | Видалення оголошення разом із фото (лише власник, інакше 403), відповідь 204; якщо є активна оренда — 409 |
| POST | /api/tools/:id/bookings | Бронювання (потрібен токен): `start_date`, `end_date` (`РРРР-ММ-ДД`, обидві межі включно). Статус `pending`, повертає `total_price` і `deposit`. Зайняті дати — 409, власний інструмент — 403 |
| GET | /api/tools/:id/availability | Календар: `today` (дати до неї недоступні) та `busy` — зайняті діапазони `{start_date, end_date}` з підтверджених і виданих бронювань |
| GET | /api/my/tool-bookings | Заявки на мої інструменти (потрібен токен), з `renter_name` |
| PATCH | /api/bookings/:id/confirm, /reject | Лише власник інструменту, лише для `pending`; перетин дат — 409 |
| GET | /api/my/bookings | Мої бронювання (потрібен токен): статус, дати, сума, застава |
| PATCH | /api/bookings/:id/cancel | Скасування орендарем: лише `pending`/`confirmed`, дата початку пізніше за сьогодні |
| PATCH | /api/bookings/:id/issue, /return | Лише власник: `confirmed` → `issued` → `returned`, інший порядок — 409 |
| GET | /api/admin/tools?status=pending | Черга модерації (лише роль `admin`, інакше 403) |
| PATCH | /api/admin/tools/:id/approve, /reject | Схвалити чи відхилити оголошення `pending` |
| PATCH | /api/admin/tools/:id/remove | Зняти активне оголошення (статус `rejected`) |

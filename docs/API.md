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
| PATCH | /api/tools/:id/unpublish | Зняття з публікації (лише власник, інакше 403): статус стає `inactive` |
| PATCH | /api/tools/:id/publish | Повернення в публікацію (лише власник): `active`, а за увімкненої модерації `pending` |
| GET | /api/my/tools | Усі оголошення поточного користувача, зокрема зняті (потрібен токен) |
| DELETE | /api/tools/:id | Видалення оголошення разом із фото (лише власник, інакше 403), відповідь 204 |

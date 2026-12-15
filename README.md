# Дасторкон — бронь столиков и комнат (PWA)

Node.js без фреймворков, одна зависимость `pg`. Два языка: русский и кыргызский.

## Аккаунты после первого запуска
| Роль | Логин | Пароль |
|---|---|---|
| Администратор | `abduabdu2008` | `abduabdu2008` (переменные `ADMIN_LOGIN`, `ADMIN_PASSWORD`) |
| Редактор заведения «Ала-Тоо» | `demo-editor` | `demo12345` (переменная `DEMO_PASSWORD`) |
| Моноблок «Ала-Тоо» | `demo-kassa` | `demo12345` |
| Остальные 5 заведений | `demo-editor2`…`demo-editor6`, `demo-kassa2`…`demo-kassa6` | `demo12345` |

PIN официантов: Айбек `1111`, Нурай `2222`. Демо-данные можно отключить: `SEED_DEMO=false`.
**Важно:** пароль администратора равен логину и лежит в репозитории. Сделайте репозиторий приватным и поменяйте `ADMIN_PASSWORD` в Render (значение из переменной окружения главнее значения в коде).

## Переменные окружения
`DATABASE_URL` (строка Neon), `ADMIN_LOGIN`, `ADMIN_PASSWORD`, `GOOGLE_CLIENT_ID`, `DEMO_PASSWORD`, `SEED_DEMO`, `PAYMENTS_DEMO`, `CONTACT_PHONE`, `WHATSAPP` (номер без плюса).

## 1. База данных в Neon (бесплатно, не удаляется)
Файлы на бесплатном Render стираются при каждом перезапуске, поэтому данные хранятся в Postgres Neon.
1. Откройте neon.com → **Sign up** (через GitHub или Google).
2. **Create project**: имя `dasturkon`, версия Postgres по умолчанию, регион ближе к Европе (Frankfurt) — Render тоже выбирайте во Frankfurt.
3. На панели проекта нажмите кнопку **Connect**. В окне оставьте ветку `main`, базу `neondb`, роль по умолчанию. Включённый переключатель **Connection pooling** оставьте.
4. Скопируйте строку вида `postgresql://user:pass@ep-xxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require`. Кнопка **Show password** покажет пароль в строке.
5. В Render: сервис → **Environment** → **Add Environment Variable**: `DATABASE_URL` = эта строка → **Save, rebuild and deploy**.
6. В логах Render не должно быть предупреждения «DATABASE_URL не задан». Таблицы создаются сами. Проверка: добавьте блюдо, нажмите **Manual Deploy → Restart** — блюдо должно остаться.
Если ошибка `channel_binding`, удалите `&channel_binding=require` из строки.

## 2. Вход через Google
1. console.cloud.google.com → вверху выберите **New project** → имя `Dastorkon` → Create.
2. Меню → **APIs & Services → OAuth consent screen** (или **Google Auth Platform**) → **Get started**: название приложения, ваш email, аудитория **External**, email для связи → Create.
3. **Clients → Create client** → тип **Web application**.
4. **Authorized JavaScript origins** → Add URI: `https://ВАШ-СЕРВИС.onrender.com` (без слэша в конце, точный адрес из Render). Для проверки на компьютере добавьте ещё `http://localhost:3000`. Поле **Redirect URIs** не нужно.
5. Create → скопируйте **Client ID** (`…apps.googleusercontent.com`). Client secret не нужен.
6. В Render добавьте `GOOGLE_CLIENT_ID` = Client ID → сохраните и дождитесь деплоя.
7. **Audience → Publish app**, чтобы входить мог любой пользователь (для входа нужны только имя, email и фото, проверка Google не требуется). Изменения Google применяет до нескольких минут.
8. Проверка: на странице входа появится кнопка Google. После первого входа сайт попросит имя, фамилию и телефон.
Типичные ошибки: `origin_mismatch` — адрес в пункте 4 не совпадает с адресом сайта; кнопки нет — не задан `GOOGLE_CLIENT_ID`.

## 3. Деплой на Render
Залейте папку в GitHub → Render → **New → Blueprint** (читает `render.yaml`) или **Web Service**: Build `npm install`, Start `node server.js`. Затем задайте переменные из таблицы выше.

## Как подключить заведение (для владельцев)
Страница «Для бизнеса» на главной: звонок или заявка → выезд оператора, замеры и эскиз → построение зала в конструкторе → меню, официанты, взнос → запуск. Заявки приходят в админ-панель.

## Материалы и картинки
Текстуры (`public/textures/*.jpg`) и фото блюд (`public/demo/*.jpg`) сгенерированы скриптом `tools/make_assets.py`, а обложки заведений — `tools/make_covers.py`. Любую картинку можно заменить файлом с тем же именем.

## Проверка
`npm test` (сценарии всех ролей), `node test/google.test.js` (вход через Google с локальным ключом). Для Postgres: `TEST_DATABASE_URL=… npm test`.

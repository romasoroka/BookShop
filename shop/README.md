# RidneShop

React + TypeScript, API на Hono, все в одному Cloudflare Worker. База — Cloudflare D1, нові фото теж у D1, фото зі старого сайту — статичні файли в `public/photos`.
Покупці замовляють без реєстрації. Адмінка: `/admin`, вхід за одним паролем. Змінити його можна в меню адмінки «Змінити пароль».

Забутий пароль: `npx wrangler secret put ADMIN_PASSWORD` з новим значенням. Воно скасовує пароль, заданий в адмінці.

Тексти, головну, сторінки, контакти й оголошення власник міняє в адмінці: «Вигляд сайту». Початковий вміст — `DEFAULT_SITE` у `shared/site.ts`, опубліковані версії — таблиця `site_versions`.

## Локально

```
npm install
cp .dev.vars.example .dev.vars     # впиши ADMIN_PASSWORD; решту можна лишити порожньою
npm run db:local
npm run db:demo                    # демотовари, за бажанням
npm run dev                        # http://localhost:8787
npm test
```

На Windows клонуй у короткий шлях (наприклад `C:\dev`), інакше інструменти впираються в ліміт довжини.

## Публікація

Перед публікацією розпакуй `photos-webp.zip` у `public/photos`: це фото зі старого сайту, у Git їх немає.

```
npx wrangler login
npx wrangler d1 create ridneshop   # id впиши у wrangler.jsonc
npm run db:remote
npx wrangler secret put ADMIN_PASSWORD        # довгий випадковий пароль
npx wrangler secret put TELEGRAM_BOT_TOKEN    # новий: старий був у публічному репозиторії
npx wrangler secret put TELEGRAM_CHAT_ID
npm run deploy
```

## Дані зі старої бази

`DATABASE_URL` — рядок підключення з Supabase. Скрипт лише читає стару базу.

```
npm run import
npx wrangler d1 execute ridneshop --remote --file import.sql
```

`import.sql` містить дані покупців, у Git він не потрапляє. Облікові записи не переносяться: імена й пошта лишаються в замовленнях.

Видалення товару чи фото в адмінці не стирає сам файл. Безкоштовна база вміщує 500 МБ, це кілька тисяч нових фото.

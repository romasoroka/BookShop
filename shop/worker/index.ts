import { Hono } from 'hono'
import { finalPrice, MAX_QTY, validateOrder } from '../shared/shop.ts'
import { cleanSite, DEFAULT_SITE, isPhoto, pagePath, type Site, type SiteVersion } from '../shared/site.ts'
import { STATUSES, type Image, type Order, type OrderForm, type OrderItem, type Product } from '../shared/types.ts'
import { changePassword, isAdmin, login, logout } from './auth.ts'
import { notify } from './telegram.ts'

export interface Env {
  DB: D1Database
  ASSETS: Fetcher
  LIMITER: RateLimit
  ADMIN_PASSWORD?: string
  TELEGRAM_BOT_TOKEN?: string
  TELEGRAM_CHAT_ID?: string
}

interface ProductRow {
  id: number; title: string; author: string; description: string; price: number; discount: number
  best: number; kids: number; available: number; category_id: number; images: string
}

const toProduct = (r: ProductRow): Product => ({
  id: r.id, title: r.title, author: r.author, description: r.description, price: r.price, discount: r.discount,
  best: !!r.best, kids: !!r.kids, available: !!r.available, categoryId: r.category_id, images: JSON.parse(r.images),
})

interface OrderRow {
  id: number; created_at: string; status: string; name: string; phone: string; email: string; address: string
  city: string; postal_code: string; payment_method: string; comment: string; total: number; items: string
}

const toOrder = (r: OrderRow): Order => ({
  id: r.id, createdAt: r.created_at, status: r.status, name: r.name, phone: r.phone, email: r.email,
  address: r.address, city: r.city, postalCode: r.postal_code, paymentMethod: r.payment_method,
  comment: r.comment, total: r.total, items: JSON.parse(r.items),
})

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const app = new Hono<{ Bindings: Env }>()

app.onError((err, c) => {
  if (err instanceof SyntaxError) return c.json({ error: 'Некоректний запит' }, 400)
  console.error(err)
  return c.json({ error: 'Помилка сервера, спробуйте ще раз' }, 500)
})

const limited = async (env: Env, kind: string, ip = 'local') =>
  !(await env.LIMITER.limit({ key: `${kind}:${ip}` })).success

// ---------- Магазин ----------

const LAST_SITE = 'SELECT data FROM site_versions ORDER BY id DESC LIMIT 1'
const published = async (env: Env) => {
  const data = await env.DB.prepare(LAST_SITE).first<string>('data')
  return data ? cleanSite(JSON.parse(data)) : DEFAULT_SITE
}

app.get('/api/catalog', async (c) => {
  const [cats, prods, site] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT id, name FROM categories ORDER BY name'),
    c.env.DB.prepare(
      `SELECT id, title, author, price, discount, best, kids, available, category_id AS categoryId,
              coalesce(images ->> '$[0].thumb', images ->> '$[0].url') AS image
       FROM products ORDER BY id DESC`,
    ),
    c.env.DB.prepare(LAST_SITE),
  ])
  const products = (prods.results as Record<string, unknown>[]).map((p) => ({
    ...p, best: !!p.best, kids: !!p.kids, available: !!p.available,
  }))
  c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=600')
  const saved = site.results[0] as { data: string } | undefined
  const full = saved ? cleanSite(JSON.parse(saved.data)) : DEFAULT_SITE
  // Приховане покупцям не віддаємо.
  const visible: Site = { ...full, blocks: full.blocks.filter((b) => !b.hidden), pages: full.pages.filter((p) => !p.hidden) }
  return c.json({ categories: cats.results, products, site: visible })
})

const findProduct = async (env: Env, id: string) => {
  const row = await env.DB.prepare('SELECT * FROM products WHERE id = ?').bind(Number(id) || 0).first<ProductRow>()
  return row && toProduct(row)
}

app.get('/api/products/:id', async (c) => {
  const product = await findProduct(c.env, c.req.param('id'))
  if (!product) return c.json({ error: 'Товар не знайдено' }, 404)
  c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=600')
  return c.json(product)
})

app.post('/api/orders', async (c) => {
  if (await limited(c.env, 'order', c.req.header('cf-connecting-ip'))) {
    return c.json({ error: 'Забагато спроб. Зачекайте хвилину й спробуйте ще раз.' }, 429)
  }
  const body = await c.req.json<Record<string, unknown>>()
  if (text(body.website)) return c.json({ error: 'Некоректний запит' }, 400) // пастка для ботів

  const form: OrderForm = {
    name: text(body.name), phone: text(body.phone), email: text(body.email), address: text(body.address),
    city: text(body.city), postalCode: text(body.postalCode), paymentMethod: text(body.paymentMethod), comment: text(body.comment),
  }
  const errors = validateOrder(form)
  if (Object.keys(errors).length) return c.json({ error: 'Перевірте дані доставки', fields: errors }, 400)

  const clientKey = text(body.clientKey).slice(0, 64)
  if (!clientKey) return c.json({ error: 'Некоректний запит' }, 400)
  const existing = await c.env.DB.prepare('SELECT id FROM orders WHERE client_key = ?').bind(clientKey).first<{ id: number }>()
  if (existing) return c.json({ id: existing.id })

  const wanted = new Map<number, number>()
  for (const i of Array.isArray(body.items) ? body.items : []) {
    const id = i?.productId, qty = i?.qty
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1) return c.json({ error: 'Некоректний кошик' }, 400)
    wanted.set(id, (wanted.get(id) ?? 0) + qty)
  }
  if (!wanted.size) return c.json({ error: 'Кошик порожній' }, 400)
  if (wanted.size > 90 || [...wanted.values()].some((q) => q > MAX_QTY)) return c.json({ error: 'Завелике замовлення' }, 400)

  // Ціни беремо лише з бази, браузеру не довіряємо.
  const ids = [...wanted.keys()]
  const { results } = await c.env.DB.prepare(
    `SELECT id, title, price, discount FROM products WHERE available = 1 AND id IN (${ids.map(() => '?').join(',')})`,
  ).bind(...ids).all<Pick<ProductRow, 'id' | 'title' | 'price' | 'discount'>>()
  if (results.length !== ids.length) {
    const found = new Set(results.map((r) => r.id))
    return c.json({ error: 'Частини товарів уже немає в наявності', unavailable: ids.filter((i) => !found.has(i)) }, 409)
  }
  const items: OrderItem[] = results.map((p) => ({ productId: p.id, title: p.title, price: finalPrice(p), qty: wanted.get(p.id)! }))
  const total = items.reduce((s, i) => s + i.price * i.qty, 0)
  if (typeof body.total === 'number' && body.total !== total) {
    return c.json({ error: 'Ціни змінилися. Перевірте суму й підтвердьте ще раз.', priceChanged: true }, 409)
  }

  const createdAt = new Date().toISOString()
  const row = await c.env.DB.prepare(
    `INSERT INTO orders (client_key, created_at, status, name, phone, email, address, city, postal_code, payment_method, comment, total, items)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (client_key) DO NOTHING RETURNING id`,
  ).bind(clientKey, createdAt, STATUSES[0], form.name, form.phone, form.email, form.address, form.city, form.postalCode,
    form.paymentMethod, form.comment, total, JSON.stringify(items)).first<{ id: number }>()
  if (!row) {
    const dup = await c.env.DB.prepare('SELECT id FROM orders WHERE client_key = ?').bind(clientKey).first<{ id: number }>()
    return c.json({ id: dup!.id })
  }

  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = c.env
  if (token && chat) {
    const order: Order = { ...form, id: row.id, createdAt, status: STATUSES[0], total, items }
    c.executionCtx.waitUntil(notify(token, chat, order).catch((e) => console.error('Telegram', e)))
  }
  return c.json({ id: row.id }, 201)
})

// ---------- Адмінка ----------

app.post('/api/admin/login', async (c) => {
  if (await limited(c.env, 'login', c.req.header('cf-connecting-ip'))) return c.json({ error: 'Забагато спроб. Зачекайте хвилину.' }, 429)
  const { password } = await c.req.json<{ password?: unknown }>()
  return (await login(c, typeof password === 'string' ? password : '')) ? c.json({ ok: true }) : c.json({ error: 'Неправильний пароль' }, 401)
})

app.use('/api/admin/*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  if (!(await isAdmin(c))) return c.json({ error: 'Потрібен вхід' }, 401)
  await next()
})

app.get('/api/admin/me', (c) => c.json({ ok: true }))
app.post('/api/admin/logout', (c) => { logout(c); return c.json({ ok: true }) })

app.post('/api/admin/password', async (c) => {
  if (await limited(c.env, 'password', c.req.header('cf-connecting-ip'))) return c.json({ error: 'Забагато спроб. Зачекайте хвилину.' }, 429)
  const { current, next } = await c.req.json<{ current?: unknown; next?: unknown }>()
  if (typeof current !== 'string' || typeof next !== 'string' || next.length < 8 || next.length > 200) return c.json({ error: 'Новий пароль має бути від 8 до 200 символів' }, 400)
  return (await changePassword(c, current, next)) ? c.json({ ok: true }) : c.json({ error: 'Поточний пароль неправильний' }, 400)
})

app.get('/api/admin/products', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM products ORDER BY id DESC').all<ProductRow>()
  return c.json(results.map(toProduct))
})

app.post('/api/admin/products', async (c) => {
  const b = await c.req.json<Partial<Product>>()
  const title = text(b.title), author = text(b.author), description = text(b.description)
  const price = Number(b.price), discount = Number(b.discount)
  if (!title || !author) return c.json({ error: 'Вкажіть назву й автора' }, 400)
  if (!Number.isInteger(price) || price < 1 || price > 10_000_00) return c.json({ error: 'Некоректна ціна' }, 400)
  if (!(discount >= 0 && discount <= 100)) return c.json({ error: 'Знижка має бути від 0 до 100' }, 400)
  if (!(await c.env.DB.prepare('SELECT 1 FROM categories WHERE id = ?').bind(Number(b.categoryId) || 0).first())) {
    return c.json({ error: 'Оберіть категорію' }, 400)
  }
  const images: Image[] = (Array.isArray(b.images) ? b.images : [])
    .filter((i) => isPhoto(i?.url))
    .map((i) => (isPhoto(i.thumb) ? { url: i.url, thumb: i.thumb } : { url: i.url }))
  const values = [title, author, description, price, discount, +!!b.best, +!!b.kids, +!!b.available, Number(b.categoryId), JSON.stringify(images)]
  const row = b.id
    ? await c.env.DB.prepare(
        'UPDATE products SET title=?, author=?, description=?, price=?, discount=?, best=?, kids=?, available=?, category_id=?, images=? WHERE id=? RETURNING *',
      ).bind(...values, Number(b.id)).first<ProductRow>()
    : await c.env.DB.prepare(
        'INSERT INTO products (title, author, description, price, discount, best, kids, available, category_id, images) VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING *',
      ).bind(...values).first<ProductRow>()
  return row ? c.json(toProduct(row)) : c.json({ error: 'Товар не знайдено' }, 404)
})

app.delete('/api/admin/products/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM products WHERE id = ?').bind(Number(c.req.param('id'))).run()
  return c.json({ ok: true })
})

const IMAGE_TYPES: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }

app.post('/api/admin/images', async (c) => {
  const type = c.req.header('content-type') ?? ''
  const body = await c.req.arrayBuffer()
  if (!IMAGE_TYPES[type] || !body.byteLength || body.byteLength > 1.5e6) return c.json({ error: 'Потрібне фото до 1,5 МБ' }, 400) // рядок у D1 — до 2 МБ
  const key = `${crypto.randomUUID()}.${IMAGE_TYPES[type]}`
  await c.env.DB.prepare('INSERT INTO photos (key, type, body) VALUES (?, ?, ?)').bind(key, type, body).run()
  return c.json({ url: `/photo/${key}` })
})

app.post('/api/admin/categories', async (c) => {
  const b = await c.req.json<{ id?: number; name?: string }>()
  const name = text(b.name)
  if (!name || name.length > 40) return c.json({ error: 'Назва від 1 до 40 символів' }, 400)
  const row = b.id
    ? await c.env.DB.prepare('UPDATE categories SET name=? WHERE id=? RETURNING id, name').bind(name, Number(b.id)).first()
    : await c.env.DB.prepare('INSERT INTO categories (name) VALUES (?) RETURNING id, name').bind(name).first()
  return row ? c.json(row) : c.json({ error: 'Категорію не знайдено' }, 404)
})

app.get('/api/admin/categories', async (c) =>
  c.json((await c.env.DB.prepare('SELECT id, name FROM categories ORDER BY name').all()).results))

app.delete('/api/admin/categories/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const used = await c.env.DB.prepare('SELECT count(*) AS n FROM products WHERE category_id = ?').bind(id).first<{ n: number }>()
  if (used?.n) return c.json({ error: `У категорії ще ${used.n} товарів. Спершу перенесіть їх.` }, 409)
  await c.env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run()
  return c.json({ ok: true })
})

app.get('/api/admin/orders', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 500').all<OrderRow>()
  return c.json(results.map(toOrder))
})

app.patch('/api/admin/orders/:id', async (c) => {
  const b = await c.req.json<Record<string, unknown>>()
  const status = text(b.status), address = text(b.address), city = text(b.city), postalCode = text(b.postalCode)
  if (!(STATUSES as readonly string[]).includes(status)) return c.json({ error: 'Невідомий статус' }, 400)
  if (!address || address.length > 100 || !city || city.length > 50 || !postalCode || postalCode.length > 20) return c.json({ error: 'Перевірте адресу доставки' }, 400)
  const r = await c.env.DB.prepare('UPDATE orders SET status = ?, address = ?, city = ?, postal_code = ? WHERE id = ?')
    .bind(status, address, city, postalCode, Number(c.req.param('id'))).run()
  return r.meta.changes ? c.json({ ok: true }) : c.json({ error: 'Замовлення не знайдено' }, 404)
})

app.delete('/api/admin/orders/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(Number(c.req.param('id'))).run()
  return c.json({ ok: true })
})

// ---------- Редактор сайту ----------

const KEEP_VERSIONS = 30

app.get('/api/admin/site', async (c) => {
  const draft = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'site_draft'").first<string>('value')
  const live = await published(c.env)
  const { results } = await c.env.DB.prepare('SELECT id, created_at AS createdAt FROM site_versions ORDER BY id DESC').all<SiteVersion>()
  return c.json({ site: draft ? cleanSite(JSON.parse(draft)) : live, live, hasDraft: !!draft, versions: results })
})

app.get('/api/admin/site/versions/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (id === 0) return c.json(DEFAULT_SITE)
  const data = await c.env.DB.prepare('SELECT data FROM site_versions WHERE id = ?').bind(id).first<string>('data')
  return data ? c.json(cleanSite(JSON.parse(data))) : c.json({ error: 'Версію не знайдено' }, 404)
})

const siteBody = async (req: { json: <T>() => Promise<T> }) => {
  const data = JSON.stringify(cleanSite(await req.json<unknown>()))
  return new TextEncoder().encode(data).length > 1.5e6 ? null : data // рядок у D1 — до 2 МБ
}
const TOO_BIG = { error: 'Забагато тексту на сайті. Скоротіть сторінки.' }

app.put('/api/admin/site/draft', async (c) => {
  const data = await siteBody(c.req)
  if (!data) return c.json(TOO_BIG, 413)
  await c.env.DB.prepare("INSERT INTO settings (key, value) VALUES ('site_draft', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(data).run()
  return c.json({ ok: true })
})

app.delete('/api/admin/site/draft', async (c) => {
  await c.env.DB.prepare("DELETE FROM settings WHERE key = 'site_draft'").run()
  return c.json({ ok: true })
})

app.post('/api/admin/site/publish', async (c) => {
  const data = await siteBody(c.req)
  if (!data) return c.json(TOO_BIG, 413)
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO site_versions (created_at, data) VALUES (?, ?)').bind(new Date().toISOString(), data),
    c.env.DB.prepare("DELETE FROM settings WHERE key = 'site_draft'"),
    c.env.DB.prepare('DELETE FROM site_versions WHERE id NOT IN (SELECT id FROM site_versions ORDER BY id DESC LIMIT ?)').bind(KEEP_VERSIONS),
  ])
  return c.json({ ok: true })
})

app.all('/api/*', (c) => c.json({ error: 'Не знайдено' }, 404))

// ---------- Фото ----------

// Назва файлу унікальна, тому фото кешується назавжди. Кеш Cloudflare працює на власному домені.
app.get('/photo/:key', async (c) => {
  const cached = await caches.default.match(c.req.raw)
  if (cached) return cached
  const photo = await c.env.DB.prepare('SELECT type, body FROM photos WHERE key = ?').bind(c.req.param('key')).first<{ type: string; body: number[] }>()
  if (!photo) return c.text('Не знайдено', 404)
  const res = new Response(new Uint8Array(photo.body), { headers: {
    'Content-Type': photo.type,
    'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
  } })
  c.executionCtx.waitUntil(caches.default.put(c.req.raw, res.clone()))
  return res
})

// ---------- Сторінки для пошуковиків і прев'ю в месенджерах ----------

app.get('/product/:id', async (c) => {
  const page = await c.env.ASSETS.fetch(new URL('/', c.req.url))
  const p = await findProduct(c.env, c.req.param('id'))
  if (!p) return new Response(page.body, { status: 404, headers: page.headers })
  const title = `${p.title} — ${p.author} | RidneShop`
  const description = p.description.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
  const attr = (value: string) => ({ element: (e: Element) => { e.setAttribute('content', value) } })
  const res = new HTMLRewriter()
    .on('title', { element: (e) => { e.setInnerContent(title) } })
    .on('meta[name="description"]', attr(description || title))
    .on('meta[property="og:title"]', attr(title))
    .on('meta[property="og:image"]', attr(new URL(p.images[0]?.url ?? '/logo.png', c.req.url).href))
    .transform(page)
  const out = new Response(res.body, res)
  out.headers.delete('etag')
  return out
})

app.get('/sitemap.xml', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id FROM products').all<{ id: number }>()
  const origin = new URL(c.req.url).origin
  const urls = ['/', '/shop', ...(await published(c.env)).pages.filter((p) => !p.hidden).map(pagePath), ...results.map((r) => `/product/${r.id}`)]
  c.header('Content-Type', 'application/xml')
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${
    urls.map((u) => `<url><loc>${origin}${u}</loc></url>`).join('')}</urlset>`)
})

// Під час оновлення сайту сервер може ще не мати нового файлу й віддати замість нього головну сторінку.
// Її не можна кешувати під адресою скрипта: у відвідувача сайт лишився б порожнім.
app.get('/assets/*', async (c) => {
  const res = await c.env.ASSETS.fetch(c.req.raw)
  if (!res.headers.get('content-type')?.startsWith('text/html')) return res
  return c.text('Не знайдено', 404, { 'Cache-Control': 'no-store' })
})

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw))

export default app

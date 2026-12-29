import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { convert } from '../scripts/import-from-postgres.ts'
import { finalPrice, similar, sortProducts, validateOrder } from '../shared/shop.ts'
import { cleanSite, DEFAULT_SITE, slugify } from '../shared/site.ts'
import { orderMessage } from '../worker/telegram.ts'

const form = { name: 'Оля', phone: '+48 517 922 424', email: '', address: 'Długa 1', city: 'Kraków', postalCode: '30-001', paymentMethod: 'Card', comment: '' }

test('знижка рахується в грошах без похибок', () => {
  assert.equal(finalPrice({ price: 4999, discount: 15 }), 4249)
  assert.equal(finalPrice({ price: 1999, discount: 0 }), 1999)
})

test('сортування: без наявності завжди в кінці, ціна зі знижкою', () => {
  const p = (id: number, price: number, discount = 0, available = true, best = false) => ({ id, price, discount, available, best })
  const list = [p(1, 500), p(2, 1000, 60), p(3, 100, 0, false), p(4, 700, 0, true, true)]
  const ids = (s: string) => sortProducts(list, s).map((x) => x.id)
  assert.deepEqual([ids('cheap'), ids('costly'), ids('new'), ids('')], [[2, 1, 4, 3], [4, 1, 2, 3], [4, 2, 1, 3], [4, 2, 1, 3]])
})

test('схожі: спершу серія й автор, без самої книги і без відсутніх', () => {
  const p = (id: number, categoryId: number, author: string, available = true) => ({ id, categoryId, author, available })
  const all = [p(1, 1, 'А'), p(2, 1, 'Б'), p(3, 2, 'А'), p(4, 1, 'А'), p(5, 1, 'А', false), p(6, 3, 'В')]
  assert.deepEqual(similar(all, all[0]).map((x) => x.id), [4, 2, 3])
})

test('вміст сайту: стандартний не змінюється, небезпечне відкидається', () => {
  assert.deepEqual(cleanSite(DEFAULT_SITE), DEFAULT_SITE)
  const s = cleanSite({
    notice: { on: 1, text: 'x', link: 'javascript:alert(1)' }, contacts: { instagram: '//evil.pl' },
    blocks: [{ type: 'evil' }, { type: 'banner', image: 'data:x', link: '/shop' }, { type: 'products', source: 'toString', limit: 999 }],
    pages: [{ title: 'Оплата' }, { title: 'Оплата' }, { title: 'x', slug: '../Admin' }],
  })
  assert.deepEqual([s.notice.link, s.contacts.instagram, s.blocks.length], ['', '', 2])
  assert.ok(s.blocks[0].type === 'banner' && s.blocks[0].image === '' && s.blocks[1].type === 'products' && s.blocks[1].source === 'new' && s.blocks[1].limit === 24)
  assert.deepEqual(s.pages.map((p) => p.slug), ['about', 'oplata', 'oplata-2', 'admin'])
  assert.deepEqual(cleanSite(null).blocks, [])
  assert.equal(slugify('Доставка й оплата'), 'dostavka-i-oplata')
})

test('перевірка форми', () => {
  assert.deepEqual(validateOrder(form), {})
  assert.deepEqual(Object.keys(validateOrder({ ...form, name: ' ', phone: '123', email: 'x', paymentMethod: 'toString' })).sort(), ['email', 'name', 'paymentMethod', 'phone'])
})

test('Telegram: екранує HTML і не перевищує ліміт', () => {
  const items = Array.from({ length: 80 }, (_, i) => ({ productId: i, title: 'Назва '.repeat(8), price: 100, qty: 1 }))
  const m = orderMessage({ ...form, name: '<b>x</b>', id: 7, createdAt: '', status: '', total: 8000, items })
  assert.ok(m.includes('&lt;b&gt;x&lt;/b&gt;') && m.includes('і ще 55') && m.length < 4096)
})

test('перенесення з Postgres у схему D1', async () => {
  const pg = new PGlite()
  await pg.exec(`
    CREATE TABLE categories (id int, name text);
    CREATE TABLE products (id int, title text, description text, isbestseller bool, isforkids bool, discount float8, author text, price float8, categoryid int, isavailable bool);
    CREATE TABLE productimages (id int, imageurl text, productid int);
    CREATE TABLE aspnetusers (id text, name text, email text);
    CREATE TABLE payments (id int, paymentmethod text);
    CREATE TABLE orders (id int, userid text, orderdate timestamptz, totalprice numeric, status text, shippingaddress text, shippingcity text, shippingpostalcode text, phonenumber text, paymentid int);
    CREATE TABLE orderitems (id int, orderid int, productid int, quantity int, price numeric);
    INSERT INTO categories VALUES (3, 'Казки');
    INSERT INTO products VALUES (9, 'Кобзар; ''подарунок''', '<p>а</p>', true, false, 10, 'Шевченко', 49.99, 3, true);
    INSERT INTO productimages VALUES (2, 'https://a.blob.core.windows.net/c/products/product-9/f.jpg', 9), (1, 'https://x/1.jpg', 9);
    INSERT INTO aspnetusers VALUES ('u', 'Оля', 'o@x.pl'); INSERT INTO payments VALUES (1, 'Card');
    INSERT INTO orders VALUES (5, 'u', '2026-05-01T10:00:00Z', 89.98, 'Замовлено', 'Długa 1', 'Kraków', '30-001', '500', 1);
    INSERT INTO orderitems VALUES (1, 5, 9, 2, 49.99);`)
  const { sql, counts } = await convert(async (s) => (await pg.query(s)).rows as Record<string, unknown>[])
  await pg.close()
  assert.deepEqual(counts, { categories: 1, products: 1, images: 2, orders: 1 })

  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'))
  db.exec(sql)
  const p = db.prepare('SELECT * FROM products').get()!
  assert.equal(p.title, "Кобзар; 'подарунок'")
  assert.equal(p.price, 4999)
  assert.deepEqual(JSON.parse(p.images as string).map((i: { url: string }) => i.url), ['https://x/1.jpg', '/photos/product-9/f.webp'])
  const o = db.prepare('SELECT * FROM orders').get()!
  assert.deepEqual([o.id, o.total, o.name, o.payment_method], [5, 8998, 'Оля', 'Card'])
})

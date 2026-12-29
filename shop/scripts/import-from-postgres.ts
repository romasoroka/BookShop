/**
 * Переносить каталог і замовлення зі старої бази Postgres у файл import.sql для D1.
 *   DATABASE_URL="postgresql://..." npm run import
 *   npx wrangler d1 execute ridneshop --remote --file import.sql
 * Стару базу лише читає. Цільова база має бути порожня.
 */
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

type Row = Record<string, any>
type Query = (sql: string) => Promise<Row[]>

const q = (v: unknown): string =>
  v === null || v === undefined ? 'NULL'
    : typeof v === 'boolean' ? (v ? '1' : '0')
      : typeof v === 'number' ? String(v)
        : `'${String(v).replaceAll('\0', '').replaceAll("'", "''")}'`

const insert = (table: string, row: Row) =>
  `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).map(q).join(', ')});`

const grosze = (v: unknown) => Math.round(Number(v) * 100)

/** Старе фото в Azure → стиснута копія в public/photos: products/product-1/a.jpg → /photos/product-1/a.webp і a.s.webp. */
const photo = (url: string) => {
  const path = /\.blob\.core\.windows\.net\/[^/]+\/products\/(.+)\.\w+$/.exec(url)?.[1]
  return path ? { url: `/photos/${path}.webp`, thumb: `/photos/${path}.s.webp` } : { url }
}

export async function convert(query: Query): Promise<{ sql: string; counts: Record<string, number> }> {
  const categories = await query('SELECT id, name FROM categories ORDER BY id')
  const products = await query('SELECT * FROM products ORDER BY id')
  const images = await query('SELECT productid, imageurl FROM productimages ORDER BY id')
  const orders = await query(`SELECT o.*, u.name AS username, u.email AS useremail, p.paymentmethod
    FROM orders o LEFT JOIN aspnetusers u ON u.id = o.userid LEFT JOIN payments p ON p.id = o.paymentid ORDER BY o.id`)
  const items = await query(`SELECT i.*, p.title FROM orderitems i LEFT JOIN products p ON p.id = i.productid ORDER BY i.id`)

  const out = [
    ...categories.map((c) => insert('categories', { id: c.id, name: c.name })),
    ...products.map((p) => insert('products', {
      id: p.id, title: p.title, author: p.author, description: p.description ?? '', price: grosze(p.price), discount: Number(p.discount),
      best: !!p.isbestseller, kids: !!p.isforkids, available: !!p.isavailable, category_id: p.categoryid,
      images: JSON.stringify(images.filter((i) => i.productid === p.id).map((i) => photo(i.imageurl))),
    })),
    ...orders.map((o) => insert('orders', {
      id: o.id, created_at: new Date(o.orderdate).toISOString(), status: o.status, name: o.username ?? '', phone: o.phonenumber ?? '',
      email: o.useremail ?? '', address: o.shippingaddress ?? '', city: o.shippingcity ?? '', postal_code: o.shippingpostalcode ?? '',
      payment_method: o.paymentmethod ?? '', total: grosze(o.totalprice),
      // Старий сайт зберігав у позиціях ціну без знижки; підсумок замовлення (total) правильний.
      items: JSON.stringify(items.filter((i) => i.orderid === o.id).map((i) => ({
        productId: i.productid, title: i.title ?? `Товар ${i.productid}`, price: grosze(i.price), qty: i.quantity,
      }))),
    })),
  ]
  return { sql: out.join('\n') + '\n', counts: { categories: categories.length, products: products.length, images: images.length, orders: orders.length } }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) throw new Error('Вкажи DATABASE_URL')
  const { default: pg } = await import('pg')
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
  await db.connect()
  try {
    // Пулер Supabase ігнорує параметри з'єднання, тому «лише читання» вмикаємо самою транзакцією.
    await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const { sql, counts } = await convert(async (s) => (await db.query(s)).rows)
    writeFileSync('import.sql', sql)
    console.log('Готово: import.sql', counts)
  } finally { await db.end() }
}

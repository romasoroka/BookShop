/** Не дає опублікувати сайт без фото зі старого сайту: без папки public/photos вони зникли б у покупців. */
import { existsSync, readdirSync } from 'node:fs'

const dir = new URL('../dist/photos/', import.meta.url)
const n = existsSync(dir) ? readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith('.webp')).length : 0
if (n < 3656) {
  console.error(`Знайдено ${n} файлів фото з 3656. Розпакуй photos-webp.zip у public/photos і повтори.`)
  process.exit(1)
}

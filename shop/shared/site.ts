// Вміст сайту, який власник міняє в адмінці. Спільний для браузера й сервера.

export const SOURCES = { new: 'Новинки', best: 'Хіти продажу', sale: 'Товари зі знижкою', category: 'Одна категорія' } as const
export type Source = keyof typeof SOURCES

interface Base { id: string; hidden: boolean; title: string }
export interface BannerBlock extends Base { type: 'banner'; text: string; button: string; link: string; image: string }
export interface ProductsBlock extends Base { type: 'products'; source: Source; categoryId: number; limit: number }
export interface TextBlock extends Base { type: 'text'; html: string }
export interface CategoriesBlock extends Base { type: 'categories' }
export type Block = BannerBlock | ProductsBlock | TextBlock | CategoriesBlock

export interface SitePage { id: string; slug: string; title: string; html: string; hidden: boolean }
export interface Site {
  notice: { on: boolean; text: string; link: string }
  contacts: { phone: string; email: string; instagram: string; instagramName: string; instagramCaption: string }
  blocks: Block[]
  pages: SitePage[]
}
export interface SiteVersion { id: number; createdAt: string }

/** Сторінка «Про нас» є завжди й живе за старою адресою /about. */
export const ABOUT = 'about'
export const pagePath = (p: { slug: string }) => (p.slug === ABOUT ? '/about' : `/info/${p.slug}`)

export const BLOCK_NAMES: Record<Block['type'], string> = { banner: 'Банер', products: 'Добірка книг', categories: 'Категорії', text: 'Текст' }

export const DEFAULT_SITE: Site = {
  notice: { on: false, text: '', link: '' },
  contacts: { phone: '+48 517 922 424', email: 'svitlanabon95@gmail.com', instagram: 'https://www.instagram.com/happy.kids.pl', instagramName: 'HappyKids.pl', instagramCaption: 'Для дітей' },
  blocks: [
    { id: 'banner', type: 'banner', hidden: false, title: 'Книги українською в Польщі', text: 'Казки, розвиваючі книжки та інтерактивні планшети для малюків, а також книги для дорослих. Доставка по всій Польщі, замовлення без реєстрації.', button: 'До магазину', link: '/shop', image: '' },
    { id: 'categories', type: 'categories', hidden: false, title: 'Категорії' },
    { id: 'best', type: 'products', hidden: false, title: 'Хіти продажу', source: 'best', categoryId: 0, limit: 8 },
    { id: 'new', type: 'products', hidden: false, title: 'Новинки', source: 'new', categoryId: 0, limit: 8 },
    { id: 'sale', type: 'products', hidden: false, title: 'Найкращі пропозиції', source: 'sale', categoryId: 0, limit: 8 },
  ],
  pages: [
    { id: 'about', slug: ABOUT, title: 'Про нас', hidden: false, html: '<p>Ми розуміємо важливість доступу до літератури на рідній мові, особливо для тих, хто перебуває далеко від рідного дому. Наша мета – зробити процес замовлення та отримання книг як найпростішим і зручним, щоб ви могли насолоджуватися читанням, незалежно від вашого місця перебування.</p><p>Кожен день ми працюємо над тим, щоб надати вам широкий вибір книг, які вас цікавлять, а також забезпечити швидку та надійну доставку. Наша команда віддає перевагу якісному обслуговуванню та взаємодії з клієнтами, щоб кожен з вас відчував себе особливим.</p><p>Дякуємо вам, нашим клієнтам, за те, що обираєте нас. Ваша підтримка надихає нас на подальші досягнення та розвиток. Разом з вами ми змінюємо світ. Давайте разом продовжимо цей захоплюючий шлях!</p>' },
    // Приховані заготовки: умови магазину має вписати власник.
    { id: 'delivery', slug: 'dostavka-i-oplata', title: 'Доставка й оплата', hidden: true, html: '<h3>Доставка</h3><p>[Впишіть способи доставки, ціну й терміни]</p><h3>Оплата</h3><p>[Впишіть, як можна оплатити]</p>' },
    { id: 'returns', slug: 'povernennia', title: 'Повернення', hidden: true, html: '<h3>Як повернути книгу</h3><p>[Впишіть умови й терміни повернення]</p>' },
    { id: 'faq', slug: 'chasti-pytannia', title: 'Часті питання', hidden: true, html: '<h3>[Питання]</h3><p>[Відповідь]</p>' },
  ],
}

const LETTERS: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ю: 'iu', я: 'ia' }

/** Адреса сторінки з назви латиницею, не така, як у taken. */
export function slugify(title: string, taken: string[] = []): string {
  const base = [...title.toLowerCase()].map((c) => LETTERS[c] ?? c).join('').normalize('NFD').replace(/[^a-z0-9\s-]/g, '').trim().replace(/[\s-]+/g, '-').slice(0, 60) || 'storinka'
  let slug = base
  for (let n = 2; taken.includes(slug); n++) slug = `${base}-${n}`
  return slug
}

/** Дозволяє лише сторінки цього сайту, https, пошту й телефон. */
export const safeLink = (v: string) => (/^(https?:\/\/|mailto:|tel:|\/(?![/\\]))/i.test(v.trim()) ? v.trim() : '')
export const isPhoto = (v: unknown): v is string => typeof v === 'string' && /^(https:\/\/|\/photos?\/)/.test(v)

const obj = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
const arr = (v: unknown) => (Array.isArray(v) ? v : [])
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Приводить дані з браузера до відомої форми: зайві поля й небезпечні посилання відкидаються. */
export function cleanSite(input: unknown): Site {
  const s = obj(input), n = obj(s.notice), k = obj(s.contacts)
  const blocks = arr(s.blocks).slice(0, 30).flatMap((raw): Block[] => {
    const b = obj(raw), base = { id: str(b.id, 40), hidden: !!b.hidden, title: str(b.title, 120) }
    switch (b.type) {
      case 'banner': return [{ ...base, type: 'banner', text: str(b.text, 600), button: str(b.button, 40), link: safeLink(str(b.link, 300)), image: isPhoto(b.image) ? b.image : '' }]
      case 'products': return [{ ...base, type: 'products', source: Object.hasOwn(SOURCES, String(b.source)) ? (b.source as Source) : 'new', categoryId: Number(b.categoryId) || 0, limit: Math.min(24, Math.max(1, Math.round(Number(b.limit)) || 8)) }]
      case 'text': return [{ ...base, type: 'text', html: str(b.html, 100_000) }]
      case 'categories': return [{ ...base, type: 'categories' }]
      default: return []
    }
  })
  const slugs: string[] = []
  const pages = arr(s.pages).slice(0, 30).map((raw): SitePage => {
    const p = obj(raw), title = str(p.title, 80) || 'Без назви'
    const slug = p.slug === ABOUT && !slugs.includes(ABOUT) ? ABOUT : slugify(str(p.slug, 60) || title, [ABOUT, ...slugs])
    slugs.push(slug)
    return { id: str(p.id, 40), slug, title, html: str(p.html, 100_000), hidden: !!p.hidden }
  })
  if (!slugs.includes(ABOUT)) pages.unshift(DEFAULT_SITE.pages[0])
  return {
    notice: { on: !!n.on, text: str(n.text, 200), link: safeLink(str(n.link, 300)) },
    contacts: { phone: str(k.phone, 40), email: str(k.email, 200), instagram: safeLink(str(k.instagram, 300)), instagramName: str(k.instagramName, 60), instagramCaption: str(k.instagramCaption, 60) },
    blocks, pages,
  }
}

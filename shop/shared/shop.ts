import { PAYMENT, type OrderForm } from './types.ts'

/** Ціна зі знижкою, у грошах. Однакова в браузері й на сервері. */
export const finalPrice = (p: { price: number; discount: number }) =>
  Math.round((p.price * (100 - p.discount)) / 100)

const zloty = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' })
export const money = (grosze: number) => zloty.format(grosze / 100)

export const MAX_QTY = 100

export type FormErrors = Partial<Record<keyof OrderForm, string>>

export function validateOrder(f: OrderForm): FormErrors {
  const e: FormErrors = {}
  const required = (k: keyof OrderForm, max: number, msg: string) => {
    if (!f[k].trim()) e[k] = msg
    else if (f[k].length > max) e[k] = `Не більше ${max} символів`
  }
  required('name', 100, "Вкажіть ім'я")
  required('address', 100, 'Вкажіть адресу')
  required('city', 50, 'Вкажіть місто')
  required('postalCode', 20, 'Вкажіть поштовий індекс')
  const digits = f.phone.replace(/\D/g, '').length
  if (!/^\+?[\d\s()-]+$/.test(f.phone.trim()) || digits < 9 || digits > 15) e.phone = 'Некоректний номер телефону'
  if (f.email.trim() && (f.email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()))) e.email = 'Некоректна пошта'
  if (!Object.hasOwn(PAYMENT, f.paymentMethod)) e.paymentMethod = 'Оберіть спосіб оплати'
  if (f.comment.length > 500) e.comment = 'Не більше 500 символів'
  return e
}

type Similar = { id: number; author: string; categoryId: number; available: boolean }

/** Книги в наявності з тієї ж категорії (серії — теж категорії), першими того самого автора; далі решта книг автора. */
export function similar<T extends Similar>(all: T[], to: Similar, limit = 4): T[] {
  const score = (p: T) => (p.categoryId === to.categoryId ? 2 : 0) + (p.author === to.author ? 1 : 0)
  return all.filter((p) => p.id !== to.id && p.available && score(p) > 0).sort((a, b) => score(b) - score(a)).slice(0, limit)
}

export const SORTS = { '': 'Спочатку рекомендовані', new: 'Спочатку новіші', cheap: 'Від дешевших', costly: 'Від дорожчих' } as const

/** Сортує каталог. Книги, яких немає в наявності, завжди в кінці. */
export function sortProducts<T extends { id: number; price: number; discount: number; available: boolean; best: boolean }>(list: T[], sort: string): T[] {
  const by = (a: T, b: T) => {
    if (sort === 'cheap') return finalPrice(a) - finalPrice(b)
    if (sort === 'costly') return finalPrice(b) - finalPrice(a)
    if (sort === 'new') return b.id - a.id
    return Number(b.best) - Number(a.best)
  }
  return [...list].sort((a, b) => Number(b.available) - Number(a.available) || by(a, b) || b.id - a.id)
}

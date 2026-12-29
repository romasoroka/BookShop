import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { MAX_QTY } from '../shared/shop.ts'
import { DEFAULT_SITE, type Site } from '../shared/site.ts'
import type { Catalog, ProductCard } from '../shared/types.ts'
import { api, message } from './api.ts'

type Cart = Record<number, number>
const KEY = 'cart'

function readCart(): Cart {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Cart
    return Object.fromEntries(Object.entries(raw).filter(([id, q]) => Number(id) > 0 && Number.isInteger(q) && q > 0))
  } catch { return {} }
}

interface Store {
  catalog: Catalog | null
  /** Вміст сайту; у вікні перегляду — чернетка з редактора. */
  site: Site | null
  setPreview: (site: Site) => void
  error: string | null
  reload: (fresh?: boolean) => Promise<void>
  lines: { product: ProductCard; qty: number }[]
  count: number
  add: (id: number, qty: number) => void
  setQty: (id: number, qty: number) => void
  clear: () => void
  /** Лише для меню: справжню перевірку робить сервер. */
  admin: boolean
  setAdmin: (on: boolean) => void
}

const Ctx = createContext<Store>(null!)
export const useStore = () => useContext(Ctx)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [preview, setPreview] = useState<Site | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cart, setCart] = useState<Cart>(readCart)
  const [admin, setAdminState] = useState(() => { try { return localStorage.getItem('admin') === '1' } catch { return false } })
  const setAdmin = useCallback((on: boolean) => {
    try { on ? localStorage.setItem('admin', '1') : localStorage.removeItem('admin') } catch { /* меню просто не запам'ятається */ }
    setAdminState(on)
  }, [])

  const reload = useCallback(async (fresh = false) => {
    setError(null)
    try {
      const c = await api<Catalog>('/catalog', fresh ? { cache: 'reload' } : {})
      setCatalog(c.site ? c : { ...c, site: DEFAULT_SITE }) // відповідь старої версії з кешу браузера
    } catch (e) { setError(message(e)) }
  }, [])
  useEffect(() => { void reload() }, [reload])

  // Кошик спільний для всіх вкладок.
  useEffect(() => {
    const sync = (e: StorageEvent) => { if (e.key === KEY || e.key === null) setCart(readCart()) }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const update = useCallback((change: (c: Cart) => Cart) => {
    const next = change(readCart())
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* приватний режим: кошик живе до закриття вкладки */ }
    setCart(next)
  }, [])

  const value = useMemo<Store>(() => {
    const byId = new Map(catalog?.products.map((p) => [p.id, p]))
    const lines = Object.entries(cart).flatMap(([id, qty]) => {
      const product = byId.get(Number(id))
      return product ? [{ product, qty }] : []
    })
    const set = (id: number, qty: number) => update((c) => {
      const next = { ...c }
      if (qty < 1) delete next[id]
      else next[id] = Math.min(qty, MAX_QTY)
      return next
    })
    return {
      catalog, site: preview ?? catalog?.site ?? null, setPreview, error, reload, lines, admin, setAdmin,
      count: (catalog ? lines.map((l) => l.qty) : Object.values(cart)).reduce((a, b) => a + b, 0),
      setQty: set,
      add: (id, qty) => set(id, (readCart()[id] ?? 0) + qty),
      clear: () => update(() => ({})),
    }
  }, [catalog, preview, error, cart, reload, update, admin, setAdmin])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

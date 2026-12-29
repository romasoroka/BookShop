import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'
import { finalPrice, money } from '../shared/shop.ts'
import { safeLink } from '../shared/site.ts'
import type { ProductCard } from '../shared/types.ts'
import { Icon } from './icons.tsx'
import { useStore } from './store.tsx'

export function useTitle(title: string) {
  useEffect(() => { document.title = title === 'RidneShop' ? 'RidneShop — українські книги в Польщі' : `${title} | RidneShop` }, [title])
}

export const Cover = ({ src, alt, className, eager }: { src: string | null; alt: string; className?: string; eager?: boolean }) =>
  src ? <img src={src} alt={alt} className={className} loading={eager ? 'eager' : 'lazy'} decoding="async" /> : <Icon name="book" className="text-muted fs-1" />

export function Card({ p, eager, sale }: { p: ProductCard; eager?: boolean; sale?: boolean }) {
  return (
    <div className="card product-card h-100 shadow-sm border-0">
      {p.discount > 0 && <span className="badge bg-danger position-absolute top-0 start-0 m-2 z-1">-{p.discount}%</span>}
      {p.best && <span className="badge bg-warning text-dark position-absolute top-0 end-0 m-2 z-1" title="Хіт продажу"><Icon name="trophy-fill" /></span>}
      <div className="product-photo p-3"><Cover src={p.image} alt="" eager={eager} /></div>
      <div className="card-body">
        <h6 className="card-title mb-2 fs-6"><Link to={`/product/${p.id}`} className="stretched-link text-reset text-decoration-none">{p.title}</Link></h6>
        <p className="text-muted small mb-0">{p.author}</p>
      </div>
      <div className="card-footer bg-transparent border-0 pb-3">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-2">
          {p.discount > 0 && <span className="text-decoration-line-through text-muted small">{money(p.price)}</span>}
          <span className="price">{money(finalPrice(p))}</span>
        </div>
        {p.available
          ? <Link to={`/product/${p.id}`} tabIndex={-1} aria-hidden="true" className={`btn w-100 fs-6 ${sale ? 'btn-primary' : 'btn-outline-primary'}`}>{sale ? 'Отримати' : 'Детальніше'}</Link>
          : <span className="btn btn-secondary disabled w-100 text-white fs-6">Немає в наявності</span>}
      </div>
    </div>
  )
}

/** Показує вміст, коли каталог завантажено; інакше заглушку або помилку з повтором. */
export function WithCatalog({ children }: { children: ReactNode }) {
  const { catalog, error, reload } = useStore()
  if (catalog) return children
  if (error) return <Notice text={error}><button className="btn btn-primary" onClick={() => void reload()}>Спробувати ще раз</button></Notice>
  return <div className="row" aria-busy="true" aria-label="Завантаження">{Array.from({ length: 8 }, (_, i) => <div key={i} className="col-lg-3 col-md-4 col-6 mb-4"><div className="skeleton" /></div>)}</div>
}

export const Notice = ({ text, children }: { text: string; children?: ReactNode }) => (
  <div className="text-center py-5"><Icon name="book" className="text-muted display-3 mb-3" /><p className="fs-5">{text}</p>{children}</div>
)

/** Картка з темною шапкою — основний блок старого дизайну. */
export const Panel = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <div className="card shadow border-0 mt-4 mb-5">
    <div className="card-header bg-dark bg-gradient py-3 text-center"><h2 className="text-white py-2 mb-0">{title}</h2></div>
    <div className="card-body p-3 p-md-4">{children}</div>
  </div>
)

const ALLOWED = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'DIV', 'SPAN', 'H3', 'H4', 'H5', 'H6'])

/** Описи зберігаються як HTML зі старого редактора: лишаємо тільки просте форматування без атрибутів. */
export function cleanHtml(html: string, links = false): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script, style, iframe, object, template, svg, math').forEach((e) => e.remove())
  for (const el of [...doc.body.querySelectorAll('*')]) {
    if (links && el.tagName === 'A' && safeLink(el.getAttribute('href') ?? '')) {
      const href = safeLink(el.getAttribute('href')!)
      for (const a of [...el.attributes]) el.removeAttribute(a.name)
      el.setAttribute('href', href)
    } else if (ALLOWED.has(el.tagName)) for (const a of [...el.attributes]) el.removeAttribute(a.name)
    else el.replaceWith(...el.childNodes)
  }
  return doc.body.innerHTML
}

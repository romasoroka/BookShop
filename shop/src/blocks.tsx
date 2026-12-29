import { useEffect, useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { sortProducts } from '../shared/shop.ts'
import type { BannerBlock, Block, ProductsBlock, Site, Source } from '../shared/site.ts'
import type { Catalog } from '../shared/types.ts'
import { Icon, type IconName } from './icons.tsx'
import { useStore } from './store.tsx'
import { Card, cleanHtml, Cover } from './ui.tsx'

/** Посилання з адмінки: сторінки сайту відкриваються без перезавантаження. */
export function SmartLink({ to, className, children }: { to: string; className?: string; children: React.ReactNode }) {
  return to.startsWith('/') ? <Link to={to} className={className}>{children}</Link> : <a href={to} className={className}>{children}</a>
}

export function Html({ html, className }: { html: string; className?: string }) {
  const clean = useMemo(() => cleanHtml(html, true), [html])
  return <div className={`site-text ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: clean }} />
}

function Banner({ b, catalog, main }: { b: BannerBlock; catalog: Catalog; main: boolean }) {
  const Title = main ? 'h1' : 'h2'
  const covers = b.image ? [] : sortProducts(catalog.products.filter((p) => p.image && p.available), '').slice(0, 3)
  return (
    <section className="banner mb-4">
      <div className="banner-text">
        {b.title && <Title>{b.title}</Title>}
        {b.text && <p>{b.text}</p>}
        {b.button && b.link && <SmartLink to={b.link} className="btn btn-primary btn-lg">{b.button}</SmartLink>}
      </div>
      {b.image ? <img className="banner-image" src={b.image} alt="" /> : covers.length > 0 && (
        <div className="banner-covers">{covers.map((p) => <Link key={p.id} to={`/product/${p.id}`} aria-label={p.title}><Cover src={p.image} alt="" eager /></Link>)}</div>
      )}
    </section>
  )
}

function CategoryTiles({ title, catalog }: { title: string; catalog: Catalog }) {
  const tiles = useMemo(() => catalog.categories.flatMap((c) => {
    const books = catalog.products.filter((p) => p.available && p.categoryId === c.id)
    return books.length ? [{ ...c, count: books.length, image: books.find((p) => p.image)?.image ?? null }] : []
  }).sort((a, b) => b.count - a.count).slice(0, 12), [catalog])
  if (!tiles.length) return null
  return (
    <section className="mb-5">
      {title && <h2 className="section-title border-bottom pb-2 mb-3"><Icon name="tags" className="me-2 text-primary" />{title}</h2>}
      <div className="tiles">{tiles.map((c) => (
        <Link key={c.id} to={`/shop?cat=${c.id}`} className="tile"><span className="tile-photo"><Cover src={c.image} alt="" /></span><span className="tile-name">{c.name}</span><small className="text-muted">{c.count} в наявності</small></Link>
      ))}</div>
    </section>
  )
}

const LOOK: Record<Source, [IconName, string]> = { best: ['star-fill', 'text-warning'], sale: ['percent', 'text-danger'], new: ['book', 'text-primary'], category: ['bookmark-check', 'text-primary'] }

function Products({ b, catalog, eager }: { b: ProductsBlock; catalog: Catalog; eager: boolean }) {
  const list = useMemo(() => {
    const all = catalog.products
    if (b.source === 'best') return sortProducts(all.filter((p) => p.best), '')
    if (b.source === 'sale') return all.filter((p) => p.discount > 0).sort((x, y) => Number(y.available) - Number(x.available) || y.discount - x.discount)
    return sortProducts(all.filter((p) => p.available && (b.source === 'new' || p.categoryId === b.categoryId)), 'new')
  }, [catalog, b.source, b.categoryId]).slice(0, b.limit)
  if (!list.length) return null
  const [icon, color] = LOOK[b.source]
  const more = b.source === 'category' ? `/shop?cat=${b.categoryId}` : b.source === 'new' ? '/shop?sort=new' : `/shop?${b.source}=1`
  return (
    <section className="row mb-4">
      {b.title && <div className="col-12"><h2 className="section-title border-bottom pb-2 mb-3"><Icon name={icon} className={`me-2 ${color}`} /> {b.title}</h2></div>}
      {list.map((p, i) => <div key={p.id} className={`${list.length === 3 ? 'col-lg-4' : 'col-lg-3'} col-md-4 col-6 mb-4`}><Card p={p} sale={b.source === 'sale'} eager={eager && i < 4} /></div>)}
      <div className="d-flex justify-content-end"><Link className="badge badge-link bg-danger text-decoration-none fs-5 py-2" to={more}>Перейти до магазину</Link></div>
    </section>
  )
}

export function Blocks({ blocks, catalog }: { blocks: Block[]; catalog: Catalog }) {
  const shown = blocks.filter((b) => !b.hidden)
  const main = shown.find((b) => b.type === 'banner')
  const first = shown.find((b) => b.type === 'products')
  return shown.map((b, i) => {
    const key = b.id || i
    if (b.type === 'banner') return <Banner key={key} b={b} catalog={catalog} main={b === main} />
    if (b.type === 'categories') return <CategoryTiles key={key} title={b.title} catalog={catalog} />
    if (b.type === 'products') return <Products key={key} b={b} catalog={catalog} eager={b === first} />
    return <section key={key} className="card shadow-sm border-0 mb-4"><div className="card-body p-4">{b.title && <h2 className="section-title mb-3">{b.title}</h2>}<Html html={b.html} /></div></section>
  })
}

export const PREVIEW = 'site-preview'
export interface PreviewMessage { type: typeof PREVIEW; site: Site; path: string }

/** Усередині вікна перегляду редактора показує чернетку, яку надсилає адмінка. */
export function PreviewBridge() {
  const { setPreview } = useStore()
  const navigate = useNavigate()
  useEffect(() => {
    if (window.name !== PREVIEW || window.parent === window) return
    let path = ''
    const listen = (e: MessageEvent<PreviewMessage>) => {
      if (e.origin !== location.origin || e.source !== window.parent || e.data?.type !== PREVIEW) return
      setPreview(e.data.site)
      if (e.data.path !== path) { path = e.data.path; navigate(path) }
    }
    window.addEventListener('message', listen)
    window.parent.postMessage(PREVIEW, location.origin)
    return () => window.removeEventListener('message', listen)
  }, [])
  return null
}

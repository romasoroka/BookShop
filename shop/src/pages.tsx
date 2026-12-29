import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { finalPrice, MAX_QTY, money, similar, SORTS, sortProducts } from '../shared/shop.ts'
import { ABOUT } from '../shared/site.ts'
import type { Product } from '../shared/types.ts'
import { api, ApiError, message } from './api.ts'
import { Blocks, Html } from './blocks.tsx'
import { useDialogs } from './dialogs.tsx'
import { Icon } from './icons.tsx'
import { useStore } from './store.tsx'
import { Card, cleanHtml, Cover, Notice, useTitle, WithCatalog } from './ui.tsx'

export function Home() {
  useTitle('RidneShop')
  const { catalog, site } = useStore()
  const { success } = useDialogs()
  const location = useLocation(), navigate = useNavigate()
  const order = (location.state as { order?: number } | null)?.order

  useEffect(() => {
    if (!order) return
    void success('Замовлення успішно створено!', <><p>Номер вашого замовлення: <b>#{order}</b></p><p className="mb-0">Наш менеджер зв'яжеться з вами для підтвердження та оплати.</p></>)
      .then((ok) => { if (ok) navigate('/', { replace: true }) })
  }, [order])

  return <div className="mt-4"><WithCatalog>{catalog && site && <Blocks blocks={site.blocks} catalog={catalog} />}</WithCatalog></div>
}

const PAGE = 24

export function Shop() {
  useTitle('Магазин')
  const { catalog } = useStore()
  const [params, setParams] = useSearchParams()
  const [shown, setShown] = useState(PAGE)
  const [openFilters, setOpenFilters] = useState(false)
  const q = params.get('q') ?? '', cat = params.get('cat') ?? ''
  const kids = params.has('kids'), adults = params.has('adults'), best = params.has('best'), sale = params.has('sale'), stock = params.has('stock')
  const sort = params.get('sort') ?? ''

  const set = (key: string, value: string) => {
    setShown(PAGE)
    setParams((prev) => { value ? prev.set(key, value) : prev.delete(key); return prev }, { replace: true })
  }

  const list = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('uk')
    return sortProducts((catalog?.products ?? []).filter((p) =>
      (!cat || p.categoryId === Number(cat)) && (kids === adults || p.kids === kids) && (!best || p.best) && (!sale || p.discount > 0) && (!stock || p.available) &&
      (!needle || `${p.title} ${p.author}`.toLocaleLowerCase('uk').includes(needle))), sort)
  }, [catalog, q, cat, kids, adults, best, sale, stock, sort])

  const active = [cat, kids, adults, best, sale, stock].filter(Boolean).length
  const check = (key: string, on: boolean, label: string) => (
    <div className="form-check"><input className="form-check-input" type="checkbox" id={key} checked={on} onChange={(e) => set(key, e.target.checked ? '1' : '')} /><label className="form-check-label" htmlFor={key}>{label}</label></div>
  )
  const category = (id: string, label: string) => (
    <div key={id} className="form-check py-1"><input className="form-check-input" type="radio" name="category" id={`cat${id}`} checked={cat === id} onChange={() => set('cat', id)} /><label className="form-check-label w-100" htmlFor={`cat${id}`}><Icon name="bookmark-check" className="me-2" />{label}</label></div>
  )
  return (
    <div className="row mb-4 mt-4">
      <div className="col-lg-3 col-md-4 mb-4">
        <button className="btn btn-outline-primary w-100 d-md-none" aria-expanded={openFilters} onClick={() => setOpenFilters(!openFilters)}><Icon name="funnel-fill" className="me-2" />Фільтри{active > 0 && ` (${active})`}</button>
        <div className={`card shadow-sm border-0 p-3 sticky-md-top mt-2 mt-md-0 d-md-flex${openFilters ? '' : ' d-none'}`} style={{ top: 90, maxHeight: 'calc(100vh - 110px)', overflowY: 'auto', zIndex: 1 }}>
          <h5 className="mb-3 d-flex align-items-center"><Icon name="funnel-fill" className="me-2 text-primary" />Фільтри</h5>
          <div className="mb-4">{check('stock', stock, 'Є в наявності')}</div>
          <div className="mb-4">{category('', 'Всі категорії')}{catalog?.categories.map((c) => category(String(c.id), c.name))}</div>
          <div className="mb-4"><h6 className="border-bottom pb-2">Вікова група</h6>{check('kids', kids, 'Для дітей')}{check('adults', adults, 'Для дорослих')}</div>
          <div className="mb-4"><h6 className="border-bottom pb-2">Статус</h6>{check('best', best, 'Хіти продажів')}{check('sale', sale, 'Товари зі знижкою')}</div>
          <button className="btn btn-primary w-100" disabled={!active} onClick={() => { setShown(PAGE); setParams({ ...(q && { q }), ...(sort && { sort }) }, { replace: true }) }}><Icon name="filter-circle" className="me-2" />Скинути</button>
        </div>
      </div>
      <div className="col-lg-9 col-md-8">
        <h1 className="section-title border-bottom pb-2 mb-4 d-flex flex-wrap align-items-center"><Icon name="shop-window" className="me-2 text-primary fs-3" /><span className="fw-bold">Магазин</span>{catalog && <small className="text-muted ms-2 fs-4">({list.length} товарів)</small>}</h1>
        <form className="d-flex mb-4" role="search" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur() }}>
          <input className="form-control me-2" type="search" placeholder="Пошук за назвою або автором" aria-label="Пошук" value={q} onChange={(e) => set('q', e.target.value)} />
          <button className="btn btn-outline-primary">Пошук</button>
        </form>
        <label className="d-flex align-items-center justify-content-end gap-2 mb-3"><span className="text-nowrap">Сортування:</span><select className="form-select form-select-sm w-auto" value={sort} onChange={(e) => set('sort', e.target.value)}>{Object.entries(SORTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
        <WithCatalog>
          {!list.length && <Notice text="Нічого не знайдено. Спробуйте змінити пошук або фільтри." />}
          <div className="row">{list.slice(0, shown).map((p, i) => <div key={p.id} className="col-lg-4 col-6 mb-4"><Card p={p} eager={i < 6} /></div>)}</div>
          {list.length > shown && <div className="text-center"><button className="btn btn-outline-primary btn-lg px-5" onClick={() => setShown(shown + PAGE)}>Показати ще</button></div>}
        </WithCatalog>
      </div>
    </div>
  )
}

export function ProductPage() {
  const id = Number(useParams().id)
  const { catalog, add } = useStore()
  const { toast } = useDialogs()
  const [product, setProduct] = useState<Product | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [photo, setPhoto] = useState(0)
  const [qty, setQty] = useState('1')

  useEffect(() => {
    let live = true
    setProduct(null); setError(null); setPhoto(0); setQty('1')
    api<Product>(`/products/${id}`).then((p) => live && setProduct(p), (e) => live && setError(e))
    return () => { live = false }
  }, [id])

  // Поки вантажиться опис, показуємо те, що вже є в каталозі.
  const card = catalog?.products.find((p) => p.id === id)
  const p = product ?? card
  const html = useMemo(() => (product ? cleanHtml(product.description) : ''), [product])
  useTitle(p?.title ?? 'Товар')

  if (error instanceof ApiError && error.status === 404) return <NotFound />
  if (!p) return error ? <Notice text={message(error)} /> : <div className="skeleton mt-4" aria-busy="true" />

  const images = product?.images ?? []
  const category = catalog?.categories.find((c) => c.id === p.categoryId)
  const go = (step: number) => setPhoto((photo + step + images.length) % images.length)
  const alike = similar(catalog?.products ?? [], p)
  return (
    <>
    <div className="card shadow border-0 mt-4">
      <div className="card-header bg-dark bg-gradient py-4 text-center border-0">
        <h2 className="text-white fw-bold mb-2">{p.title}</h2><p className="text-white-50 mb-0 fs-5">{p.author}</p>
      </div>
      <div className="card-body p-3 p-md-4">
        <div className="row g-4">
          <div className="col-lg-5">
            <div className="gallery">
              <div className="gallery-main"><Cover src={images[photo]?.url ?? card?.image ?? null} alt={p.title} eager /></div>
              {images.length > 1 && (
                <>
                  <button className="gallery-arrow prev" aria-label="Попереднє фото" onClick={() => go(-1)}><Icon name="chevron-left" /></button>
                  <button className="gallery-arrow next" aria-label="Наступне фото" onClick={() => go(1)}><Icon name="chevron-right" /></button>
                  <div className="gallery-thumbs">{images.map((im, i) => <button key={im.url} aria-label={`Фото ${i + 1}`} aria-pressed={i === photo} onClick={() => setPhoto(i)}><Cover src={im.thumb ?? im.url} alt="" /></button>)}</div>
                </>
              )}
            </div>
          </div>
          <div className="col-lg-7 d-flex flex-column">
            <div className="mb-3 d-flex flex-wrap gap-2">
              {category && <Link to={`/shop?cat=${category.id}`} className="badge bg-primary fs-6 p-2 text-decoration-none">{category.name}</Link>}
              {p.best && <span className="badge bg-danger fs-6 p-2">Хіт продажу</span>}
              {p.kids && <span className="badge bg-success fs-6 p-2">Для дітей</span>}
              {p.discount > 0 && <span className="badge bg-warning text-dark fs-6 p-2">Знижка {p.discount}%</span>}
            </div>
            <div className="mb-4 d-flex align-items-center">
              <h3 className={`keep-case mb-0 me-3 ${p.discount > 0 ? 'text-danger' : 'text-primary'}`}>{money(finalPrice(p))}</h3>
              {p.discount > 0 && <h5 className="keep-case text-muted text-decoration-line-through mb-0">{money(p.price)}</h5>}
            </div>
            <h5 className="text-dark mb-4"><Icon name="person-fill" className="text-secondary me-2" />Автор: <span className="text-muted">{p.author}</span></h5>
            <div className="mb-4 flex-grow-1">
              <h5 className="text-dark mb-3">Опис:</h5>
              {error ? <p>{message(error)}</p> : <div className="description text-secondary lh-lg fs-5" dangerouslySetInnerHTML={{ __html: html }} />}
            </div>
            <form id="buy" className="d-flex flex-wrap gap-3 justify-content-between" onSubmit={(e) => {
              e.preventDefault()
              add(p.id, Number(qty))
              toast(<>Додано в кошик. <Link to="/cart">Перейти до кошика</Link></>)
            }}>
              {p.available && (
                <div className="input-group qty">
                  <label htmlFor="qty" className="input-group-text bg-primary text-white fw-semibold"><Icon name="cart3" className="me-2" />Кількість</label>
                  <input id="qty" type="number" required min="1" max={MAX_QTY} value={qty} onChange={(e) => setQty(e.target.value)} className="form-control border-primary text-center py-2 fs-5" />
                </div>
              )}
              <div className="d-grid gap-2 d-sm-flex flex-grow-1 justify-content-sm-end">
                {p.available ? <button className="btn btn-primary btn-lg px-4 py-2 d-none d-md-inline-block"><Icon name="cart-plus" className="me-2" />В кошик</button> : <span className="btn btn-secondary btn-lg disabled">Немає в наявності</span>}
                <Link to="/shop" className="btn btn-outline-secondary btn-lg px-4 py-2"><Icon name="arrow-left" className="me-2" />Назад</Link>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
    {alike.length > 0 && (
      <section className="row mt-5">
        <div className="col-12"><h2 className="section-title border-bottom pb-2 mb-3"><Icon name="book" className="me-2 text-primary" />Схожі книги</h2></div>
        {alike.map((x) => <div key={x.id} className="col-lg-3 col-6 mb-4"><Card p={x} /></div>)}
      </section>
    )}
    {p.available && (
      <div className="buy-bar d-md-none">
        <div>{p.discount > 0 && <span className="text-decoration-line-through text-muted small d-block">{money(p.price)}</span>}<span className="price fs-5">{money(finalPrice(p))}</span></div>
        <button form="buy" className="btn btn-primary btn-lg flex-grow-1"><Icon name="cart-plus" className="me-2" />В кошик</button>
      </div>
    )}
    </>
  )
}

/** «Про нас» і сторінки, створені в адмінці. */
export function InfoPage() {
  const slug = useParams().slug ?? ABOUT
  const { site } = useStore()
  const page = site?.pages.find((p) => p.slug === slug)
  useTitle(page?.title ?? 'RidneShop')
  if (site && !page) return <NotFound />
  return (
    <WithCatalog>
      {page && (
        <div className="row justify-content-center py-5">
          <div className="col-lg-10">
            <div className="card shadow-sm border-0"><div className="card-body p-4"><h1 className="mb-4 text-center">{page.title}</h1><Html html={page.html} /></div></div>
          </div>
        </div>
      )}
    </WithCatalog>
  )
}

export function NotFound() {
  useTitle('Не знайдено')
  return <Notice text="Сторінку не знайдено"><Link className="btn btn-primary" to="/shop">До магазину</Link></Notice>
}

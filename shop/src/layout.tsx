import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { ABOUT, pagePath } from '../shared/site.ts'
import { api } from './api.ts'
import { SmartLink } from './blocks.tsx'
import { Icon, type IconName } from './icons.tsx'
import { useStore } from './store.tsx'

const MENU: [string, string, IconName][] = [['/', 'Головна', 'house'], ['/shop', 'Магазин', 'shop']]
const ADMIN: [string, string, IconName][] = [['/admin/site', 'Вигляд сайту', 'palette'], ['/admin/categories', 'Категорії', 'tags'], ['/admin/products', 'Товари', 'box-seam'], ['/admin/orders', 'Замовлення', 'receipt'], ['/admin/password', 'Змінити пароль', 'key']]

export function Header() {
  const { count, admin, site } = useStore()
  const [menu, setMenu] = useState(false)
  const location = useLocation()
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => setMenu(false), [location])
  useEffect(() => {
    if (!menu) return
    closeRef.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = '' }
  }, [menu])

  return (
    <>
      {site?.notice.on && site.notice.text && <div className="notice-bar">{site.notice.link ? <SmartLink to={site.notice.link}>{site.notice.text}</SmartLink> : site.notice.text}</div>}
      <header className="site-header">
        <nav className="navbar navbar-light border-bottom">
          <div className="container-fluid flex-nowrap">
            <div className="d-flex align-items-center">
              <button className="icon-btn fs-3 me-2" aria-label="Меню" aria-expanded={menu} onClick={() => setMenu(true)}><Icon name="list" /></button>
              <Link className="navbar-brand m-0" to="/"><img src="/logo.png" alt="" width="30" height="30" className="d-inline-block align-text-top me-2" />RidneShop.pl</Link>
            </div>
            <div className="d-flex align-items-center me-lg-4">
              <Link className="icon-btn me-2 fs-5" to="/cart" aria-label={`Кошик, товарів: ${count}`}>
                <span className="position-relative"><Icon name="cart" />{count > 0 && <span className="cart-count badge rounded-pill bg-danger">{count}</span>}</span>
              </Link>
              <UserMenu key={location.pathname} />
            </div>
          </div>
        </nav>
      </header>
      <div className={`sidebar${menu ? ' open' : ''}`} inert={!menu}>
        <div className="sidebar-header"><span className="navbar-brand">RidneShop.pl</span><button ref={closeRef} className="close-btn" aria-label="Закрити меню" onClick={() => setMenu(false)}><Icon name="x-lg" /></button></div>
        <nav className="sidebar-content">
          {MENU.map(([to, label, icon]) => <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} />{label}</NavLink>)}
          {site?.pages.filter((p) => !p.hidden).map((p) => <NavLink key={p.slug} to={pagePath(p)}><Icon name={p.slug === ABOUT ? 'info-circle' : 'file-earmark-text'} />{p.title}</NavLink>)}
          {admin && <><hr className="mx-3" /><p className="px-3 mb-1 text-muted small">Менеджмент (адмін)</p>{ADMIN.map(([to, label, icon]) => <NavLink key={to} to={to}><Icon name={icon} />{label}</NavLink>)}</>}
        </nav>
      </div>
      <div className={`main-content-overlay${menu ? ' active' : ''}`} onClick={() => setMenu(false)} />
    </>
  )
}

function UserMenu() {
  const { admin, setAdmin } = useStore()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc) }
  }, [open])
  const logout = async () => {
    await api('/admin/logout', { method: 'POST' }).catch(() => {})
    setAdmin(false)
    navigate('/')
  }
  return (
    <div className="dropdown" ref={ref}>
      <button className="icon-btn dropdown-toggle fs-4" aria-label="Профіль" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={admin ? 'person-circle' : 'person'} /></button>
      <ul className={`dropdown-menu dropdown-menu-end bg-light shadow${open ? ' show' : ''}`} style={{ right: 0 }}>
        {admin ? (
          <>
            {ADMIN.map(([to, label, icon]) => <li key={to}><Link className="dropdown-item" to={to}><Icon name={icon} className="me-2" />{label}</Link></li>)}
            <li><hr className="dropdown-divider" /></li>
            <li><button className="dropdown-item" onClick={() => void logout()}><Icon name="box-arrow-right" className="me-2" />Вийти</button></li>
          </>
        ) : <li><Link className="dropdown-item" to="/admin"><Icon name="box-arrow-in-right" className="me-2" />Вхід для адміністратора</Link></li>}
      </ul>
    </div>
  )
}

export function Footer() {
  const { pathname } = useLocation()
  const { site } = useStore()
  if (pathname !== '/' || !site) return null // як на старому сайті: лише на головній
  const { phone, email, instagram, instagramName, instagramCaption } = site.contacts
  const pages = site.pages.filter((p) => !p.hidden)
  return (
    <footer className="footer">
      <div className="container">
        <h3 className="text-primary"><strong>Зв'язок з нами</strong></h3>
        <div className="row justify-content-between align-items-center text-start">
          <div className="col-7 col-md-4">
            {phone && <><p className="caption">Телефон</p><p><Icon name="telephone-fill" className="me-1" /> <a href={`tel:${phone.replace(/[^+\d]/g, '')}`}>{phone}</a></p></>}
            {email && <><p className="caption">Електронна пошта</p><p><Icon name="envelope-fill" className="fs-5 me-1" /> <a href={`mailto:${email}`}>{email}</a></p></>}
          </div>
          <div className="col-md-4 d-none d-md-block text-center"><img src="/logo.png" alt="RidneShop.pl" width="110" height="110" loading="lazy" /></div>
          <div className="col-5 col-md-4 ps-md-5">
            {instagram && <>{instagramCaption && <p className="caption">{instagramCaption}</p>}<p><Icon name="instagram" className="fs-5 me-1" /> <a href={instagram} target="_blank" rel="noreferrer">{instagramName || 'Instagram'}</a></p></>}
          </div>
        </div>
        {pages.length > 1 && <p className="footer-links">{pages.map((p) => <Link key={p.slug} to={pagePath(p)}>{p.title}</Link>)}</p>}
      </div>
    </footer>
  )
}

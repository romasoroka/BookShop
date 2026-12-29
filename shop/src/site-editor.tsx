import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ABOUT, BLOCK_NAMES, cleanSite, pagePath, slugify, SOURCES, type Block, type Site, type SitePage, type SiteVersion } from '../shared/site.ts'
import { RichText, shrink, useData } from './admin-ui.tsx'
import { api, ApiError, message } from './api.ts'
import { PREVIEW, type PreviewMessage } from './blocks.tsx'
import { useDialogs } from './dialogs.tsx'
import { Icon, type IconName } from './icons.tsx'
import { useStore } from './store.tsx'
import { Panel } from './ui.tsx'

interface Loaded { site: Site; live: Site; hasDraft: boolean; versions: SiteVersion[] }
type Tab = 'home' | 'pages' | 'contacts' | 'history'
const TABS: [Tab, string][] = [['home', 'Головна'], ['pages', 'Сторінки'], ['contacts', 'Контакти й оголошення'], ['history', 'Історія']]
const newId = () => crypto.randomUUID().slice(0, 8)

export function SiteEditor() {
  const { data } = useData<Loaded>('/admin/site')
  return <Panel title="Вигляд сайту">{data ? <Editor start={data} /> : <div className="skeleton" aria-busy="true" />}</Panel>
}

function Editor({ start }: { start: Loaded }) {
  const { reload, setAdmin } = useStore()
  const { toast, confirm } = useDialogs()
  const [site, setSite] = useState(start.site)
  const [live, setLive] = useState(start.live)
  const [versions, setVersions] = useState(start.versions)
  const [draft, setDraft] = useState(start.hasDraft)
  const [state, setState] = useState<'saved' | 'waiting' | 'error'>('saved')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<Tab>('home')
  const [open, setOpen] = useState('')
  const [rev, setRev] = useState(0) // нове значення перестворює поля, коли вміст замінено цілком

  // Чернетка зберігається сама. Запити йдуть по черзі, щоб старіший не перезаписав новіший.
  const pending = useRef<Site | null>(null)
  const timer = useRef(0)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) setAdmin(false)
    toast(message(e), true)
  }
  const flush = () => {
    clearTimeout(timer.current)
    const json = pending.current
    if (!json) return queue.current
    pending.current = null
    queue.current = queue.current.then(() => api('/admin/site/draft', { method: 'PUT', json })).then(
      () => { if (!pending.current) setState('saved') },
      (e) => { pending.current ??= json; setState('error'); fail(e) },
    )
    return queue.current
  }
  const change = (next: Site) => {
    setSite(next)
    setDraft(true)
    setState('waiting')
    pending.current = next
    clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 1000)
  }
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (pending.current) { void flush(); e.preventDefault() } }
    window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('beforeunload', warn); void flush() }
  }, [])

  const replace = (next: Site) => { setSite(next); setOpen(''); setRev((n) => n + 1) }

  async function publish() {
    const blank = site.pages.find((p) => !p.hidden && /\[(Впишіть|Питання|Відповідь)/.test(p.html))
    if (blank && !(await confirm(`Сторінку «${blank.title}» ще не заповнено`, 'На ній лишились підказки у квадратних дужках. Покупці їх побачать.', 'Усе одно опублікувати'))) return
    setBusy(true)
    clearTimeout(timer.current)
    pending.current = null
    await queue.current
    try {
      await api('/admin/site/publish', { json: site })
      const fresh = await api<Loaded>('/admin/site')
      setLive(fresh.live)
      setVersions(fresh.versions)
      setDraft(false)
      setState('saved')
      void reload(true)
      toast('Опубліковано. Покупці побачать зміни за хвилину-дві.')
    } catch (e) { pending.current = site; setState('error'); fail(e) }
    setBusy(false)
  }

  async function discard() {
    if (!(await confirm('Скасувати неопубліковані зміни?', 'Повернеться те, що зараз бачать покупці.', 'Так, скасувати'))) return
    clearTimeout(timer.current)
    pending.current = null
    await queue.current
    try { await api('/admin/site/draft', { method: 'DELETE' }); replace(live); setDraft(false); setState('saved') } catch (e) { fail(e) }
  }

  async function restore(id: number) {
    if (draft && !(await confirm('Замінити неопубліковані зміни?', 'Чернетку буде замінено вибраною версією.', 'Так, замінити'))) return
    try {
      const old = await api<Site>(`/admin/site/versions/${id}`)
      replace(old)
      change(old)
      toast('Версію відкрито. Перевірте її й натисніть «Опублікувати».')
    } catch (e) { fail(e) }
  }

  const clean = cleanSite(site)
  const pageAt = tab === 'pages' ? site.pages.findIndex((p) => p.id === open) : -1
  return (
    <>
      <div className="edit-bar">
        <span className="me-auto small" role="status">{state === 'error' ? <span className="text-danger">Чернетку не збережено</span> : state === 'waiting' ? 'Зберігаємо чернетку…' : draft ? 'Чернетку збережено, покупці її ще не бачать' : 'Усі зміни опубліковано'}</span>
        {state === 'error' && <button className="btn btn-outline-primary btn-sm" onClick={() => void flush()}>Повторити</button>}
        <button className="btn btn-outline-secondary btn-sm" disabled={!draft || busy} onClick={() => void discard()}>Скасувати зміни</button>
        <button className="btn btn-primary btn-sm" disabled={!draft || busy} onClick={() => void publish()}><Icon name="check-circle" className="me-1" />Опублікувати</button>
      </div>
      <div className="row g-4">
        <div className="col-lg-5">
          <div className="edit-tabs">{TABS.map(([id, label]) => <button key={id} className={`btn btn-sm ${tab === id ? 'btn-primary' : 'btn-outline-primary'}`} aria-pressed={tab === id} onClick={() => { setTab(id); setOpen('') }}>{label}</button>)}</div>
          <div key={rev}>
            {tab === 'home' && <HomeTab site={site} change={change} open={open} setOpen={setOpen} />}
            {tab === 'pages' && <PagesTab site={site} live={live} change={change} open={open} setOpen={setOpen} />}
            {tab === 'contacts' && <ContactsTab site={site} change={change} />}
          </div>
          {tab === 'history' && <History versions={versions} restore={restore} />}
        </div>
        <div className="col-lg-7"><Preview site={clean} path={clean.pages[pageAt] ? pagePath(clean.pages[pageAt]) : '/'} /></div>
      </div>
    </>
  )
}

/** Справжній сайт у зменшеному вікні: показує чернетку, щойно її змінили. */
function Preview({ site, path }: { site: Site; path: string }) {
  const [phone, setPhone] = useState(false)
  const [width, setWidth] = useState(600)
  const box = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const latest = useRef({ site, path })
  latest.current = { site, path }
  const send = () => frame.current?.contentWindow?.postMessage({ type: PREVIEW, ...latest.current } satisfies PreviewMessage, location.origin)
  useEffect(() => {
    const ready = (e: MessageEvent) => { if (e.source === frame.current?.contentWindow && e.data === PREVIEW) send() }
    window.addEventListener('message', ready)
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width))
    watch.observe(box.current!)
    return () => { window.removeEventListener('message', ready); watch.disconnect() }
  }, [])
  const json = JSON.stringify(site)
  useEffect(send, [json, path])
  const w = phone ? 390 : 1200, k = Math.min(1, width / w), h = 620
  const button = (on: boolean, icon: IconName, label: string) => <button className={`btn btn-sm ${phone === on ? 'btn-primary' : 'btn-outline-primary'}`} aria-pressed={phone === on} onClick={() => setPhone(on)}><Icon name={icon} className="me-1" />{label}</button>
  return (
    <div className="edit-preview">
      <div className="d-flex align-items-center gap-2 mb-2"><span className="me-auto text-muted">Перегляд</span>{button(false, 'display', "Комп'ютер")}{button(true, 'phone', 'Телефон')}</div>
      <div className="edit-frame" ref={box} style={{ height: h }}><iframe ref={frame} name={PREVIEW} title="Перегляд сайту" src="/" style={{ width: w, height: h / k, transform: k < 1 ? `scale(${k})` : undefined }} /></div>
    </div>
  )
}

const move = <T,>(list: T[], from: number, step: number) => { const next = [...list]; const [x] = next.splice(from, 1); next.splice(from + step, 0, x); return next }

function Item({ name, open, toggle, hidden, onHide, onMove, first, last, onDelete, children }: { name: string; open: boolean; toggle: () => void; hidden: boolean; onHide: () => void; onMove: (step: number) => void; first: boolean; last: boolean; onDelete?: () => void; children: ReactNode }) {
  const act = (label: string, icon: IconName, run: () => void, disabled = false) => <button className="icon-btn" title={label} aria-label={`${label}: ${name}`} disabled={disabled} style={disabled ? { opacity: .25 } : undefined} onClick={run}><Icon name={icon} /></button>
  return (
    <div className={`edit-item${hidden ? ' off' : ''}`}>
      <div className="edit-head">
        <button className="edit-name" aria-expanded={open} onClick={toggle}><Icon name={open ? 'caret-up-fill' : 'caret-down-fill'} className="me-2" />{name}{hidden && ' (приховано)'}</button>
        {act('Вище', 'arrow-up', () => onMove(-1), first)}{act('Нижче', 'arrow-down', () => onMove(1), last)}
        {act(hidden ? 'Показати' : 'Приховати', hidden ? 'eye-slash-fill' : 'eye-fill', onHide)}
        {onDelete && act('Видалити', 'trash-fill', onDelete)}
      </div>
      {open && <div className="edit-body">{children}</div>}
    </div>
  )
}

function Field({ label, value, onChange, max, area, type, hint }: { label: string; value: string; onChange: (v: string) => void; max: number; area?: boolean; type?: string; hint?: string }) {
  const props = { className: 'form-control', value, maxLength: max }
  return (
    <label className="d-block py-2"><span className="text-muted small">{label}</span>
      {area ? <textarea {...props} rows={4} onChange={(e) => onChange(e.target.value)} /> : <input {...props} type={type} onChange={(e) => onChange(e.target.value)} />}
      {hint && <span className="text-muted small">{hint}</span>}
    </label>
  )
}

function LinkField({ label, value, onChange, pages, empty }: { label: string; value: string; onChange: (v: string) => void; pages: SitePage[]; empty: string }) {
  const { catalog } = useStore()
  const known: [string, string][] = [['', empty], ['/shop', 'Магазин'], ['/shop?sort=new', 'Новинки'], ['/shop?best=1', 'Хіти продажу'], ['/shop?sale=1', 'Товари зі знижкою'],
    ...pages.filter((p) => !p.hidden).map((p): [string, string] => [pagePath(p), `Сторінка «${p.title}»`]), ...(catalog?.categories ?? []).map((c): [string, string] => [`/shop?cat=${c.id}`, `Категорія «${c.name}»`])]
  const [custom, setCustom] = useState(!known.some(([v]) => v === value))
  return (
    <>
      <label className="d-block py-2"><span className="text-muted small">{label}</span>
        <select className="form-select" value={custom ? '*' : value} onChange={(e) => { const v = e.target.value; setCustom(v === '*'); onChange(v === '*' ? 'https://' : v) }}>{known.map(([v, text]) => <option key={v} value={v}>{text}</option>)}<option value="*">Інша адреса…</option></select>
      </label>
      {custom && <Field label="Адреса" value={value} max={300} onChange={onChange} hint="Починається з https:// або / для сторінки цього сайту" />}
    </>
  )
}

function ImageField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { toast } = useDialogs()
  const [busy, setBusy] = useState(false)
  async function upload(file?: File) {
    if (!file) return
    setBusy(true)
    try { onChange((await api<{ url: string }>('/admin/images', { body: await shrink(file, 1400) })).url) } catch (e) { toast(message(e), true) }
    setBusy(false)
  }
  return (
    <div className="py-2">
      <label className="d-block"><span className="text-muted small">{busy ? 'Завантажуємо фото…' : 'Фото'}</span><input type="file" accept="image/*" className="form-control" disabled={busy} onChange={(e) => { const input = e.target; void upload(input.files?.[0]).then(() => { input.value = '' }) }} /></label>
      {value ? <div className="d-flex align-items-center gap-2 mt-2"><img src={value} alt="" height="70" className="rounded" /><button className="btn btn-outline-secondary btn-sm" onClick={() => onChange('')}>Прибрати фото</button></div> : <span className="text-muted small">Без фото банер показує обкладинки трьох книг</span>}
    </div>
  )
}

interface TabProps { site: Site; change: (s: Site) => void; open: string; setOpen: (id: string) => void }

function HomeTab({ site, change, open, setOpen }: TabProps) {
  const { catalog } = useStore()
  const { confirm } = useDialogs()
  // Фото вантажиться не миттєво, тож зміни накладаємо на найсвіжіший вміст.
  const now = useRef(site)
  now.current = site
  const setBlocks = (blocks: Block[]) => change({ ...now.current, blocks })
  const patch = (id: string, p: object) => setBlocks(now.current.blocks.map((b) => (b.id === id ? ({ ...b, ...p } as Block) : b)))
  function add(type: Block['type']) {
    const base = { id: newId(), hidden: false }
    const block: Block = type === 'banner' ? { ...base, type, title: 'Новий банер', text: '', button: 'До магазину', link: '/shop', image: '' }
      : type === 'products' ? { ...base, type, title: 'Добірка книг', source: 'category', categoryId: catalog?.categories[0]?.id ?? 0, limit: 4 }
      : type === 'text' ? { ...base, type, title: 'Заголовок', html: '<p>Текст</p>' } : { ...base, type, title: 'Категорії' }
    setBlocks([...site.blocks, block])
    setOpen(block.id)
  }
  return (
    <>
      <p className="text-muted small">Блоки йдуть на головній у цьому порядку. Натисніть на назву, щоб змінити вміст.</p>
      {site.blocks.map((b, i) => (
        <Item key={b.id} name={`${BLOCK_NAMES[b.type]}${b.title ? `: ${b.title}` : ''}`} open={open === b.id} toggle={() => setOpen(open === b.id ? '' : b.id)} hidden={b.hidden}
          onHide={() => patch(b.id, { hidden: !b.hidden })} onMove={(step) => setBlocks(move(site.blocks, i, step))} first={!i} last={i === site.blocks.length - 1}
          onDelete={() => void confirm('Видалити блок?', `«${b.title || BLOCK_NAMES[b.type]}» зникне з головної після публікації.`).then((ok) => { if (ok) setBlocks(now.current.blocks.filter((x) => x.id !== b.id)) })}>
          <Field label="Заголовок" value={b.title} max={120} onChange={(title) => patch(b.id, { title })} />
          {b.type === 'banner' && <>
            <Field label="Текст" area value={b.text} max={600} onChange={(text) => patch(b.id, { text })} />
            <Field label="Напис на кнопці" value={b.button} max={40} onChange={(button) => patch(b.id, { button })} />
            <LinkField label="Куди веде кнопка" empty="Без кнопки" value={b.link} pages={site.pages} onChange={(link) => patch(b.id, { link })} />
            <ImageField value={b.image} onChange={(image) => patch(b.id, { image })} />
          </>}
          {b.type === 'products' && <>
            <label className="d-block py-2"><span className="text-muted small">Які книги</span><select className="form-select" value={b.source} onChange={(e) => patch(b.id, { source: e.target.value })}>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            {b.source === 'category' && <label className="d-block py-2"><span className="text-muted small">Категорія</span><select className="form-select" value={b.categoryId} onChange={(e) => patch(b.id, { categoryId: Number(e.target.value) })}>{catalog?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
            <label className="d-block py-2"><span className="text-muted small">Скільки показувати</span><select className="form-select" value={b.limit} onChange={(e) => patch(b.id, { limit: Number(e.target.value) })}>{[4, 8, 12, 16, 24].map((n) => <option key={n}>{n}</option>)}</select></label>
            <span className="text-muted small">Якщо таких книг немає, блок не показується.</span>
          </>}
          {b.type === 'text' && <RichText page label="Текст" html={b.html} onChange={(html) => patch(b.id, { html })} />}
          {b.type === 'categories' && <span className="text-muted small">До 12 категорій, у яких найбільше книг у наявності.</span>}
        </Item>
      ))}
      <div className="d-flex flex-wrap gap-2">{(Object.keys(BLOCK_NAMES) as Block['type'][]).map((t) => <button key={t} className="btn btn-outline-primary btn-sm" disabled={site.blocks.length >= 30} onClick={() => add(t)}><Icon name="plus" /> {BLOCK_NAMES[t]}</button>)}</div>
    </>
  )
}

function PagesTab({ site, live, change, open, setOpen }: TabProps & { live: Site }) {
  const { confirm } = useDialogs()
  const now = useRef(site)
  now.current = site
  const setPages = (pages: SitePage[]) => change({ ...now.current, pages })
  const patch = (id: string, p: Partial<SitePage>) => setPages(now.current.pages.map((x) => (x.id === id ? { ...x, ...p } : x)))
  // Адреса йде за назвою, доки сторінку не бачили покупці; потім не міняється, щоб посилання не ламались.
  const rename = (p: SitePage, title: string) => {
    const fixed = p.slug === ABOUT || live.pages.some((x) => x.id === p.id && !x.hidden)
    patch(p.id, fixed ? { title } : { title, slug: slugify(title, [ABOUT, ...site.pages.filter((x) => x.id !== p.id).map((x) => x.slug)]) })
  }
  return (
    <>
      <p className="text-muted small">Видимі сторінки з'являються в меню та внизу головної. Приховані бачите лише ви.</p>
      {site.pages.map((p, i) => (
        <Item key={p.id} name={p.title || 'Без назви'} open={open === p.id} toggle={() => setOpen(open === p.id ? '' : p.id)} hidden={p.hidden}
          onHide={() => patch(p.id, { hidden: !p.hidden })} onMove={(step) => setPages(move(site.pages, i, step))} first={!i} last={i === site.pages.length - 1}
          onDelete={p.slug === ABOUT ? undefined : () => void confirm('Видалити сторінку?', `«${p.title}» зникне з сайту після публікації.`).then((ok) => { if (ok) setPages(now.current.pages.filter((x) => x.id !== p.id)) })}>
          <Field label="Назва" value={p.title} max={80} onChange={(title) => rename(p, title)} />
          <span className="text-muted small">Адреса: {location.host}{pagePath(p)}</span>
          <RichText page label="Вміст" html={p.html} onChange={(html) => patch(p.id, { html })} />
        </Item>
      ))}
      <button className="btn btn-outline-primary btn-sm" disabled={site.pages.length >= 30} onClick={() => {
        const id = newId(), title = 'Нова сторінка'
        setPages([...site.pages, { id, title, slug: slugify(title, site.pages.map((p) => p.slug)), html: '<p>Текст сторінки</p>', hidden: true }])
        setOpen(id)
      }}><Icon name="plus" /> Додати сторінку</button>
    </>
  )
}

function ContactsTab({ site, change }: Pick<TabProps, 'site' | 'change'>) {
  const contact = (p: Partial<Site['contacts']>) => change({ ...site, contacts: { ...site.contacts, ...p } })
  const notice = (p: Partial<Site['notice']>) => change({ ...site, notice: { ...site.notice, ...p } })
  return (
    <>
      <h3 className="h5"><Icon name="megaphone-fill" className="me-2" />Оголошення вгорі сайту</h3>
      <div className="form-check form-switch"><input className="form-check-input" type="checkbox" role="switch" id="notice" checked={site.notice.on} onChange={(e) => notice({ on: e.target.checked })} /><label className="form-check-label" htmlFor="notice">Показувати</label></div>
      <Field label="Текст, наприклад «Відпустка до 10 січня»" value={site.notice.text} max={200} onChange={(text) => notice({ text })} />
      <LinkField label="Куди веде" empty="Нікуди" value={site.notice.link} pages={site.pages} onChange={(link) => notice({ link })} />
      <h3 className="h5 mt-4"><Icon name="telephone-fill" className="me-2" />Контакти внизу головної</h3>
      <p className="text-muted small mb-0">Порожнє поле на сайті не показується.</p>
      <Field label="Телефон" type="tel" value={site.contacts.phone} max={40} onChange={(phone) => contact({ phone })} />
      <Field label="Електронна пошта" type="email" value={site.contacts.email} max={200} onChange={(email) => contact({ email })} />
      <Field label="Посилання на Instagram" type="url" value={site.contacts.instagram} max={300} onChange={(instagram) => contact({ instagram })} hint="Повна адреса з https://" />
      <Field label="Назва Instagram" value={site.contacts.instagramName} max={60} onChange={(instagramName) => contact({ instagramName })} />
      <Field label="Підпис над Instagram" value={site.contacts.instagramCaption} max={60} onChange={(instagramCaption) => contact({ instagramCaption })} />
    </>
  )
}

function History({ versions, restore }: { versions: SiteVersion[]; restore: (id: number) => Promise<void> }) {
  const row = (id: number, label: string, now: boolean) => <li key={id} className="d-flex align-items-center gap-2 py-2 border-bottom"><span className="me-auto">{label}</span>{now ? <span className="badge bg-success">Зараз на сайті</span> : <button className="btn btn-outline-primary btn-sm" onClick={() => void restore(id)}>Повернути</button>}</li>
  return (
    <>
      <p className="text-muted small">Версія відкриється як чернетка, покупці побачать її після публікації. Зберігаються останні 30.</p>
      <ul className="list-unstyled">{versions.map((v, i) => row(v.id, new Date(v.createdAt).toLocaleString('uk-UA'), !i))}{row(0, 'Початковий вигляд', !versions.length)}</ul>
    </>
  )
}

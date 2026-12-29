import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router'
import { finalPrice, money } from '../shared/shop.ts'
import { PAYMENT, STATUSES, type Category, type Image, type Order, type Product } from '../shared/types.ts'
import { api, ApiError, message } from './api.ts'
import { useDialogs } from './dialogs.tsx'
import { Icon, type IconName } from './icons.tsx'
import { useStore } from './store.tsx'
import { cleanHtml, Cover, Panel, useTitle } from './ui.tsx'

/** Дані адмінки. Якщо сесія закінчилась, повертає на вхід. */
function useData<T>(path: string) {
  const { setAdmin } = useStore()
  const { toast } = useDialogs()
  const [data, setData] = useState<T | null>(null)
  const load = useCallback(() => api<T>(path).then(setData, (e) => {
    if (e instanceof ApiError && e.status === 401) setAdmin(false)
    else toast(message(e), true)
  }), [path])
  useEffect(() => { void load() }, [load])
  return { data, load }
}

export default function Admin() {
  useTitle('Адмінка')
  const { admin } = useStore()
  if (!admin) return <Login />
  return (
    <Routes>
      <Route index element={<Navigate replace to="orders" />} />
      <Route path="orders" element={<Orders />} />
      <Route path="orders/:id" element={<OrderPage />} />
      <Route path="products" element={<Products />} />
      <Route path="products/:id" element={<Editor />} />
      <Route path="categories" element={<Categories />} />
      <Route path="categories/:id" element={<CategoryEditor />} />
      <Route path="password" element={<Password />} />
    </Routes>
  )
}

function Login() {
  const { setAdmin } = useStore()
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    try { await api('/admin/login', { json: { password: new FormData(e.currentTarget).get('password') } }); await api('/admin/me').catch(() => { throw new Error('Пароль правильний, але браузер не зберіг вхід. Відкрийте сайт через https:// і дозвольте cookies.') }); setAdmin(true) } catch (err) { setError(message(err)) }
  }
  return (
    <Panel title="Увійти">
      <h2 className="section-title">Вхід для адміністратора.</h2><hr />
      <form onSubmit={submit}>
        <div className="form-floating mb-3"><input id="password" name="password" type="password" className="form-control" autoComplete="current-password" placeholder="Пароль" required /><label htmlFor="password">Пароль</label></div>
        {error && <p className="text-danger" role="alert">{error}</p>}
        <button className="btn btn-primary btn-lg w-100"><Icon name="box-arrow-in-right" className="me-2" />Увійти</button>
      </form>
    </Panel>
  )
}

function Password() {
  const navigate = useNavigate()
  const { setAdmin } = useStore()
  const { toast } = useDialogs()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    if (form.get('next') !== form.get('repeat')) return setError('Нові паролі не збігаються')
    setError('')
    setBusy(true)
    try {
      await api('/admin/password', { json: { current: form.get('current'), next: form.get('next') } })
      toast('Пароль змінено')
      navigate('/admin/orders')
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return setAdmin(false)
      setError(message(err))
      setBusy(false)
    }
  }
  const field = (name: string, label: string, autoComplete: string) => (
    <div className="form-floating mb-3"><input id={name} name={name} type="password" className="form-control" autoComplete={autoComplete} placeholder={label} required minLength={name === 'current' ? undefined : 8} maxLength={200} /><label htmlFor={name}>{label}</label></div>
  )
  return (
    <Panel title="Зміна пароля">
      <form onSubmit={save}>
        {field('current', 'Поточний пароль', 'current-password')}
        {field('next', 'Новий пароль (від 8 символів)', 'new-password')}
        {field('repeat', 'Новий пароль ще раз', 'new-password')}
        <p className="small text-muted">На інших пристроях треба буде ввійти заново.</p>
        {error && <p className="text-danger" role="alert">{error}</p>}
        <button className="btn btn-primary btn-lg w-100" disabled={busy}>Змінити пароль</button>
      </form>
    </Panel>
  )
}

interface Column<T> { title: string; value: (row: T) => string | number; show?: (row: T) => ReactNode; end?: boolean }

/** Таблиця з пошуком, сортуванням і сторінками, як DataTables на старому сайті. */
function DataTable<T extends { id: number }>({ rows, columns, actions }: { rows: T[] | null; columns: Column<T>[]; actions: (row: T) => ReactNode }) {
  const [q, setQ] = useState('')
  const [size, setSize] = useState(10)
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null)
  if (!rows) return <div className="skeleton" aria-busy="true" />
  const needle = q.trim().toLocaleLowerCase('uk')
  const text = (r: T, c: Column<T>) => { const s = c.show?.(r); return typeof s === 'string' ? s : String(c.value(r)) }
  const found = needle ? rows.filter((r) => columns.some((c) => text(r, c).toLocaleLowerCase('uk').includes(needle))) : [...rows]
  if (sort) found.sort((a, b) => {
    const x = columns[sort.col].value(a), y = columns[sort.col].value(b)
    return sort.dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'uk', { numeric: true }))
  })
  const pages = Math.max(1, Math.ceil(found.length / size)), at = Math.min(page, pages - 1)
  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 my-3">
        <label className="d-flex align-items-center gap-2"><select className="form-select form-select-sm w-auto" value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0) }}>{[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}</select>на сторінці</label>
        <label className="d-flex align-items-center gap-2">Пошук:<input type="search" className="form-control form-control-sm" value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} /></label>
      </div>
      <div className="table-responsive">
        <table className="data-table table table-bordered table-striped">
          <thead><tr>
            {columns.map((c, i) => (
              <th key={c.title} className={c.end ? 'text-end' : ''} aria-sort={sort?.col === i ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
                <button onClick={() => setSort({ col: i, dir: sort?.col === i && sort.dir > 0 ? -1 : 1 })}>{c.title} <Icon name={sort?.col === i && sort.dir > 0 ? 'caret-up-fill' : 'caret-down-fill'} className={sort?.col === i ? '' : 'opacity-25'} /></button>
              </th>
            ))}
            <th>Дії</th>
          </tr></thead>
          <tbody>
            {found.slice(at * size, (at + 1) * size).map((r) => <tr key={r.id}>{columns.map((c) => <td key={c.title} className={c.end ? 'text-end text-nowrap' : ''}>{c.show ? c.show(r) : c.value(r)}</td>)}<td className="text-nowrap">{actions(r)}</td></tr>)}
            {!found.length && <tr><td colSpan={columns.length + 1} className="text-center py-4">Записів немає</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <span className="small text-muted">Усього: {found.length}</span>
        {pages > 1 && <div className="btn-group btn-group-sm"><button className="btn btn-outline-primary" aria-label="Попередня сторінка" disabled={!at} onClick={() => setPage(at - 1)}><Icon name="chevron-left" /></button><span className="btn btn-outline-primary disabled opacity-100">{at + 1} / {pages}</span><button className="btn btn-outline-primary" aria-label="Наступна сторінка" disabled={at + 1 >= pages} onClick={() => setPage(at + 1)}><Icon name="chevron-right" /></button></div>}
      </div>
    </>
  )
}

const Create = ({ to, children }: { to: string; children: ReactNode }) => <div className="text-end"><Link to={to} className="btn btn-primary"><Icon name="plus" /> {children}</Link></div>

function Actions({ to, icon = 'pencil-square', label = 'Змінити', onDelete }: { to: string; icon?: IconName; label?: string; onDelete: () => void }) {
  return (
    <div className="btn-group btn-group-sm" role="group">
      <Link to={to} className="btn btn-primary"><Icon name={icon} /> {label}</Link>
      <button className="btn btn-danger" onClick={onDelete}><Icon name="trash-fill" /> Видалити</button>
    </div>
  )
}

function useRemove() {
  const { confirm, toast } = useDialogs()
  return async (what: string, path: string) => {
    if (!(await confirm('Ви впевнені?', `${what} буде видалено назавжди.`))) return false
    try { await api(path, { method: 'DELETE' }); toast('Успішно видалено'); return true } catch (e) { toast(message(e), true); return false }
  }
}

const STATUS_CLASS: Record<string, string> = { Замовлено: 'bg-warning text-dark', Відправлено: 'bg-primary', Доставлено: 'bg-success', Завершено: 'bg-success', Скасовано: 'bg-danger' }
const Status = ({ status }: { status: string }) => <span className={`badge rounded-pill px-3 py-2 ${STATUS_CLASS[status] ?? 'bg-dark'}`}>{status}</span>
const when = (iso: string) => new Date(iso).toLocaleString('uk-UA')

function Orders() {
  const { data, load } = useData<Order[]>('/admin/orders')
  const remove = useRemove()
  return (
    <Panel title="Замовлення">
      <DataTable rows={data} columns={[
        { title: 'ID', value: (o) => o.id },
        { title: 'Клієнт', value: (o) => o.name },
        { title: 'Телефон', value: (o) => o.phone },
        { title: 'Дата замовлення', value: (o) => o.createdAt, show: (o) => when(o.createdAt) },
        { title: 'Сума', value: (o) => o.total, show: (o) => money(o.total), end: true },
        { title: 'Статус', value: (o) => o.status, show: (o) => <Status status={o.status} /> },
      ]} actions={(o) => <Actions to={`/admin/orders/${o.id}`} icon="eye-fill" label="Деталі" onDelete={() => void remove(`Замовлення №${o.id}`, `/admin/orders/${o.id}`).then((ok) => { if (ok) void load() })} />} />
    </Panel>
  )
}

function OrderPage() {
  const { id } = useParams()
  const { data } = useData<Order[]>('/admin/orders')
  const { toast } = useDialogs()
  const [edit, setEdit] = useState<Partial<Order>>({})
  const found = data?.find((o) => o.id === Number(id))
  if (!data) return <div className="skeleton mt-4" aria-busy="true" />
  if (!found) return <Panel title="Замовлення не знайдено"><Link to="/admin/orders" className="btn btn-outline-primary">До списку</Link></Panel>
  const o = { ...found, ...edit }
  async function save(e: FormEvent) {
    e.preventDefault()
    try { await api(`/admin/orders/${o.id}`, { method: 'PATCH', json: { status: o.status, address: o.address, city: o.city, postalCode: o.postalCode } }); toast('Замовлення оновлено') } catch (err) { toast(message(err), true) }
  }
  const field = (key: 'address' | 'city' | 'postalCode', label: string) => (
    <div className="form-floating mb-3"><input id={key} required className="form-control" placeholder={label} value={o[key]} onChange={(e) => setEdit({ ...edit, [key]: e.target.value })} /><label htmlFor={key}>{label}</label></div>
  )
  return (
    <Panel title={`Деталі замовлення #${o.id}`}>
      <form onSubmit={save}>
        <div className="row mb-4 g-4">
          <div className="col-md-6">
            <h4 className="text-dark mb-3">Клієнт</h4>
            <dl className="row">
              <dt className="col-sm-4">Ім'я:</dt><dd className="col-sm-8">{o.name}</dd>
              <dt className="col-sm-4">Телефон:</dt><dd className="col-sm-8"><a href={`tel:${o.phone}`}>{o.phone}</a></dd>
              <dt className="col-sm-4">Пошта:</dt><dd className="col-sm-8">{o.email ? <a href={`mailto:${o.email}`}>{o.email}</a> : '—'}</dd>
              <dt className="col-sm-4">Дата:</dt><dd className="col-sm-8">{when(o.createdAt)}</dd>
              <dt className="col-sm-4">Оплата:</dt><dd className="col-sm-8">{PAYMENT[o.paymentMethod] ?? (o.paymentMethod || '—')}</dd>
              {o.comment && <><dt className="col-sm-4">Коментар:</dt><dd className="col-sm-8">{o.comment}</dd></>}
            </dl>
          </div>
          <div className="col-md-6">
            <h4 className="text-dark mb-3">Доставка</h4>
            {field('address', 'Адреса')}
            <div className="row"><div className="col-sm-6">{field('city', 'Місто')}</div><div className="col-sm-6">{field('postalCode', 'Поштовий індекс')}</div></div>
            <div className="form-floating"><select id="status" className="form-select" value={o.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select><label htmlFor="status">Статус</label></div>
          </div>
        </div>
        <h4 className="text-dark">Товари в замовленні</h4>
        <div className="table-responsive"><table className="table table-bordered">
          <thead><tr><th>Товар</th><th className="text-end">Ціна</th><th className="text-end">Кількість</th><th className="text-end">Разом</th></tr></thead>
          <tbody>{o.items.map((i, n) => <tr key={n}><td>{i.title}</td><td className="text-end text-nowrap">{money(i.price)}</td><td className="text-end">{i.qty}</td><td className="text-end text-nowrap">{money(i.price * i.qty)}</td></tr>)}</tbody>
          <tfoot><tr className="fw-bold"><td colSpan={3} className="text-end">Загальна сума:</td><td className="text-end text-nowrap">{money(o.total)}</td></tr></tfoot>
        </table></div>
        <div className="d-flex justify-content-between mt-4"><button className="btn btn-primary"><Icon name="check-circle" className="me-2" />Зберегти</button><Link to="/admin/orders" className="btn btn-outline-secondary">До списку</Link></div>
      </form>
    </Panel>
  )
}

function Products() {
  const { data, load } = useData<Product[]>('/admin/products')
  const { catalog, reload } = useStore()
  const remove = useRemove()
  const category = (p: Product) => catalog?.categories.find((c) => c.id === p.categoryId)?.name ?? ''
  const yes = (on: boolean) => (on ? 'Так' : 'Ні')
  return (
    <Panel title="Товари">
      <Create to="/admin/products/new">Додати товар</Create>
      <DataTable rows={data} columns={[
        { title: 'Назва', value: (p) => p.title },
        { title: 'Автор', value: (p) => p.author },
        { title: 'Ціна', value: finalPrice, show: (p) => money(finalPrice(p)), end: true },
        { title: 'Знижка (%)', value: (p) => p.discount, end: true },
        { title: 'Хіт', value: (p) => yes(p.best) },
        { title: 'В наявності', value: (p) => yes(p.available) },
        { title: 'Категорія', value: category },
      ]} actions={(p) => <Actions to={`/admin/products/${p.id}`} onDelete={() => void remove(`«${p.title}»`, `/admin/products/${p.id}`).then((ok) => { if (ok) { void load(); void reload(true) } })} />} />
    </Panel>
  )
}

/** Зменшує фото в браузері: повне до 1200px і мініатюра до 400px. */
async function shrink(file: File, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) })
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  const to = (type: string) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, 0.82))
  const webp = await to('image/webp')
  const blob = webp?.type === 'image/webp' ? webp : await to('image/jpeg') // старі Safari не вміють webp
  if (!blob) throw new Error('Не вдалося обробити фото')
  return blob
}

const TOOLS: [string, string, IconName][] = [['bold', 'Жирний', 'type-bold'], ['italic', 'Курсив', 'type-italic'], ['underline', 'Підкреслений', 'type-underline'], ['insertOrderedList', 'Нумерований список', 'list-ol'], ['insertUnorderedList', 'Список', 'list-ul'], ['removeFormat', 'Прибрати форматування', 'eraser']]

function Editor() {
  const { id } = useParams()
  const isNew = id === 'new'
  const navigate = useNavigate()
  const { reload } = useStore()
  const { toast } = useDialogs()
  const categories = useData<Category[]>('/admin/categories').data
  const all = useData<Product[]>('/admin/products').data
  const [p, setP] = useState<Product | null>(null)
  const [price, setPrice] = useState('')
  const [busy, setBusy] = useState('')
  const editor = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!all) return
    const x = isNew ? { id: 0, title: '', author: '', description: '', price: 0, discount: 0, best: false, kids: false, available: true, categoryId: 0, images: [] } : all.find((i) => i.id === Number(id))
    if (!x) { toast('Товар не знайдено', true); navigate('/admin/products', { replace: true }); return }
    setP(x)
    setPrice(x.price ? String(x.price / 100) : '')
  }, [all, id])
  useEffect(() => { if (p && editor.current) editor.current.innerHTML = cleanHtml(p.description) }, [p?.id])

  if (!p) return <div className="skeleton mt-4" aria-busy="true" />
  const set = (patch: Partial<Product>) => setP((x) => x && { ...x, ...patch })

  async function upload(files: FileList | null) {
    if (!files?.length) return
    try {
      for (const [i, f] of [...files].entries()) {
        setBusy(`Фото ${i + 1} з ${files.length}…`)
        const [full, small] = await Promise.all([shrink(f, 1200), shrink(f, 400)])
        const [a, b] = await Promise.all([full, small].map((body) => api<{ url: string }>('/admin/images', { body })))
        const image: Image = { url: a.url, thumb: b.url }
        setP((x) => x && { ...x, images: [...x.images, image] })
      }
    } catch (e) { toast(message(e), true) }
    setBusy('')
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const grosze = Math.round(Number(price.replace(',', '.')) * 100)
    if (!(grosze > 0)) return toast('Вкажіть ціну', true)
    setBusy('Зберігаємо…')
    try {
      await api('/admin/products', { json: { ...p, price: grosze, description: cleanHtml(editor.current!.innerHTML) } })
      void reload(true)
      toast(isNew ? 'Товар створено' : 'Товар оновлено')
      navigate('/admin/products')
    } catch (err) { toast(message(err), true); setBusy('') }
  }

  const toggle = (key: 'best' | 'available' | 'kids', label: string) => (
    <div className="form-check form-switch py-2"><input className="form-check-input" type="checkbox" role="switch" id={key} checked={p[key]} onChange={(e) => set({ [key]: e.target.checked })} /><label className="form-check-label" htmlFor={key}>{label}</label></div>
  )
  return (
    <Panel title={isNew ? 'Новий товар' : 'Редагування товару'}>
      <form className="row g-4" onSubmit={save}>
        <div className="col-lg-9">
          <div className="border p-3">
            <div className="form-floating py-2"><input id="title" className="form-control border-0 shadow" placeholder="Назва" required value={p.title} onChange={(e) => set({ title: e.target.value })} /><label htmlFor="title">Назва</label></div>
            <div className="py-2">
              <span id="desc" className="ms-2 text-muted">Опис</span>
              <div className="rich-tools">{TOOLS.map(([cmd, label, icon]) => <button key={cmd} type="button" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={() => { editor.current?.focus(); document.execCommand(cmd) }}><Icon name={icon} /></button>)}</div>
              <div ref={editor} className="rich" contentEditable suppressContentEditableWarning role="textbox" aria-multiline aria-labelledby="desc" />
            </div>
            <div className="form-floating py-2"><input id="author" className="form-control border-0 shadow" placeholder="Автор" required value={p.author} onChange={(e) => set({ author: e.target.value })} /><label htmlFor="author">Автор</label></div>
            <div className="row">
              <div className="col-sm-6"><div className="form-floating py-2"><input id="price" className="form-control border-0 shadow" inputMode="decimal" placeholder="Ціна" required value={price} onChange={(e) => setPrice(e.target.value)} /><label htmlFor="price">Ціна, zł</label></div></div>
              <div className="col-sm-6"><div className="form-floating py-2"><input id="discount" className="form-control border-0 shadow" type="number" min={0} max={100} step="any" placeholder="Знижка" value={p.discount} onChange={(e) => set({ discount: Number(e.target.value) })} /><label htmlFor="discount">Знижка, %</label></div></div>
            </div>
            {toggle('best', 'Хіт продажу')}{toggle('available', 'В наявності')}{toggle('kids', 'Для дітей')}
            <div className="form-floating py-2"><select id="category" className="form-select border-0 shadow" required value={p.categoryId || ''} onChange={(e) => set({ categoryId: Number(e.target.value) })}><option value="" disabled>Оберіть категорію</option>{categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><label htmlFor="category">Категорія</label></div>
            <div className="py-2 mb-3"><label htmlFor="files" className="ms-2 text-muted">Додати фото</label><input id="files" type="file" accept="image/*" multiple className="form-control border-0 shadow" disabled={!!busy} onChange={(e) => { const input = e.target; void upload(input.files).then(() => { input.value = '' }) }} /></div>
            <button className="btn btn-primary me-2" disabled={!!busy}>{busy || (isNew ? 'Створити' : 'Зберегти')}</button><Link to="/admin/products" className="btn btn-outline-secondary">До списку</Link>
          </div>
        </div>
        <div className="col-lg-3">
          <div className="row g-2">{p.images.map((im, i) => (
            <div key={im.url} className="col-6 col-lg-12"><div className="border p-2 text-center">
              <Cover src={im.thumb ?? im.url} alt={`Фото ${i + 1}`} className="img-fluid rounded border mb-2" />
              {i === 0 ? <span className="badge bg-warning text-dark d-block mb-2">Головне фото</span> : <button type="button" className="btn btn-outline-primary btn-sm w-100 mb-2" onClick={() => set({ images: [im, ...p.images.filter((x) => x !== im)] })}><Icon name="star-fill" /> Головне</button>}
              <button type="button" className="btn btn-danger btn-sm w-100" onClick={() => set({ images: p.images.filter((x) => x !== im) })}><Icon name="trash-fill" /> Прибрати</button>
            </div></div>
          ))}</div>
        </div>
      </form>
    </Panel>
  )
}

function Categories() {
  const { data, load } = useData<Category[]>('/admin/categories')
  const { reload } = useStore()
  const remove = useRemove()
  return (
    <Panel title="Категорії">
      <Create to="/admin/categories/new">Додати категорію</Create>
      <DataTable rows={data} columns={[{ title: 'Назва категорії', value: (c) => c.name }]}
        actions={(c) => <Actions to={`/admin/categories/${c.id}`} onDelete={() => void remove(`«${c.name}»`, `/admin/categories/${c.id}`).then((ok) => { if (ok) { void load(); void reload(true) } })} />} />
    </Panel>
  )
}

function CategoryEditor() {
  const { id } = useParams()
  const isNew = id === 'new'
  const navigate = useNavigate()
  const { reload } = useStore()
  const { toast } = useDialogs()
  const { data } = useData<Category[]>('/admin/categories')
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    try {
      await api('/admin/categories', { json: { ...(isNew ? {} : { id: Number(id) }), name: new FormData(e.currentTarget).get('name') } })
      void reload(true)
      toast('Категорію збережено')
      navigate('/admin/categories')
    } catch (err) { toast(message(err), true) }
  }
  if (!data) return <div className="skeleton mt-4" aria-busy="true" />
  return (
    <Panel title={isNew ? 'Нова категорія' : 'Редагування категорії'}>
      <form className="border p-3" onSubmit={save}>
        <div className="form-floating mb-3"><input id="name" name="name" className="form-control border-0 shadow" placeholder="Назва" maxLength={40} required defaultValue={data.find((c) => c.id === Number(id))?.name} /><label htmlFor="name">Назва категорії</label></div>
        <button className="btn btn-primary me-2">Зберегти</button><Link to="/admin/categories" className="btn btn-outline-secondary">До списку</Link>
      </form>
    </Panel>
  )
}

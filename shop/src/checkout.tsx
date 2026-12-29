import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { finalPrice, MAX_QTY, money, validateOrder, type FormErrors } from '../shared/shop.ts'
import { PAYMENT, type OrderForm } from '../shared/types.ts'
import { api, ApiError, message } from './api.ts'
import { useDialogs } from './dialogs.tsx'
import { Icon } from './icons.tsx'
import { useStore } from './store.tsx'
import { Cover, Notice, useTitle, WithCatalog } from './ui.tsx'

function useTotals() {
  const { lines } = useStore()
  const buyable = lines.filter((l) => l.product.available)
  return { lines, buyable, total: buyable.reduce((s, l) => s + finalPrice(l.product) * l.qty, 0) }
}

const many = (n: number) => { const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? 'товар' : d > 1 && d < 5 && (h < 12 || h > 14) ? 'товари' : 'товарів' }

export function CartPage() {
  useTitle('Кошик')
  const { catalog, setQty } = useStore()
  const { toast, confirm } = useDialogs()
  const { lines, buyable, total } = useTotals()

  async function remove(id: number, title: string) {
    if (!(await confirm('Видалити товар з кошика?', title))) return
    setQty(id, 0)
    toast('Товар видалено з кошика')
  }

  return (
    <div className="py-4 py-md-5 px-md-2">
      <div className="card shadow border-0">
        <div className="card-header bg-dark bg-gradient text-light py-4 border-0 d-flex justify-content-between align-items-center">
          <h2 className="fw-bold text-white mb-0"><Icon name="cart3" className="me-2" />Кошик</h2>
          {catalog && <span className="badge bg-primary fs-6">{lines.length ? `${lines.length} ${many(lines.length)}` : 'Кошик пустий :('}</span>}
        </div>
        <div className="card-body p-3 p-md-4">
          <WithCatalog>
            {lines.map(({ product: p, qty }) => (
              <div key={p.id} className="cart-row row align-items-center g-3">
                <div className="col-4 col-md-2 text-center">
                  <Link to={`/product/${p.id}`}>{p.image ? <Cover src={p.image} alt="" className="cart-photo img-fluid rounded-3 shadow" /> : <Icon name="book" className="text-muted fs-1" />}</Link>
                </div>
                <div className="col-8 col-md-4">
                  <h4 className="fs-5 fw-bold mb-2"><Link to={`/product/${p.id}`} className="text-dark text-decoration-none">{p.title}</Link></h4>
                  <p className="text-muted mb-2 small">{p.author}</p>
                  {p.best && <span className="badge bg-danger">Хіт продажу</span>}
                </div>
                <div className="col-7 col-md-4 text-center">
                  {p.available ? (
                    <>
                      <h5 className="keep-case text-primary fw-bold mb-2">{money(finalPrice(p) * qty)}</h5>
                      <div className="btn-group" role="group" aria-label={`Кількість: ${qty}`}>
                        <button className="btn btn-outline-primary px-3" aria-label="Менше" disabled={qty <= 1} onClick={() => setQty(p.id, qty - 1)}>−</button>
                        <span className="btn btn-outline-primary disabled opacity-100 px-3" aria-live="polite">{qty}</span>
                        <button className="btn btn-outline-primary px-3" aria-label="Більше" disabled={qty >= MAX_QTY} onClick={() => setQty(p.id, qty + 1)}>+</button>
                      </div>
                    </>
                  ) : <span className="text-danger small">Немає в наявності, у замовлення не потрапить</span>}
                </div>
                <div className="col-5 col-md-2 text-center"><button className="btn btn-outline-danger btn-sm" onClick={() => void remove(p.id, p.title)}><Icon name="trash-fill" /> Видалити</button></div>
              </div>
            ))}
          </WithCatalog>
        </div>
        <div className="card-footer bg-light border-0 py-4">
          <div className="row justify-content-center">
            <div className="col-lg-5"><div className="card border-0 shadow-sm"><div className="card-body p-4">
              <h4 className="fw-bold text-dark mb-4">Загальний рахунок</h4><hr />
              <div className="d-flex justify-content-between text-dark fw-bold fs-5"><span>Сума</span><span>{money(total)}</span></div>
            </div></div></div>
          </div>
          <div className="d-flex flex-wrap justify-content-center mt-4 gap-3">
            {buyable.length > 0 && <Link to="/checkout" className="btn btn-primary btn-lg px-4 px-md-5 py-3 fw-bold"><Icon name="credit-card" className="me-2" />Замовити</Link>}
            <Link to="/shop" className="btn btn-outline-primary btn-lg px-4 px-md-5 py-3 fw-bold"><Icon name="arrow-left" className="me-2" />Продовжити покупки</Link>
          </div>
        </div>
      </div>
    </div>
  )
}

const SAVED = 'delivery'
const blank: OrderForm = { name: '', phone: '', email: '', address: '', city: '', postalCode: '', paymentMethod: 'Card', comment: '' }

function savedForm(): OrderForm {
  try { return { ...blank, ...JSON.parse(localStorage.getItem(SAVED) ?? '{}') } } catch { return blank }
}

const FIELDS: { key: keyof OrderForm; label: string; type?: string; auto: string; max: number; hint?: string }[] = [
  { key: 'name', label: "Ім'я та прізвище", auto: 'name', max: 100 },
  { key: 'address', label: 'Адреса', auto: 'street-address', max: 100 },
  { key: 'city', label: 'Місто', auto: 'address-level2', max: 50 },
  { key: 'postalCode', label: 'Поштовий індекс', auto: 'postal-code', max: 20 },
  { key: 'phone', label: 'Номер телефону', type: 'tel', auto: 'tel', max: 25, hint: "Вкажіть номер телефону для зв'язку" },
  { key: 'email', label: "Електронна пошта (необов'язково)", type: 'email', auto: 'email', max: 200 },
]

export function Checkout() {
  useTitle('Оформлення замовлення')
  const { clear, reload } = useStore()
  const { buyable, total } = useTotals()
  const navigate = useNavigate()
  const [form, setForm] = useState(savedForm)
  const [errors, setErrors] = useState<FormErrors>({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  // Один ключ на спробу з тим самим кошиком: повторне надсилання не створить друге замовлення.
  const signature = JSON.stringify([form, buyable.map((l) => [l.product.id, l.qty]), total])
  const attempt = useRef({ signature: '', key: '' })

  useEffect(() => { formRef.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus() }, [errors])

  const change = (key: keyof OrderForm, value: string) => {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors(({ [key]: _, ...rest }) => rest)
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const website = new FormData(e.currentTarget).get('website')
    const found = validateOrder(form)
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true); setProblem('')
    if (attempt.current.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() }
    try {
      const { id } = await api<{ id: number }>('/orders', {
        json: { ...form, website, clientKey: attempt.current.key, total, items: buyable.map((l) => ({ productId: l.product.id, qty: l.qty })) },
      })
      try { localStorage.setItem(SAVED, JSON.stringify({ ...form, comment: '' })) } catch { /* не критично */ }
      navigate('/', { replace: true, state: { order: id } })
      clear()
    } catch (err) {
      setProblem(message(err))
      if (err instanceof ApiError) {
        if (err.data.fields) setErrors(err.data.fields as FormErrors)
        if (err.status === 409) await reload(true)
      }
      setBusy(false)
    }
  }

  return (
    <div className="py-4 py-md-5 px-md-2">
      <div className="card shadow">
        <div className="card-header bg-primary text-white"><h2 className="text-white mb-0">Створення замовлення</h2></div>
        <div className="card-body">
          <WithCatalog>
            {!buyable.length ? <Notice text="Кошик пустий :("><Link className="btn btn-primary" to="/shop">До магазину</Link></Notice> : (
              <form ref={formRef} className="row g-4" onSubmit={submit} noValidate>
                <div className="col-md-6">
                  <div className="card mb-4">
                    <div className="card-header"><h4 className="mb-0">Інформація про доставку</h4></div>
                    <div className="card-body">
                      {FIELDS.map(({ key, label, type, auto, max, hint }) => (
                        <div key={key} className="mb-3">
                          <label htmlFor={key}>{label}</label>
                          <input id={key} name={key} className={`form-control${errors[key] ? ' is-invalid' : ''}`} type={type ?? 'text'} autoComplete={auto} maxLength={max} value={form[key]}
                            aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `${key}-error` : undefined} onChange={(e) => change(key, e.target.value)} />
                          {errors[key] ? <span id={`${key}-error`} className="text-danger small">{errors[key]}</span> : hint && <small className="text-muted">{hint}</small>}
                        </div>
                      ))}
                      <label htmlFor="comment">Коментар (необов'язково)</label>
                      <textarea id="comment" className="form-control" rows={2} maxLength={500} value={form.comment} onChange={(e) => change('comment', e.target.value)} />
                      <label className="trap" aria-hidden="true">Сайт<input name="website" tabIndex={-1} autoComplete="off" /></label>
                    </div>
                  </div>
                  <div className="card">
                    <div className="card-header"><h4 className="mb-0">Оплата</h4></div>
                    <div className="card-body"><select className="form-select" aria-label="Спосіб оплати" value={form.paymentMethod} onChange={(e) => change('paymentMethod', e.target.value)}>
                      {Object.entries(PAYMENT).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select></div>
                  </div>
                </div>
                <div className="col-md-6">
                  <div className="card h-100">
                    <div className="card-header"><h4 className="mb-0">Ваше замовлення</h4></div>
                    <div className="card-body">
                      <table className="table">
                        <tbody>{buyable.map(({ product: p, qty }) => <tr key={p.id}><td>{p.title} x {qty}</td><td className="text-end text-nowrap">{money(finalPrice(p) * qty)}</td></tr>)}</tbody>
                        <tfoot><tr className="fw-bold"><td>Загальна сума замовлення:</td><td className="text-end text-nowrap">{money(total)}</td></tr></tfoot>
                      </table>
                      <p className="text-muted small">Після замовлення менеджер зв'яжеться з вами для підтвердження та оплати.</p>
                    </div>
                    <div className="card-footer bg-white">
                      {problem && <p className="text-danger" role="alert">{problem}</p>}
                      <button className="btn btn-primary btn-lg w-100" disabled={busy}><Icon name="check-circle" className="me-2" />{busy ? 'Надсилаємо…' : 'Підтвердити замовлення'}</button>
                    </div>
                  </div>
                </div>
              </form>
            )}
          </WithCatalog>
        </div>
      </div>
    </div>
  )
}

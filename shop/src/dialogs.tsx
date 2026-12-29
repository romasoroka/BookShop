import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icon } from './icons.tsx'

interface Ask { title: string; body?: ReactNode; confirm?: string; kind?: 'success' | 'warning' }
interface Dialogs {
  toast: (text: ReactNode, bad?: boolean) => void
  /** Попередження з «Скасувати»; true, якщо підтвердили. */
  confirm: (title: string, body?: string, confirm?: string) => Promise<boolean>
  success: (title: string, body: ReactNode) => Promise<boolean>
}

const Ctx = createContext<Dialogs>(null!)
export const useDialogs = () => useContext(Ctx)

export function DialogProvider({ children }: { children: ReactNode }) {
  const [notes, setNotes] = useState<{ id: number; text: ReactNode; bad?: boolean }[]>([])
  const [ask, setAsk] = useState<(Ask & { done: (ok: boolean) => void }) | null>(null)
  const nextId = useRef(0)

  const open = useCallback((a: Ask) => new Promise<boolean>((done) => setAsk((prev) => { prev?.done(false); return { ...a, done } })), [])
  const value = useMemo<Dialogs>(() => ({
    toast: (text, bad) => {
      const id = ++nextId.current
      setNotes((n) => [...n.slice(-2), { id, text, bad }])
      setTimeout(() => setNotes((n) => n.filter((x) => x.id !== id)), bad ? 7000 : 4000)
    },
    confirm: (title, body = 'Цю дію не можна скасувати!', confirm = 'Так, видалити!') => open({ title, body, confirm, kind: 'warning' }),
    success: (title, body) => open({ title, body, kind: 'success' }),
  }), [open])

  const close = (ok: boolean) => { ask?.done(ok); setAsk(null) }
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toasts" role="status">
        {notes.map((n) => <div key={n.id} className={`note${n.bad ? ' bad' : ''}`}><Icon name={n.bad ? 'exclamation-circle' : 'check-circle'} className="fs-4" /><div>{n.text}</div></div>)}
      </div>
      {ask && <AlertBox {...ask} close={close} />}
    </Ctx.Provider>
  )
}

function AlertBox({ title, body, confirm, kind, close }: Ask & { close: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal() }, [])
  return (
    <dialog ref={ref} className="alert-box" aria-labelledby="alert-title" onCancel={(e) => { e.preventDefault(); close(false) }}>
      {kind === 'success' ? <Icon name="check-circle" className="text-success" /> : <Icon name="exclamation-circle" className="text-warning" />}
      <h2 id="alert-title" className="h4 keep-case">{title}</h2>
      <div className="mb-4">{body}</div>
      <div className="d-flex flex-wrap justify-content-center gap-2">
        <button className={kind === 'success' ? 'btn btn-primary px-4' : 'btn btn-danger'} autoFocus={kind === 'success'} onClick={() => close(true)}>{confirm ?? 'OK'}</button>
        {kind === 'warning' && <button className="btn btn-outline-secondary" autoFocus onClick={() => close(false)}>Скасувати</button>}
      </div>
    </dialog>
  )
}

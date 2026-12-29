import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { safeLink } from '../shared/site.ts'
import { api, ApiError, message } from './api.ts'
import { useDialogs } from './dialogs.tsx'
import { Icon, type IconName } from './icons.tsx'
import { useStore } from './store.tsx'
import { cleanHtml } from './ui.tsx'

/** Дані адмінки. Якщо сесія закінчилась, повертає на вхід. */
export function useData<T>(path: string) {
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

/** Зменшує фото в браузері: повне до 1200px і мініатюра до 400px. */
export async function shrink(file: File, max: number): Promise<Blob> {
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

/** Поле з форматуванням. Початковий текст ставиться один раз: щоб замінити його, змініть key. */
export function RichText({ label, html, onChange, page }: { label: string; html: string; onChange: (html: string) => void; page?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const range = useRef<Range | null>(null)
  const [link, setLink] = useState<string | null>(null)
  const labelId = useId()
  useEffect(() => { box.current!.innerHTML = cleanHtml(html, page) }, [])
  const changed = () => onChange(cleanHtml(box.current!.innerHTML, page))
  const run = (cmd: string, value?: string) => { box.current!.focus(); document.execCommand(cmd, false, value); changed() }
  const heading = () => run('formatBlock', document.queryCommandValue('formatBlock').toLowerCase() === 'h3' ? 'p' : 'h3')
  function openLink() {
    const s = getSelection()
    range.current = s?.rangeCount && box.current!.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null
    setLink('')
  }
  function addLink() {
    const raw = link!.trim(), url = safeLink(raw) || safeLink(raw.includes('@') ? `mailto:${raw}` : `https://${raw}`)
    setLink(null)
    if (!raw) return
    box.current!.focus()
    if (range.current) { const s = getSelection()!; s.removeAllRanges(); s.addRange(range.current) }
    if (getSelection()!.isCollapsed) document.execCommand('insertText', false, ` ${raw}`)
    else document.execCommand('createLink', false, url)
    changed()
  }
  const tool = (label: string, icon: IconName, act: () => void) => <button key={label} type="button" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={act}><Icon name={icon} /></button>
  return (
    <div className="py-2">
      <span id={labelId} className="ms-2 text-muted">{label}</span>
      <div className="rich-tools">
        {page && tool('Підзаголовок', 'type-h3', heading)}
        {TOOLS.map(([cmd, name, icon]) => tool(name, icon, () => run(cmd)))}
        {page && tool('Посилання: спершу виділіть текст', 'link-45deg', openLink)}
      </div>
      {link !== null && (
        <div className="input-group input-group-sm">
          <input autoFocus className="form-control" aria-label="Адреса посилання" placeholder="Адреса: https://… або пошта" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLink() } }} />
          <button type="button" className="btn btn-primary" onClick={addLink}>Додати</button>
        </div>
      )}
      <div ref={box} className={`rich${page ? ' site-text' : ''}`} contentEditable suppressContentEditableWarning role="textbox" aria-multiline aria-labelledby={labelId} onInput={changed} />
    </div>
  )
}

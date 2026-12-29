import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Env } from './index.ts'

const COOKIE = 'admin'
const DAYS = 30
const enc = new TextEncoder()

async function hmac(secret: string, text: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)))
}

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')

/** Порівняння без витоку через час: порівнюємо HMAC-и однакової довжини. */
async function same(secret: string, a: string, b: string) {
  const [x, y] = await Promise.all([hmac(secret, a), hmac(secret, b)])
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0
}

type Ctx = Context<{ Bindings: Env }>

const ROUNDS = 20_000 // більше не вкладається в ліміт CPU безкоштовного Workers; без ADMIN_PASSWORD хеш не підібрати

/** Хеш пароля. ADMIN_PASSWORD підмішується як «перець», якого в базі немає. */
async function hash(secret: string, password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', await hmac(secret, `password:${password}`), 'PBKDF2', false, ['deriveBits'])
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ROUNDS }, key, 256)))
}

/** Позначка секрету: якщо ADMIN_PASSWORD замінили, пароль із бази більше не діє. Так відновлюють забутий пароль. */
const mark = async (secret: string) => hex(await hmac(secret, 'mark')).slice(0, 8)

/** Пароль, змінений в адмінці: «позначка.сіль.хеш». Порожньо, якщо діє ADMIN_PASSWORD. */
async function stored(env: Env, secret: string): Promise<string> {
  const value = await env.DB.prepare("SELECT value FROM settings WHERE key = 'admin_password'").first<string>('value')
  return value?.startsWith(`${await mark(secret)}.`) ? value : ''
}

async function matches(secret: string, saved: string, password: string) {
  if (!saved) return same(secret, password, secret)
  const [, salt, expected] = saved.split('.')
  return same(secret, expected, await hash(secret, password, salt))
}

// У підпис входить поточний пароль, тож після його зміни всі старі входи перестають діяти.
const sign = async (secret: string, saved: string, exp: string) => hex(await hmac(secret, `session:${exp}${saved && `:${saved}`}`))

async function startSession(c: Ctx, secret: string, saved: string) {
  const exp = String(Date.now() + DAYS * 864e5)
  setCookie(c, COOKIE, `${exp}.${await sign(secret, saved, exp)}`, {
    httpOnly: true, secure: true, sameSite: 'Strict', path: '/api/admin', maxAge: DAYS * 86400,
  })
}

export async function login(c: Ctx, password: string): Promise<boolean> {
  const secret = c.env.ADMIN_PASSWORD
  if (!secret) return false
  const saved = await stored(c.env, secret)
  if (!(await matches(secret, saved, password))) return false
  await startSession(c, secret, saved)
  return true
}

/** Змінює пароль і лишає ввійшовшим лише цей браузер. false — поточний пароль неправильний. */
export async function changePassword(c: Ctx, current: string, next: string): Promise<boolean> {
  const secret = c.env.ADMIN_PASSWORD
  if (!secret || !(await matches(secret, await stored(c.env, secret), current))) return false
  const salt = crypto.randomUUID()
  const saved = `${await mark(secret)}.${salt}.${await hash(secret, next, salt)}`
  await c.env.DB.prepare("INSERT INTO settings (key, value) VALUES ('admin_password', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(saved).run()
  await startSession(c, secret, saved)
  return true
}

export const logout = (c: Ctx) => deleteCookie(c, COOKIE, { path: '/api/admin', secure: true })

export async function isAdmin(c: Ctx): Promise<boolean> {
  const secret = c.env.ADMIN_PASSWORD
  const [exp, sig] = (getCookie(c, COOKIE) ?? '').split('.')
  if (!secret || !exp || !sig || !(Number(exp) > Date.now())) return false
  return same(secret, sig, await sign(secret, await stored(c.env, secret), exp))
}

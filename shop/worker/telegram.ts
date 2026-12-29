import { money } from '../shared/shop.ts'
import { PAYMENT, type Order } from '../shared/types.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function orderMessage(o: Order): string {
  const items = o.items.map((i) => `   • ${esc(i.title)} x ${i.qty} = ${money(i.price * i.qty)}`)
  // Ліміт Telegram — 4096 символів; повний список завжди є в адмінці.
  const shown = items.slice(0, 25)
  if (items.length > shown.length) shown.push(`   … і ще ${items.length - shown.length}`)
  return [
    '<b>Нове замовлення!</b>', '',
    `<b>Номер замовлення:</b> #${o.id}`, '',
    '<b>Інформація про клієнта:</b>',
    `   • Ім'я: ${esc(o.name)}`,
    `   • Телефон: ${esc(o.phone)}`,
    ...(o.email ? [`   • Email: ${esc(o.email)}`] : []), '',
    '<b>Доставка:</b>',
    `   • Адреса: ${esc(o.address)}`,
    `   • Місто: ${esc(o.city)}`,
    `   • Індекс: ${esc(o.postalCode)}`, '',
    `<b>Метод оплати:</b> ${PAYMENT[o.paymentMethod]}`,
    ...(o.comment ? [`<b>Коментар:</b> ${esc(o.comment)}`] : []), '',
    '<b>Товари:</b>', ...shown, '',
    `<b>Загальна сума:</b> ${money(o.total)}`,
  ].join('\n')
}

export async function notify(token: string, chatId: string, order: Order) {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: orderMessage(order), parse_mode: 'HTML' }),
  })
  if (!res.ok) console.error(`Telegram: замовлення #${order.id} не надіслано, ${res.status}`, await res.text())
}

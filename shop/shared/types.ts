import type { Site } from './site.ts'

export interface Category { id: number; name: string }
export interface Image { url: string; thumb?: string }

export interface ProductCard {
  id: number
  title: string
  author: string
  price: number // у грошах
  discount: number
  best: boolean
  kids: boolean
  available: boolean
  categoryId: number
  image: string | null
}

export interface Product extends Omit<ProductCard, 'image'> {
  description: string
  images: Image[]
}

export interface Catalog { categories: Category[]; products: ProductCard[]; site: Site }

export interface OrderItem { productId: number; title: string; price: number; qty: number }

export const STATUSES = ['Замовлено', 'Відправлено', 'Доставлено', 'Завершено', 'Скасовано'] as const
export const PAYMENT: Record<string, string> = { Card: 'Картою', CashOnDelivery: 'Готівкою' }

export interface OrderForm {
  name: string
  phone: string
  email: string
  address: string
  city: string
  postalCode: string
  paymentMethod: string
  comment: string
}

export interface Order extends OrderForm {
  id: number
  createdAt: string
  status: string
  total: number
  items: OrderItem[]
}

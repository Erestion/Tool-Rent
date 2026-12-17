export interface User {
  id: number
  name: string
  email: string
  role: 'user' | 'staff' | 'admin'
}

export class ApiError extends Error {
  status: number
  fields: Record<string, string>
  constructor(message: string, status: number, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

const TOKEN_KEY = 'toolrent_token'
export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (t: string | null) =>
  t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY)

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken()
  const res = await fetch(`/api${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error ?? 'Помилка запиту', res.status, data.fields)
  return data as T
}

export interface Category {
  id: number
  name: string
}

export interface ToolSummary {
  id: number
  title: string
  price_per_day: string
  city: string
  category_id: number
  category_name: string
  photo: string | null
}

export interface ToolDetails {
  id: number
  title: string
  description: string
  price_per_day: string
  deposit: string
  city: string
  status: 'pending' | 'active' | 'rejected' | 'inactive'
  category_id: number
  category_name: string
  owner_id: number
  owner_name: string
  photos: string[]
}

export const formatPrice = (v: string | number) => `${Number(v).toLocaleString('uk-UA')} ₴`

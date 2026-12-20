import { useEffect, useState } from 'react'
import { api, ApiError, type Category, type ToolSummary } from '../api'
import ToolCard from '../components/ToolCard'

const LIMIT = 12

export default function Home() {
  const [categories, setCategories] = useState<Category[]>([])
  const [category, setCategory] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  // Поля форми та застосовані фільтри окремо: запит іде після натискання «Знайти»
  const empty = { q: '', city: '', minPrice: '', maxPrice: '' }
  const [form, setForm] = useState(empty)
  const [filters, setFilters] = useState(empty)
  const [tools, setTools] = useState<ToolSummary[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api<{ categories: Category[] }>('/categories').then((r) => setCategories(r.categories)).catch(() => {})
  }, [])

  useEffect(() => {
    setLoading(true)
    setError('')
    const qs = new URLSearchParams({ page: String(page), limit: String(LIMIT) })
    if (category) qs.set('category', String(category))
    for (const [k, v] of Object.entries(filters)) if (v.trim()) qs.set(k, v.trim())
    api<{ tools: ToolSummary[]; total: number }>(`/tools?${qs}`)
      .then((r) => {
        setTools(r.tools)
        setTotal(r.total)
      })
      .catch((e) => {
        setTools([])
        setTotal(0)
        setError(e instanceof ApiError && e.status === 400 ? e.message : 'Не вдалося завантажити каталог')
      })
      .finally(() => setLoading(false))
  }, [category, page, filters])

  const pages = Math.max(1, Math.ceil(total / LIMIT))
  const pick = (id: number | null) => {
    setCategory(id)
    setPage(1)
  }

  const hasFilters = Object.values(filters).some((v) => v.trim())
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  const search = (e: React.FormEvent) => {
    e.preventDefault()
    setFilters(form)
    setPage(1)
  }
  const reset = () => {
    setForm(empty)
    setFilters(empty)
    setPage(1)
  }

  return (
    <>
      <h1>Каталог інструментів</h1>
      <form className="search-form" onSubmit={search}>
        <input type="search" placeholder="Пошук за назвою" value={form.q} onChange={set('q')} aria-label="Пошук за назвою" />
        <input type="text" placeholder="Місто" value={form.city} onChange={set('city')} aria-label="Місто" />
        <input type="number" min="0" placeholder="Ціна від" value={form.minPrice} onChange={set('minPrice')} aria-label="Ціна від" />
        <input type="number" min="0" placeholder="Ціна до" value={form.maxPrice} onChange={set('maxPrice')} aria-label="Ціна до" />
        <button className="btn" type="submit">Знайти</button>
        {(hasFilters || Object.values(form).some((v) => v)) && (
          <button className="btn btn-secondary" type="button" onClick={reset}>Скинути</button>
        )}
      </form>
      <div className="chips">
        <button className={`chip ${category === null ? 'active' : ''}`} onClick={() => pick(null)}>Усі</button>
        {categories.map((c) => (
          <button key={c.id} className={`chip ${category === c.id ? 'active' : ''}`} onClick={() => pick(c.id)}>
            {c.name}
          </button>
        ))}
      </div>
      {error && <div className="error form-error">{error}</div>}
      {loading ? (
        <p className="muted">Завантаження…</p>
      ) : tools.length === 0 ? (
        <p className="muted">
          {hasFilters || category ? 'Нічого не знайдено за вашим запитом. Спробуйте змінити або скинути фільтри.' : 'Поки немає жодного інструменту.'}
        </p>
      ) : (
        <div className="grid">
          {tools.map((t) => (
            <ToolCard key={t.id} tool={t} />
          ))}
        </div>
      )}
      {pages > 1 && (
        <div className="pager">
          <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Назад</button>
          <span className="muted">Сторінка {page} з {pages}</span>
          <button className="btn" disabled={page >= pages} onClick={() => setPage(page + 1)}>Далі →</button>
        </div>
      )}
    </>
  )
}

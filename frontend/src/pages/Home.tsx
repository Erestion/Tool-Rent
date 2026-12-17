import { useEffect, useState } from 'react'
import { api, type Category, type ToolSummary } from '../api'
import ToolCard from '../components/ToolCard'

const LIMIT = 12

export default function Home() {
  const [categories, setCategories] = useState<Category[]>([])
  const [category, setCategory] = useState<number | null>(null)
  const [page, setPage] = useState(1)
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
    api<{ tools: ToolSummary[]; total: number }>(`/tools?${qs}`)
      .then((r) => {
        setTools(r.tools)
        setTotal(r.total)
      })
      .catch(() => setError('Не вдалося завантажити каталог'))
      .finally(() => setLoading(false))
  }, [category, page])

  const pages = Math.max(1, Math.ceil(total / LIMIT))
  const pick = (id: number | null) => {
    setCategory(id)
    setPage(1)
  }

  return (
    <>
      <h1>Каталог інструментів</h1>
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
        <p className="muted">У цій категорії поки немає інструментів.</p>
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

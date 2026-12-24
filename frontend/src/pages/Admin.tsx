import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { api, ApiError, formatPrice } from '../api'
import { useAuth } from '../auth'

interface Pending {
  id: number
  title: string
  description: string
  price_per_day: string
  deposit: string
  city: string
  category_name: string
  owner_name: string
  photo: string | null
}

// Модерація оголошень адміністратором (SCRUM-25)
export default function Admin() {
  const { user, loading } = useAuth()
  const [tools, setTools] = useState<Pending[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api<{ tools: Pending[] }>('/admin/tools?status=pending').then((r) => setTools(r.tools)).catch(() => setError('Не вдалося завантажити чергу'))
  }, [])

  useEffect(() => {
    if (user?.role === 'admin') load()
  }, [user, load])

  if (loading) return <p className="muted">Завантаження…</p>
  if (!user || user.role !== 'admin') return <Navigate to="/" replace />

  async function act(id: number, action: 'approve' | 'reject') {
    setError('')
    try {
      await api(`/admin/tools/${id}/${action}`, { method: 'PATCH' })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Дію не виконано')
    }
    load()
  }

  return (
    <section>
      <h1>Модерація оголошень</h1>
      {error && <div className="error form-error">{error}</div>}
      {!tools ? (
        <p className="muted">Завантаження…</p>
      ) : tools.length === 0 ? (
        <p className="muted">Черга порожня: усі оголошення перевірено.</p>
      ) : (
        tools.map((t) => (
          <article key={t.id} className="card mod-item">
            {t.photo ? <img src={t.photo} alt={t.title} /> : <div className="no-photo">Немає фото</div>}
            <div>
              <h3><Link to={`/tools/${t.id}`}>{t.title}</Link></h3>
              <p className="muted small">{t.category_name} · {t.city} · {t.owner_name}</p>
              <p>{formatPrice(t.price_per_day)} / доба, застава {formatPrice(t.deposit)}</p>
              <p className="descr">{t.description || 'Опис відсутній.'}</p>
              <button className="btn" onClick={() => act(t.id, 'approve')}>Схвалити</button>{' '}
              <button className="btn btn-danger" onClick={() => act(t.id, 'reject')}>Відхилити</button>
            </div>
          </article>
        ))
      )}
    </section>
  )
}

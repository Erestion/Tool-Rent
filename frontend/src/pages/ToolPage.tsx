import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, formatPrice, type ToolDetails } from '../api'
import { useAuth } from '../auth'
import BookingPanel from '../components/BookingPanel'

const STATUS_LABEL: Record<string, string> = {
  pending: 'Очікує модерації (бачите лише ви)',
  rejected: 'Відхилено модератором',
  inactive: 'Знято з публікації',
}

export default function ToolPage() {
  const { id } = useParams()
  const [tool, setTool] = useState<ToolDetails | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState('')
  const [photo, setPhoto] = useState(0)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const { user } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    setTool(null)
    setNotFound(false)
    api<{ tool: ToolDetails }>(`/tools/${id}`)
      .then((r) => setTool(r.tool))
      .catch((e) => (e instanceof ApiError && e.status === 404 ? setNotFound(true) : setError('Не вдалося завантажити')))
  }, [id])

  const isOwner = !!tool && !!user && user.id === tool.owner_id

  async function unpublish() {
    setBusy(true)
    try {
      await api(`/tools/${id}/unpublish`, { method: 'PATCH' })
      setTool((t) => (t ? { ...t, status: 'inactive' } : t))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Не вдалося зняти з публікації')
    } finally {
      setBusy(false)
    }
  }

  async function publish() {
    setBusy(true)
    try {
      const r = await api<{ tool: { status: ToolDetails['status'] } }>(`/tools/${id}/publish`, { method: 'PATCH' })
      setTool((t) => (t ? { ...t, status: r.tool.status } : t))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Не вдалося опублікувати')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await api(`/tools/${id}`, { method: 'DELETE' })
      navigate('/my-tools')
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Не вдалося видалити')
      setBusy(false)
    }
  }

  if (notFound)
    return (
      <section className="card center">
        <h1>Інструмент не знайдено</h1>
        <p className="muted">Оголошення не існує або було знято з публікації.</p>
        <Link to="/" className="btn">До каталогу</Link>
      </section>
    )
  if (error && !tool) return <div className="error form-error">{error}</div>
  if (!tool) return <p className="muted">Завантаження…</p>

  return (
    <article className="card tool-page">
      <div className="gallery">
        {tool.photos.length ? (
          <>
            <img className="main-photo" src={tool.photos[photo]} alt={tool.title} />
            {tool.photos.length > 1 && (
              <div className="thumbs">
                {tool.photos.map((p, i) => (
                  <img key={p + i} src={p} alt="" className={i === photo ? 'active' : ''} onClick={() => setPhoto(i)} />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="no-photo big">Немає фото</div>
        )}
      </div>
      <div>
        <p className="muted small"><Link to="/">Каталог</Link> / {tool.category_name}</p>
        <h1>{tool.title}</h1>
        {tool.status !== 'active' && <div className="notice">{STATUS_LABEL[tool.status]}</div>}
        <div className="price big">{formatPrice(tool.price_per_day)} <span className="muted small">/ доба</span></div>
        <p>Застава: <b>{formatPrice(tool.deposit)}</b></p>
        <p>Місто: <b>{tool.city}</b></p>
        <p>Орендодавець: <b>{tool.owner_name}</b></p>
        <h3>Опис</h3>
        <p className="descr">{tool.description || 'Опис відсутній.'}</p>
        {tool.status === 'active' && <BookingPanel tool={tool} />}
        {isOwner && (
          <div className="owner-actions">
            <h3>Керування оголошенням</h3>
            <Link to={`/tools/${tool.id}/edit`} className="btn btn-secondary">Редагувати</Link>{' '}
            {tool.status === 'active' && (
              <button className="btn btn-secondary" disabled={busy} onClick={unpublish}>Зняти з публікації</button>
            )}
            {tool.status === 'inactive' && (
              <button className="btn" disabled={busy} onClick={publish}>Опублікувати знову</button>
            )}{' '}
            {!confirmDelete ? (
              <button className="btn btn-danger" disabled={busy} onClick={() => setConfirmDelete(true)}>Видалити</button>
            ) : (
              <span className="notice">
                Видалити оголошення назавжди?{' '}
                <button className="btn btn-danger" disabled={busy} onClick={remove}>Так, видалити</button>{' '}
                <button className="btn btn-secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>Скасувати</button>
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  )
}

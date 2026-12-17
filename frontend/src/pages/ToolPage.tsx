import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, ApiError, formatPrice, type ToolDetails } from '../api'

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

  useEffect(() => {
    setTool(null)
    setNotFound(false)
    api<{ tool: ToolDetails }>(`/tools/${id}`)
      .then((r) => setTool(r.tool))
      .catch((e) => (e instanceof ApiError && e.status === 404 ? setNotFound(true) : setError('Не вдалося завантажити')))
  }, [id])

  if (notFound)
    return (
      <section className="card center">
        <h1>Інструмент не знайдено</h1>
        <p className="muted">Оголошення не існує або було знято з публікації.</p>
        <Link to="/" className="btn">До каталогу</Link>
      </section>
    )
  if (error) return <div className="error form-error">{error}</div>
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
        <button className="btn" disabled title="Бронювання зʼявиться в Спринті 2">Забронювати</button>
      </div>
    </article>
  )
}

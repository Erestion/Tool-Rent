import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type Category, type ToolDetails } from '../api'
import { useAuth } from '../auth'

export default function NewTool() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const { id } = useParams()
  const editing = !!id
  const [categories, setCategories] = useState<Category[]>([])
  const [v, setV] = useState({ title: '', description: '', category_id: '', price_per_day: '', deposit: '', city: '', photos: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<{ categories: Category[] }>('/categories').then((r) => setCategories(r.categories)).catch(() => {})
  }, [])

  useEffect(() => {
    if (!id) return
    api<{ tool: ToolDetails }>(`/tools/${id}`)
      .then(({ tool: t }) =>
        setV({
          title: t.title,
          description: t.description,
          category_id: String(t.category_id),
          price_per_day: String(t.price_per_day),
          deposit: String(t.deposit),
          city: t.city,
          photos: t.photos.join('\n'),
        }),
      )
      .catch(() => setFormError('Не вдалося завантажити оголошення'))
  }, [id])

  if (loading) return <p className="muted">Завантаження…</p>
  if (!user) return <Navigate to="/login" replace />

  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const errs: Record<string, string> = {}
    if (v.title.trim().length < 3) errs.title = 'Назва має містити щонайменше 3 символи'
    if (!v.category_id) errs.category_id = 'Оберіть категорію'
    if (!(Number(v.price_per_day) > 0)) errs.price_per_day = 'Ціна має бути більшою за 0'
    if (v.city.trim().length < 2) errs.city = 'Вкажіть місто'
    const photos = v.photos.split('\n').map((s) => s.trim()).filter(Boolean)
    if (photos.length > 5) errs.photos = 'Не більше 5 фото'
    setErrors(errs)
    if (Object.keys(errs).length) return

    setBusy(true)
    try {
      const r = await api<{ tool: { id: number } }>(editing ? `/tools/${id}` : '/tools', {
        method: editing ? 'PUT' : 'POST',
        body: {
          title: v.title.trim(),
          description: v.description.trim(),
          category_id: Number(v.category_id),
          price_per_day: Number(v.price_per_day),
          deposit: v.deposit ? Number(v.deposit) : 0,
          city: v.city.trim(),
          photos,
        },
      })
      navigate(`/tools/${editing ? id : r.tool.id}`)
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields ?? {})
        if (!err.fields || !Object.keys(err.fields).length) setFormError(err.message)
      } else setFormError('Не вдалося зʼєднатися з сервером')
    } finally {
      setBusy(false)
    }
  }

  const err = (k: string) => errors[k] && <span className="error">{errors[k]}</span>

  return (
    <form className="card form wide" onSubmit={submit} noValidate>
      <h1>{editing ? 'Редагування оголошення' : 'Нове оголошення'}</h1>
      <label>Назва<input value={v.title} onChange={set('title')} aria-invalid={!!errors.title} />{err('title')}</label>
      <label>Категорія
        <select value={v.category_id} onChange={set('category_id')} aria-invalid={!!errors.category_id}>
          <option value="">— оберіть —</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {err('category_id')}
      </label>
      <label>Опис<textarea rows={4} value={v.description} onChange={set('description')} /></label>
      <div className="row">
        <label>Ціна за добу, ₴<input type="number" min="0" value={v.price_per_day} onChange={set('price_per_day')} aria-invalid={!!errors.price_per_day} />{err('price_per_day')}</label>
        <label>Застава, ₴<input type="number" min="0" value={v.deposit} onChange={set('deposit')} aria-invalid={!!errors.deposit} />{err('deposit')}</label>
      </div>
      <label>Місто<input value={v.city} onChange={set('city')} aria-invalid={!!errors.city} />{err('city')}</label>
      <label>Посилання на фото (по одному в рядку, до 5)
        <textarea rows={3} value={v.photos} onChange={set('photos')} placeholder="https://…" aria-invalid={!!errors.photos} />
        {err('photos')}
      </label>
      {formError && <div className="error form-error">{formError}</div>}
      <button className="btn" disabled={busy}>{busy ? 'Збереження…' : editing ? 'Зберегти зміни' : 'Опублікувати'}</button>
    </form>
  )
}

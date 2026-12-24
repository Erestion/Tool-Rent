import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { api, ApiError, formatPrice } from '../api'
import { useAuth } from '../auth'

interface Booking {
  id: number
  tool_id: number
  tool_title: string
  start_date: string
  end_date: string
  total_price: string
  deposit: string
  status: string
  renter_name?: string
}

const STATUS: Record<string, string> = {
  pending: 'Очікує підтвердження',
  confirmed: 'Підтверджено',
  rejected: 'Відхилено',
  cancelled: 'Скасовано',
  issued: 'Видано',
  returned: 'Повернено',
}

const todayIso = () => new Date().toLocaleDateString('sv-SE')

// Мої бронювання та скасування (SCRUM-23), заявки власника (SCRUM-21), видача й повернення (SCRUM-61)
export default function MyBookings() {
  const { user, loading } = useAuth()
  const [mine, setMine] = useState<Booking[] | null>(null)
  const [incoming, setIncoming] = useState<Booking[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api<{ bookings: Booking[] }>('/my/bookings').then((r) => setMine(r.bookings)).catch(() => setError('Не вдалося завантажити бронювання'))
    api<{ bookings: Booking[] }>('/my/tool-bookings').then((r) => setIncoming(r.bookings)).catch(() => {})
  }, [])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  if (loading) return <p className="muted">Завантаження…</p>
  if (!user) return <Navigate to="/login" replace />

  async function act(id: number, action: string) {
    setError('')
    try {
      await api(`/bookings/${id}/${action}`, { method: 'PATCH' })
      load()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Дію не виконано')
      load()
    }
  }

  const row = (b: Booking, owner: boolean) => (
    <tr key={b.id}>
      <td><Link to={`/tools/${b.tool_id}`}>{b.tool_title}</Link>{owner && <div className="muted small">Орендар: {b.renter_name}</div>}</td>
      <td>{b.start_date} — {b.end_date}</td>
      <td>{formatPrice(b.total_price)}<div className="muted small">застава {formatPrice(b.deposit)}</div></td>
      <td><span className={`status status-${b.status}`}>{STATUS[b.status] ?? b.status}</span></td>
      <td className="actions">
        {!owner && (b.status === 'pending' || b.status === 'confirmed') && b.start_date > todayIso() && (
          <button className="btn btn-secondary" onClick={() => act(b.id, 'cancel')}>Скасувати</button>
        )}
        {owner && b.status === 'pending' && (
          <>
            <button className="btn" onClick={() => act(b.id, 'confirm')}>Підтвердити</button>{' '}
            <button className="btn btn-danger" onClick={() => act(b.id, 'reject')}>Відхилити</button>
          </>
        )}
        {owner && b.status === 'confirmed' && <button className="btn" onClick={() => act(b.id, 'issue')}>Видати</button>}
        {owner && b.status === 'issued' && <button className="btn" onClick={() => act(b.id, 'return')}>Повернуто</button>}
      </td>
    </tr>
  )

  const head = (
    <thead>
      <tr><th>Інструмент</th><th>Дати</th><th>Сума</th><th>Статус</th><th /></tr>
    </thead>
  )

  return (
    <section>
      <h1>Мої бронювання</h1>
      {error && <div className="error form-error">{error}</div>}
      {!mine ? (
        <p className="muted">Завантаження…</p>
      ) : mine.length === 0 ? (
        <p className="muted">Ви ще нічого не бронювали. <Link to="/">До каталогу</Link></p>
      ) : (
        <table className="table">{head}<tbody>{mine.map((b) => row(b, false))}</tbody></table>
      )}

      <h2>Заявки на мої інструменти</h2>
      {!incoming ? (
        <p className="muted">Завантаження…</p>
      ) : incoming.length === 0 ? (
        <p className="muted">Заявок поки немає.</p>
      ) : (
        <table className="table">{head}<tbody>{incoming.map((b) => row(b, true))}</tbody></table>
      )}
    </section>
  )
}

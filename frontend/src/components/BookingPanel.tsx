import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError, formatPrice, type ToolDetails } from '../api'
import { useAuth } from '../auth'

interface Availability {
  today: string
  busy: { start_date: string; end_date: string }[]
}

const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень']
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд']

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const diffDays = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1

// Календар доступності та форма бронювання (SCRUM-18, SCRUM-19)
export default function BookingPanel({ tool }: { tool: ToolDetails }) {
  const { user } = useAuth()
  const [av, setAv] = useState<Availability | null>(null)
  const [month, setMonth] = useState<{ y: number; m: number } | null>(null)
  const [start, setStart] = useState<string | null>(null)
  const [end, setEnd] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    api<Availability>(`/tools/${tool.id}/availability`)
      .then((r) => {
        setAv(r)
        const [y, m] = r.today.split('-').map(Number)
        setMonth({ y, m: m - 1 })
      })
      .catch(() => setError('Не вдалося завантажити календар'))
  }, [tool.id])

  const isBusy = useMemo(() => {
    const ranges = av?.busy ?? []
    return (d: string) => ranges.some((r) => d >= r.start_date && d <= r.end_date)
  }, [av])

  if (!av || !month) return error ? <div className="error">{error}</div> : null

  const rangeBusy = (a: string, b: string) => (av.busy ?? []).some((r) => r.start_date <= b && r.end_date >= a)

  function pick(d: string) {
    setError('')
    setDone(false)
    if (!start || end) {
      setStart(d)
      setEnd(null)
    } else if (d < start) {
      setStart(d)
    } else if (rangeBusy(start, d)) {
      setError('У вибраному періоді є зайняті дати')
    } else {
      setEnd(d)
    }
  }

  const first = new Date(month.y, month.m, 1)
  const offset = (first.getDay() + 6) % 7
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate()
  const cells: (string | null)[] = [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => iso(month.y, month.m, i + 1))]
  const shift = (n: number) => {
    const d = new Date(month.y, month.m + n, 1)
    setMonth({ y: d.getFullYear(), m: d.getMonth() })
  }

  const nights = start && end ? diffDays(start, end) : start ? 1 : 0
  const total = nights * Number(tool.price_per_day)

  async function book() {
    if (!start) return
    setBusy(true)
    setError('')
    try {
      await api(`/tools/${tool.id}/bookings`, { method: 'POST', body: { start_date: start, end_date: end ?? start } })
      setDone(true)
      setStart(null)
      setEnd(null)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Не вдалося створити бронювання')
    } finally {
      setBusy(false)
    }
  }

  const isOwner = user?.id === tool.owner_id

  return (
    <div className="booking">
      <h3>Доступність</h3>
      <div className="cal">
        <div className="cal-head">
          <button type="button" className="btn btn-secondary" onClick={() => shift(-1)}>←</button>
          <b>{MONTHS[month.m]} {month.y}</b>
          <button type="button" className="btn btn-secondary" onClick={() => shift(1)}>→</button>
        </div>
        <div className="cal-grid">
          {WEEKDAYS.map((w) => <span key={w} className="cal-wd">{w}</span>)}
          {cells.map((d, i) => {
            if (!d) return <span key={`e${i}`} />
            const past = d < av.today
            const taken = isBusy(d)
            const inRange = start && (end ? d >= start && d <= end : d === start)
            return (
              <button
                type="button"
                key={d}
                disabled={past || taken}
                className={`cal-day ${taken ? 'busy' : ''} ${inRange ? 'sel' : ''}`}
                title={taken ? 'Зайнято' : undefined}
                onClick={() => pick(d)}
              >
                {Number(d.slice(8))}
              </button>
            )
          })}
        </div>
        <p className="muted small"><span className="legend busy" /> зайнято <span className="legend sel" /> ваш вибір</p>
      </div>

      {isOwner ? (
        <p className="muted">Це ваш інструмент: бронювати його не можна.</p>
      ) : !user ? (
        <p><Link to="/login">Увійдіть</Link>, щоб забронювати.</p>
      ) : (
        <>
          {start && (
            <p>
              Період: <b>{start}{end && end !== start ? ` — ${end}` : ''}</b> ({nights} {nights === 1 ? 'доба' : 'діб'})<br />
              Вартість оренди: <b>{formatPrice(total)}</b>, застава: <b>{formatPrice(tool.deposit)}</b>
            </p>
          )}
          <button className="btn" disabled={!start || busy} onClick={book}>{busy ? 'Надсилання…' : 'Забронювати'}</button>
        </>
      )}
      {error && <div className="error form-error">{error}</div>}
      {done && (
        <div className="notice">Заявку надіслано власнику. Статус дивіться в розділі <Link to="/my-bookings">Мої бронювання</Link>.</div>
      )}
    </div>
  )
}

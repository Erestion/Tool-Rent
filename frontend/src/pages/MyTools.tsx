import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type ToolSummary } from '../api'
import ToolCard from '../components/ToolCard'

type MyTool = ToolSummary & { status: string }

const STATUS_LABEL: Record<string, string> = {
  active: 'Опубліковано',
  pending: 'На модерації',
  rejected: 'Відхилено',
  inactive: 'Знято з публікації',
}

export default function MyTools() {
  const [tools, setTools] = useState<MyTool[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api<{ tools: MyTool[] }>('/my/tools')
      .then((r) => setTools(r.tools))
      .catch(() => setError('Не вдалося завантажити оголошення'))
  }, [])

  if (error) return <div className="error form-error">{error}</div>
  if (!tools) return <p className="muted">Завантаження…</p>

  return (
    <section>
      <h1>Мої оголошення</h1>
      {tools.length === 0 ? (
        <p className="muted">
          У вас ще немає оголошень. <Link to="/tools/new">Додати оголошення</Link>
        </p>
      ) : (
        <div className="grid">
          {tools.map((t) => (
            <div key={t.id}>
              <ToolCard tool={t} />
              <div className="notice small">{STATUS_LABEL[t.status] ?? t.status}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

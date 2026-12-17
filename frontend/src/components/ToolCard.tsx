import { Link } from 'react-router-dom'
import { formatPrice, type ToolSummary } from '../api'

export default function ToolCard({ tool }: { tool: ToolSummary }) {
  return (
    <Link to={`/tools/${tool.id}`} className="tool-card">
      {tool.photo ? (
        <img src={tool.photo} alt={tool.title} loading="lazy" />
      ) : (
        <div className="no-photo">Немає фото</div>
      )}
      <div className="tool-card-body">
        <div className="tool-title">{tool.title}</div>
        <div className="muted small">{tool.category_name} · {tool.city}</div>
        <div className="price">{formatPrice(tool.price_per_day)} <span className="muted small">/ доба</span></div>
      </div>
    </Link>
  )
}

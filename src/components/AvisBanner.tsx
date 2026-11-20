import { Bell, X } from 'lucide-react'
import { Link } from 'react-router'

import { useAvisos } from '../hooks/useAvisos'
import { formatAgo } from '../lib/trajectes'

/** Bloc 2 · L'últim avís abans de sortir (RF-07), a dalt de l'Inici i de la Cartera. */
export function AvisBanner() {
  const { latest, dismiss } = useAvisos()
  if (!latest) return null
  return (
    <section className={`avis-banner avis-banner--${latest.tone}`} role="status" aria-live="polite">
      <Bell size={18} aria-hidden="true" className="avis-banner__icon" />
      <Link to={`/tren/${encodeURIComponent(latest.trip_id)}`} className="avis-banner__text">
        <strong>{latest.title}</strong>
        <span>{latest.body}</span>
        <span className="avis-banner__ago">{formatAgo(latest.created_at)}</span>
      </Link>
      <button type="button" className="icon-button avis-banner__close" aria-label="Amagar l'avís" onClick={() => dismiss(latest)}>
        <X size={16} aria-hidden="true" />
      </button>
    </section>
  )
}

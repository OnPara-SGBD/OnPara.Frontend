import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import type { Ticket } from '../api/trajectes'
import { delayMinutes, formatMinutes } from '../lib/trajectes'

/** El senyal curt d'un tren de després: "+5", "Cancel·lat" o res si va bé. */
function signal(ticket: Ticket): { text: string; tone: 'late' | 'alert' } | null {
  if (ticket.live?.status === 'cancellat') return { text: 'Cancel·lat', tone: 'alert' }
  const minutes = delayMinutes(ticket.live)
  if (minutes !== null && minutes > 0) return { text: formatMinutes(minutes), tone: 'late' }
  if (ticket.reports > 0) return { text: '!', tone: 'alert' }
  return null
}

/**
 * Bloc 2 · A l'Inici, sota el tren d'ara: la resta de trens d'avui de la cartera ("Propers d'avui:
 * 14:30 · 19:16"). Cada hora obre el seu tren i, si en algun hi ha retard o està cancel·lat, es veu aquí.
 */
export function LaterToday({ tickets }: { tickets: Ticket[] }) {
  if (tickets.length === 0) return null
  return (
    <nav className="later-today" aria-label="Els teus altres trens d'avui">
      <span className="later-today__label">Propers d’avui:</span>
      <ul className="later-today__list">
        {tickets.map((ticket) => {
          const s = signal(ticket)
          return (
            <li key={ticket.id}>
              <Link
                to={`/tren/${encodeURIComponent(ticket.trip_id)}`}
                className="later-today__train"
                aria-label={`El de les ${ticket.departure}, ${ticket.origin.name} → ${ticket.destination.name}${s ? `, ${s.text === '!' ? 'amb avisos' : s.text}` : ''}`}
              >
                <span className="mono">{ticket.departure}</span>
                {s && <span className={`badge badge--${s.tone}`}>{s.text}</span>}
              </Link>
            </li>
          )
        })}
      </ul>
      <Link to="/cartera?vista=avui" className="later-today__all" aria-label="Veure'ls a Els meus viatges">
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
    </nav>
  )
}

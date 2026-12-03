import { AlertTriangle, Ban, Clock, Repeat, Trash2 } from 'lucide-react'
import { Link } from 'react-router'

import type { Ticket } from '../api/trajectes'
import { dayLabel, delayMinutes, formatMinutes, shiftTime } from '../lib/trajectes'
import { TripLine } from './TripLine'

type Badge = { text: string; tone: 'late' | 'ok' | 'alert' | 'muted'; icon?: 'clock' | 'alert' | 'ban' | 'repeat' }

/** Els senyals que es veuen d'un cop d'ull: retard, cancel·lació i avisos dels viatgers. */
function badges(ticket: Ticket): Badge[] {
  if (ticket.when === 'anterior') {
    if (ticket.final_delay_s === null || ticket.final_delay_s === undefined) {
      return [{ text: 'Retard final desconegut', tone: 'muted' }]
    }
    const minutes = Math.round(ticket.final_delay_s / 60)
    return [
      minutes > 0
        ? { text: `Va arribar amb ${formatMinutes(minutes)} min`, tone: 'late', icon: 'clock' }
        : { text: 'Va arribar puntual', tone: 'ok' },
    ]
  }
  const list: Badge[] = []
  if (ticket.habitual) list.push({ text: 'Habitual', tone: 'muted', icon: 'repeat' })
  const minutes = delayMinutes(ticket.live)
  if (ticket.live?.status === 'cancellat') list.push({ text: 'Cancel·lat', tone: 'alert', icon: 'ban' })
  else if (minutes !== null && minutes > 0) list.push({ text: `${formatMinutes(minutes)} min`, tone: 'late', icon: 'clock' })
  else if (minutes !== null) list.push({ text: 'Puntual', tone: 'ok' })
  if (ticket.reports > 0) {
    // "reports", no "avisos": els avisos són els de "el teu tren surt d'aquí 15 min"
    list.push({ text: `${ticket.reports} ${ticket.reports === 1 ? 'report' : 'reports'} de viatgers`, tone: 'alert', icon: 'alert' })
  }
  return list
}

const ICONS = { clock: Clock, alert: AlertTriangle, ban: Ban, repeat: Repeat }

function durationMin(ticket: Ticket): number | null {
  if (!ticket.departure_at || !ticket.arrival_at) return null
  return Math.round((Date.parse(ticket.arrival_at) - Date.parse(ticket.departure_at)) / 60_000)
}

/**
 * Bloc 2 · Un trajecte de la cartera. Tota la targeta obre el tren; la paperera, a sobre, demana treure'l
 * (la confirmació la fa la Cartera amb una finestra pròpia, ConfirmDialog).
 */
export function TicketCard({
  ticket,
  onDelete,
  showDay = true,
  highlight = false,
}: {
  ticket: Ticket
  onDelete: () => void
  /** El que s'acaba de guardar: es destaca i la pàgina hi baixa */
  highlight?: boolean
  /** A l'apartat "Avui" no cal repetir el dia a cada targeta */
  showDay?: boolean
}) {
  const past = ticket.when === 'anterior'
  const arrivalLate = past ? null : shiftTime(ticket.arrival_at, ticket.live?.delay_s)

  return (
    <li
      className={`ticket ${past ? 'ticket--past' : ''} ${highlight ? 'ticket--new' : ''}`}
      ref={highlight ? (el) => el?.scrollIntoView({ behavior: 'smooth', block: 'center' }) : undefined}
    >
      <div className="ticket__head">
        {showDay && <span className="ticket__day">{dayLabel(ticket.service_date)}</span>}
        <span className="ticket__badges">
          {badges(ticket).map((badge) => {
            const Icon = badge.icon ? ICONS[badge.icon] : null
            return (
              <span key={badge.text} className={`badge badge--${badge.tone}`}>
                {Icon && <Icon size={13} aria-hidden="true" />}
                {badge.text}
              </span>
            )
          })}
        </span>
        <button
          type="button"
          className="icon-button ticket__delete"
          aria-label={`Treure ${ticket.origin.name} → ${ticket.destination.name} dels teus viatges`}
          onClick={onDelete}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      {/* L'enllaç s'estira per sobre de tota la targeta (CSS .ticket__link::after) */}
      <Link
        to={`/tren/${encodeURIComponent(ticket.trip_id)}`}
        className="ticket__body ticket__link"
        aria-label={`Veure el tren ${ticket.route ?? ''} de ${ticket.departure ?? ''}, ${ticket.origin.name} → ${ticket.destination.name}`}
      >
        <TicketLine ticket={ticket} arrivalLate={arrivalLate} />
      </Link>
    </li>
  )
}

/** El dibuix del trajecte d'un bitllet de la cartera (també surt a la finestra de confirmació). */
export function TicketLine({ ticket, arrivalLate }: { ticket: Ticket; arrivalLate?: string | null }) {
  return (
    <TripLine
      departure={ticket.departure}
      arrival={ticket.arrival}
      arrivalLate={arrivalLate}
      origin={ticket.origin.name}
      destination={ticket.destination.name}
      route={ticket.route}
      routeColor={ticket.route_color}
      durationMin={durationMin(ticket)}
    />
  )
}

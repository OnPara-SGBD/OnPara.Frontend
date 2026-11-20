import { Bell, BellOff, Repeat, Trash2 } from 'lucide-react'

import type { Habitual } from '../api/trajectes'
import { WEEKDAYS, weekdaysText } from '../lib/trajectes'

/** Bloc 2 · Un trajecte habitual a la Cartera (RF-07): quins dies, quin tren i l'avís. */
export function HabitualCard({ habitual, onDelete }: { habitual: Habitual; onDelete: () => void }) {
  return (
    <li className="ticket habitual-card">
      <div className="ticket__head">
        <Repeat size={14} aria-hidden="true" />
        <span className="ticket__day">{weekdaysText(habitual.weekdays)}</span>
        <span className="ticket__badges">
          <span className={`badge ${habitual.remind_min > 0 ? 'badge--muted' : 'badge--muted'}`}>
            {habitual.remind_min > 0 ? <Bell size={13} aria-hidden="true" /> : <BellOff size={13} aria-hidden="true" />}
            {habitual.remind_min > 0 ? `Avís ${habitual.remind_min} min abans` : 'Sense avís'}
          </span>
        </span>
        <button
          type="button"
          className="icon-button ticket__delete"
          aria-label={`Deixar de fer habitual el de les ${habitual.departure}`}
          onClick={onDelete}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="ticket__body habitual-card__body">
        <span className="trip-line__time mono">{habitual.departure}</span>
        <span>
          {habitual.origin.name} → {habitual.destination.name}
        </span>
        <span className="weekday-chips weekday-chips--small" aria-hidden="true">
          {WEEKDAYS.map((label, day) => (
            <span key={label} className={`weekday-chip ${habitual.weekdays.includes(day) ? 'weekday-chip--on' : ''}`}>
              {label}
            </span>
          ))}
        </span>
      </div>
    </li>
  )
}

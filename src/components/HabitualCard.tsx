import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell, BellOff, Pencil, Repeat, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { ApiError } from '../api/client'
import { updateHabitual, type Habitual } from '../api/trajectes'
import { askNotificationPermission } from '../hooks/useAvisos'
import { WEEKDAYS, weekdaysText } from '../lib/trajectes'
import { RemindSelect, WeekdayPicker } from './HabitualFields'

/**
 * Bloc 2 · Un trajecte habitual a la Cartera (RF-07): quins dies, quin tren i l'avís.
 * "Editar" deixa canviar els dies i l'avís (PATCH /habituals/{id}). Per canviar de tren, se'n fa un de nou.
 */
export function HabitualCard({ habitual, onDelete }: { habitual: Habitual; onDelete: () => void }) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [days, setDays] = useState(habitual.weekdays)
  const [remind, setRemind] = useState(habitual.remind_min)

  const save = useMutation({
    mutationFn: () => updateHabitual(habitual.id, { weekdays: days, remind_min: remind }),
    onSuccess: () => {
      setEditing(false)
      void queryClient.invalidateQueries({ queryKey: ['habituals'] })
      void queryClient.invalidateQueries({ queryKey: ['tickets'] })
    },
  })
  const error =
    save.error instanceof ApiError && save.error.status === 422
      ? save.error.message
      : save.error
        ? 'No s’ha pogut guardar. Torna-ho a provar.'
        : null

  const startEditing = () => {
    setDays(habitual.weekdays)
    setRemind(habitual.remind_min)
    save.reset()
    setEditing(true)
  }

  return (
    <li className="ticket habitual-card">
      <div className="ticket__head">
        <span className="ticket__badges">
          <span className="badge badge--muted">
            <Repeat size={13} aria-hidden="true" />
            {weekdaysText(habitual.weekdays)}
          </span>
          <span className="badge badge--muted">
            {habitual.remind_min > 0 ? <Bell size={13} aria-hidden="true" /> : <BellOff size={13} aria-hidden="true" />}
            {habitual.remind_min > 0 ? `Avís ${habitual.remind_min} min abans` : 'Sense avís'}
          </span>
        </span>
        {!editing && (
          <button
            type="button"
            className="icon-button ticket__delete"
            aria-label={`Editar l'habitual de les ${habitual.departure}`}
            onClick={startEditing}
          >
            <Pencil size={16} aria-hidden="true" />
          </button>
        )}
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
        {!editing && (
          <span className="weekday-chips weekday-chips--small" aria-hidden="true">
            {WEEKDAYS.map((label, day) => (
              <span key={label} className={`weekday-chip ${habitual.weekdays.includes(day) ? 'weekday-chip--on' : ''}`}>
                {label}
              </span>
            ))}
          </span>
        )}
      </div>
      {editing && (
        <div className="habitual-card__edit">
          <WeekdayPicker value={days} onChange={setDays} />
          <RemindSelect value={remind} onChange={setRemind} />
          {error && <p className="form-error">{error}</p>}
          <div className="habitual-form__actions">
            <button type="button" className="button" onClick={() => setEditing(false)}>
              Cancel·lar
            </button>
            <button
              type="button"
              className="button button-primary"
              disabled={days.length === 0 || save.isPending}
              onClick={() => {
                if (remind > 0) askNotificationPermission()
                save.mutate()
              }}
            >
              {save.isPending ? 'Guardant…' : 'Guardar'}
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

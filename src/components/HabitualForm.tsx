import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Repeat } from 'lucide-react'
import { useState } from 'react'

import { ApiError } from '../api/client'
import { addHabitual, type StationRef, type TripOption } from '../api/trajectes'
import { askNotificationPermission } from '../hooks/useAvisos'
import { weekdayOf } from '../lib/trajectes'
import { RemindSelect, WeekdayPicker } from './HabitualFields'

/**
 * Bloc 2 · "Repetir-lo cada setmana" (RF-07): els dies que triïs, el tren d'aquesta hora
 * es posa sol a la cartera i t'avisem uns minuts abans que surti.
 */
export function HabitualForm({
  trip,
  origin,
  destination,
  onSaved,
}: {
  trip: TripOption
  origin: StationRef
  destination: StationRef
  onSaved: () => void
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  // Per defecte, de dilluns a divendres si el tren és entre setmana; si no, el dia del tren
  const [days, setDays] = useState<number[]>(() => {
    const day = weekdayOf(trip.service_date)
    return day < 5 ? [0, 1, 2, 3, 4] : [day]
  })
  const [remind, setRemind] = useState(15)

  const save = useMutation({
    mutationFn: () =>
      addHabitual({
        origin_stop_id: origin.stop_id,
        destination_stop_id: destination.stop_id,
        departure: trip.departure,
        weekdays: days,
        remind_min: remind,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['habituals'] })
      void queryClient.invalidateQueries({ queryKey: ['tickets'] })
      onSaved()
    },
  })
  const error =
    save.error instanceof ApiError && [409, 422].includes(save.error.status)
      ? save.error.message
      : save.error
        ? 'No s’ha pogut guardar. Torna-ho a provar.'
        : null

  if (!open) {
    return (
      <button type="button" className="button" onClick={() => setOpen(true)}>
        <Repeat size={18} aria-hidden="true" /> Repetir-lo cada setmana
      </button>
    )
  }

  return (
    <section className="card habitual-form" aria-label="Fer-lo habitual">
      <p className="habitual-form__title">
        <Repeat size={16} aria-hidden="true" /> El de les <span className="mono">{trip.departure}</span>, cada…
      </p>
      <WeekdayPicker value={days} onChange={setDays} />
      <RemindSelect value={remind} onChange={setRemind} />
      <p className="subtitle habitual-form__hint">
        Cada dia triat, el tren de les {trip.departure} s’afegirà sol als teus viatges.
      </p>
      {error && <p className="form-error">{error}</p>}
      <div className="habitual-form__actions">
        <button type="button" className="button" onClick={() => setOpen(false)}>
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
    </section>
  )
}

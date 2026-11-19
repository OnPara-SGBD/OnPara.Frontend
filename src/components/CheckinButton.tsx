import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, TrainFront } from 'lucide-react'

import { checkinTrip } from '../api/reports'

type Props = {
  tripId: string
  checkedIn?: boolean
  className?: string
}

/**
 * Botó "He pujat" (RF-16). Pensat per a la pantalla 3 (Tren) i reutilitzable
 * a la pantalla 1 (Inici, bloc 2) sense conflictes de fitxers.
 */
export function CheckinButton({ tripId, checkedIn = false, className = '' }: Props) {
  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationFn: () => checkinTrip(tripId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['train-stops', tripId] })
    },
  })

  const done = checkedIn || mutation.isSuccess

  return (
    <button
      type="button"
      className={`button checkin-btn ${done ? 'checkin-btn--done' : ''} ${className}`.trim()}
      onClick={() => mutation.mutate()}
      disabled={mutation.isPending || done}
    >
      {done ? <Check size={18} aria-hidden="true" /> : <TrainFront size={18} aria-hidden="true" />}
      {mutation.isPending ? 'Guardant…' : done ? 'Ja ets a bord' : 'He pujat'}
    </button>
  )
}

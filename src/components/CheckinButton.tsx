import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, MapPin, TrainFront } from 'lucide-react'

import { checkinTrip, getTrainStops } from '../api/reports'

type Props = {
  tripId: string
  checkedIn?: boolean
  gpsVerified?: boolean
  className?: string
}

export function CheckinButton({
  tripId,
  checkedIn,
  gpsVerified,
  className = '',
}: Props) {
  const queryClient = useQueryClient()

  // Si la pantalla (p. ex. Inici) no passa l'estat, el llegim de la cache/API del tren
  const stopsQuery = useQuery({
    queryKey: ['train-stops', tripId],
    queryFn: () => getTrainStops(tripId),
    enabled: Boolean(tripId) && checkedIn === undefined,
    retry: false,
  })

  const mutation = useMutation({
    mutationFn: () => checkinTrip(tripId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['train-stops', tripId] })
    },
  })

  const verified = Boolean(
    gpsVerified ?? stopsQuery.data?.gps_verified ?? mutation.data?.gps_verified,
  )
  const done = Boolean(checkedIn ?? stopsQuery.data?.checked_in) || mutation.isSuccess

  return (
    <button
      type="button"
      className={`button checkin-btn ${done ? 'checkin-btn--done' : ''} ${className}`.trim()}
      onClick={() => mutation.mutate()}
      disabled={mutation.isPending || done}
    >
      {verified ? (
        <MapPin size={18} aria-hidden="true" />
      ) : done ? (
        <Check size={18} aria-hidden="true" />
      ) : (
        <TrainFront size={18} aria-hidden="true" />
      )}
      {mutation.isPending
        ? 'Guardant...'
        : verified
          ? 'A bord · Verificat'
          : done
            ? 'Ja ets a bord'
            : 'He pujat'}
    </button>
  )
}

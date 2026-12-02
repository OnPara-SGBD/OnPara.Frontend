import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, MapPin, TrainFront } from 'lucide-react'

import { ApiError } from '../api/client'
import { checkinTrip, getTrainStops, type Boarding } from '../api/reports'

type Props = {
  tripId: string
  checkedIn?: boolean
  gpsVerified?: boolean
  /** Si ara es pot pujar a aquest tren. Si no es passa, es llegeix de GET /trains/{trip_id}/stops */
  boarding?: Boarding
  className?: string
}

export function CheckinButton({
  tripId,
  checkedIn,
  gpsVerified,
  boarding,
  className = '',
}: Props) {
  const queryClient = useQueryClient()

  // Si la pantalla (p. ex. Inici) no passa l'estat, el llegim de la cache/API del tren
  const stopsQuery = useQuery({
    queryKey: ['train-stops', tripId],
    queryFn: () => getTrainStops(tripId),
    enabled: Boolean(tripId) && (checkedIn === undefined || boarding === undefined),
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
  // Mentre no se sap, el botó espera; si el tren no circula, no es pot prémer (el backend també ho impedeix)
  const canBoard = (boarding ?? stopsQuery.data?.boarding)?.allowed
  const why = (boarding ?? stopsQuery.data?.boarding)?.reason ?? undefined
  const error = mutation.error instanceof ApiError ? mutation.error.message : mutation.error ? 'No s’ha pogut guardar.' : null

  return (
    <>
      <button
        type="button"
        className={`button checkin-btn ${done ? 'checkin-btn--done' : ''} ${className}`.trim()}
        onClick={() => mutation.mutate()}
        disabled={mutation.isPending || done || canBoard !== true}
        title={canBoard === false && !done ? why : undefined}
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
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

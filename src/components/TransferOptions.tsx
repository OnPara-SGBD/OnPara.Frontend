import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowRightLeft, Plus } from 'lucide-react'
import { useNavigate } from 'react-router'

import { walletAfterSave, type StationRef, type Transfer } from '../api/trajectes'
import { delayText } from '../lib/trajectes'
import { TripLine } from './TripLine'

/** El retard d'un dels dos trens, si en porta o està cancel·lat. */
function legStatus(leg: Transfer['legs'][number]) {
  const state = delayText(leg.live)
  return state.tone === 'late' || state.tone === 'cancelled' ? state : null
}

function TransferCard({
  option,
  origin,
  destination,
}: {
  option: Transfer
  origin: StationRef
  destination: StationRef
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [first, second] = option.legs

  // Els dos trens van a la cartera com dos bitllets: origen -> transbord i transbord -> destinació
  const save = useMutation({
    mutationFn: async () => {
      // Els dos trens; si ja en tenies algun, es destaca igual (walletAfterSave)
      const urls: string[] = []
      for (const [leg, from, to] of [
        [first, origin, option.transfer],
        [second, option.transfer, destination],
      ] as const) {
        urls.push(
          await walletAfterSave({
            trip_id: leg.trip_id,
            origin_stop_id: from.stop_id,
            destination_stop_id: to.stop_id,
            service_date: leg.service_date,
            source: 'manual',
          }),
        )
      }
      return urls[0] // la cartera s'obre amb el primer tren destacat
    },
    onSuccess: (url) => {
      void queryClient.invalidateQueries({ queryKey: ['tickets'] })
      navigate(url)
    },
  })

  return (
    <li className="card transfer">
      <div className="transfer__head">
        <span className="badge badge--muted">
          <ArrowRightLeft size={13} aria-hidden="true" /> Canvi a {option.transfer.name}
        </span>
        <span className="transfer__total">
          {option.departure} → {option.arrival} · {option.duration_min} min
        </span>
      </div>

      {[first, second].map((leg, i) => {
        const status = legStatus(leg)
        return (
          <div key={leg.trip_id} className="transfer__leg">
            <TripLine
              departure={leg.departure}
              arrival={leg.arrival}
              origin={i === 0 ? origin.name : option.transfer.name}
              destination={i === 0 ? option.transfer.name : destination.name}
              route={leg.route}
              routeColor={leg.route_color}
              durationMin={leg.duration_min}
            />
            {status && <span className={`trip-choice__status trip-choice__status--${status.tone}`}>{status.text}</span>}
            {i === 0 && (
              <p className="transfer__wait">
                Espera {option.wait_min} min a {option.transfer.name}
              </p>
            )}
          </div>
        )
      })}

      {option.at_risk && (
        <p className="transfer__risk">
          <AlertTriangle size={14} aria-hidden="true" /> Amb el retard d’ara potser no arribes a temps al segon tren.
        </p>
      )}
      {save.isError && <p className="form-error">No s’han pogut guardar. Torna-ho a provar.</p>}
      <button type="button" className="button" disabled={save.isPending} onClick={() => save.mutate()}>
        <Plus size={18} aria-hidden="true" /> {save.isPending ? 'Guardant…' : 'Guardar els dos trens'}
      </button>
    </li>
  )
}

/**
 * Bloc 2 · Trajectes amb un transbord (RF-05), quan entre les dues estacions no hi ha cap tren directe:
 * "Girona → Maçanet-Massanes amb la R11, espera 5 min, Maçanet → Arenys de Mar amb la R1".
 */
export function TransferOptions({
  options,
  origin,
  destination,
}: {
  options: Transfer[]
  origin: StationRef
  destination: StationRef
}) {
  return (
    <ul className="transfer-list">
      {options.map((option) => (
        <TransferCard
          key={`${option.legs[0].trip_id}-${option.legs[1].trip_id}`}
          option={option}
          origin={origin}
          destination={destination}
        />
      ))}
    </ul>
  )
}

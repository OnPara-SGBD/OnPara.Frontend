// Bloc 1 · Mapa: els propers trens que passaran per l'estació que s'ha tocat al mapa.
//
// GET /map/stations/{id}/arrivals: l'horari d'avui (PostgreSQL) amb el retard de cada tren
// (train:{trip_id} a Redis). Es torna a demanar cada 20 s perquè els minuts vagin baixant.
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, X } from 'lucide-react'

import { delayBadge, getStationArrivals, textOn, type Arrival } from '../api/directe'

function minutesLabel(arrival: Arrival): string {
  if (arrival.status === 'cancellat') return 'Cancel·lat'
  if (arrival.minutes <= 0) return 'Ara'
  if (arrival.minutes < 60) return `${arrival.minutes} min`
  return arrival.expected ?? arrival.scheduled
}

export function StationArrivals({
  stopId,
  selectedTrip,
  lineColor,
  onClose,
  onTrain,
}: {
  stopId: string
  lineColor: (route: string) => string
  selectedTrip: string | null
  onClose: () => void
  onTrain: (tripId: string) => void
}) {
  const query = useQuery({
    queryKey: ['station-arrivals', stopId],
    queryFn: () => getStationArrivals(stopId),
    refetchInterval: 20_000,
  })
  const station = query.data

  return (
    <section className="map-card" aria-label={station ? `Propers trens a ${station.name}` : 'Propers trens'}>
      <header className="map-card__head">
        <div>
          <p className="map-card__kicker">Estació</p>
          <h2 className="map-card__title">{station?.name ?? 'Carregant…'}</h2>
          {station && station.lines.length > 0 && (
            <p className="map-card__lines">
              {station.lines.map((line) => (
                <span
                  key={line}
                  className="line-chip line-chip--small"
                  style={{ background: lineColor(line), color: textOn(lineColor(line)) }}
                >
                  {line}
                </span>
              ))}
            </p>
          )}
        </div>
        <button type="button" className="icon-button" aria-label="Tancar l'estació" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      <p className="map-card__label">Propers trens · toca'n un per veure'n el trajecte</p>
      {query.isError && <p className="form-error">No s'han pogut carregar els trens d'aquesta estació.</p>}
      {station && station.arrivals.length === 0 && (
        <p className="subtitle">Cap tren les properes dues hores.</p>
      )}
      <ul className="arrivals">
        {station?.arrivals.map((arrival) => {
          const color = arrival.route_color ?? '#16181d'
          const badge = delayBadge(arrival.delay_s)
          const cancelled = arrival.status === 'cancellat'
          return (
            <li key={arrival.trip_id}>
              <button
                type="button"
                className={`arrival ${selectedTrip === arrival.trip_id ? 'arrival--active' : ''} ${cancelled ? 'arrival--cancelled' : ''}`}
                onClick={() => onTrain(arrival.trip_id)}
              >
                <span className="line-chip" style={{ background: color, color: textOn(color) }}>
                  {arrival.route}
                </span>
                <span className="arrival__text">
                  <span className="arrival__dest">
                    <ArrowRight size={13} aria-hidden="true" /> {arrival.ends_here ? 'Final de trajecte' : (arrival.headsign ?? '?')}
                  </span>
                  <span className="arrival__from">
                    <span className="arrival__times">
                      {arrival.expected && arrival.expected !== arrival.scheduled ? (
                        <>
                          <s>{arrival.scheduled}</s> {arrival.expected}
                          <i className={`delay-chip delay-chip--${badge.tone}`}>{badge.text}′</i>
                        </>
                      ) : (
                        arrival.scheduled
                      )}
                    </span>
                    {arrival.origin ? ` · des de ${arrival.origin}` : ''}
                    {arrival.status ? '' : ' · encara no ha sortit'}
                  </span>
                </span>
                <strong className={`arrival__when ${cancelled ? 'arrival__cancel' : ''}`}>{minutesLabel(arrival)}</strong>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

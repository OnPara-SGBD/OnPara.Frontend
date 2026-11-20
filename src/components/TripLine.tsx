import { lineColor } from '../lib/trajectes'

/** Durada curta, perquè hi càpiga al mòbil: "1 h 19", "45 min". */
const shortDuration = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`

type Props = {
  departure: string | null
  arrival: string | null
  /** Hora d'arribada amb el retard, si n'hi ha: es mostra en lloc de la programada, que queda ratllada */
  arrivalLate?: string | null
  origin?: string
  destination?: string
  route?: string | null
  routeColor?: string | null
  durationMin?: number | null
}

/**
 * Bloc 2 · Un trajecte dibuixat com un tros de línia de Rodalies:
 *
 *   08:05 ●━━━━━ R11 · 1 h 19 min ━━━━━● 09:24
 *   Girona                       Barcelona-Sants
 *
 * El color és el de la línia (el mateix del mapa i dels rètols de Renfe).
 */
export function TripLine({ departure, arrival, arrivalLate, origin, destination, route, routeColor, durationMin }: Props) {
  const color = lineColor(routeColor)
  const late = arrivalLate && arrivalLate !== arrival
  return (
    <div className="trip-line" style={{ ['--line' as string]: color }}>
      <div className="trip-line__end">
        <span className="trip-line__time mono">{departure ?? '—'}</span>
        {origin && <span className="trip-line__station">{origin}</span>}
      </div>
      {/* La línia amb el color i el nom; la durada, a sota (al mòbil no hi cap tot en una fila) */}
      <div className="trip-line__middle">
        <div className="trip-line__track">
          <span className="trip-line__dot" />
          <span className="trip-line__rail" />
          {route && (
            <span className="line-tag" style={{ background: color }}>
              {route}
            </span>
          )}
          <span className="trip-line__rail" />
          <span className="trip-line__dot" />
        </div>
        {durationMin ? <span className="trip-line__duration">{shortDuration(durationMin)}</span> : null}
      </div>
      <div className="trip-line__end trip-line__end--right">
        {/* Amb retard: l'hora nova a dalt i la programada, ratllada, a sota (al mòbil no hi caben de costat) */}
        <span className={`trip-line__time mono ${late ? 'trip-line__late' : ''}`}>{late ? arrivalLate : (arrival ?? '—')}</span>
        {late && (
          <s className="trip-line__old mono" aria-label={`programada a les ${arrival}`}>
            {arrival}
          </s>
        )}
        {destination && <span className="trip-line__station">{destination}</span>}
      </div>
    </div>
  )
}

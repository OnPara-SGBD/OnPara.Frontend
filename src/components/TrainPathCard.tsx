// Bloc 1 · Mapa: el trajecte del tren triat, parada per parada.
//
// Les dades (GET /map/trains/{id}/path) les demana la pantalla del mapa, que també en dibuixa
// el traçat; aquí només es llisten: les parades fetes en gris, la propera destacada.
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { Link } from 'react-router'

import { delayBadge, textOn, type TrainPath } from '../api/directe'

export function TrainPathCard({
  path,
  renfeDelay,
  waitingSince,
  backLabel,
  onBack,
  onClose,
}: {
  path: TrainPath
  /** El retard que diu Renfe ara mateix (el de path pot ser més gran: vegeu el backend) */
  renfeDelay: number | null | undefined
  /** "19:18" si el tren encara espera a l'origen */
  waitingSince: string | null
  backLabel: string | null
  onBack: () => void
  onClose: () => void
}) {
  const color = path.route_color ?? '#16181d'
  const badge = delayBadge(path.delay_s)
  const first = path.stops[0]
  const last = path.stops[path.stops.length - 1]
  const next = path.stops.find((s) => s.is_next)

  let state: string
  if (path.status === 'cancellat') state = 'Cancel·lat avui'
  else if (path.status === 'finalitzat') state = 'Ja ha acabat el trajecte'
  else if (waitingSince) state = `Encara no ha sortit · surt a les ${waitingSince}`
  else if (path.status === 'en_curs') state = next ? `En marxa · propera parada: ${next.name}` : 'En marxa'
  else state = 'Renfe encara no en dona dades: horari previst'

  return (
    <section className="map-card" aria-label={`Trajecte del tren ${path.route} cap a ${path.headsign ?? ''}`}>
      {backLabel && (
        <button type="button" className="map-card__back" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" /> {backLabel}
        </button>
      )}
      <header className="map-card__head">
        <div>
          <p className="map-card__kicker">Trajecte del tren</p>
          <h2 className="map-card__title">
            <span className="line-chip" style={{ background: color, color: textOn(color) }}>
              {path.route}
            </span>
            {first?.name} <ArrowRight size={16} aria-hidden="true" /> {last?.name}
          </h2>
          <p className="map-card__state">
            {state}
            {path.status === 'en_curs' && badge.minutes !== null && !waitingSince && (
              <i className={`delay-chip delay-chip--${badge.tone}`}>{badge.minutes === 0 ? 'puntual' : `${badge.text} min`}</i>
            )}
          </p>
        </div>
        <button type="button" className="icon-button" aria-label="Tancar el trajecte" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      {path.status === 'en_curs' && !waitingSince && renfeDelay != null && (path.delay_s ?? 0) - renfeDelay >= 180 && (
        <p className="map-card__note">
          {`Renfe diu ${delayBadge(renfeDelay).text} min, però el tren encara no ha arribat a ` +
            `${next?.name ?? 'la propera parada'}, on havia de ser a les ${next?.scheduled}: ` +
            "les hores d'aquí sota compten el retard real."}
        </p>
      )}

      <ol className="path-stops" style={{ ['--line' as string]: color }}>
        {path.stops.map((stop) => (
          <li
            key={`${stop.stop_id}-${stop.scheduled}`}
            className={`path-stop ${stop.passed ? 'path-stop--passed' : ''} ${stop.is_next ? 'path-stop--next' : ''}`}
          >
            <span className="path-stop__dot" aria-hidden="true" />
            <span className="path-stop__name">
              {stop.name}
              {stop.is_next && <span className="path-stop__tag">{waitingSince ? 'surt d\'aquí' : 'propera'}</span>}
            </span>
            <span className="path-stop__time">
              {stop.expected && stop.expected !== stop.scheduled && !stop.passed ? (
                <>
                  <s>{stop.scheduled}</s> {stop.expected}
                </>
              ) : (
                stop.scheduled
              )}
            </span>
          </li>
        ))}
      </ol>

      <Link to={`/tren/${encodeURIComponent(path.trip_id)}`} className="train-popup__link">
        Parades i reports del tren <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </section>
  )
}

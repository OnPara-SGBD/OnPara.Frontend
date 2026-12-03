import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Radio } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import { delayBadge, isWaiting, lineSummaries, punctualityTone, textOn } from '../api/directe'
import { mapTrainsQuery } from '../hooks/useMapLive'

/**
 * Bloc 1 · "Ara a Rodalies": l'estat de tota la xarxa en directe, a l'Inici.
 *
 * Fa que l'Inici sempre digui alguna cosa útil, encara que l'usuari no tingui cap tren avui:
 * quants trens circulen, quants van puntuals i quines línies van pitjor. Llegeix el mateix
 * que el mapa (GET /map/trains: trains:geo i train:{trip_id} de Redis) amb la mateixa consulta
 * (mapTrainsQuery), així no es demana dues vegades i els números quadren amb els del mapa.
 */
export function NetworkStatus() {
  const { data, isPending, isError } = useQuery(mapTrainsQuery)
  // L'hora d'ara, cada 30 s: per saber quins trens ja han sortit de l'origen
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  if (isPending) return <div className="skeleton" style={{ height: 260 }} aria-label="Carregant l'estat de Rodalies" />
  if (isError) return null

  // Com al mapa: Renfe ja posa al feed els trens que surten d'aquí a una hora, aturats a l'origen.
  // No circulen encara: no es compten (i, amb 0 min de retard, inflarien el % de puntuals).
  const trains = (data ?? []).filter((t) => !isWaiting(t, now))
  const minutes = trains.map((t) => delayBadge(t.delay_s).minutes ?? 0)
  const onTime = minutes.filter((m) => m < 3).length
  const veryLate = minutes.filter((m) => m >= 10).length
  const percent = trains.length ? Math.round((onTime / trains.length) * 100) : 0
  const lines = lineSummaries(trains).filter((l) => l.late > 0).slice(0, 4)

  return (
    <section className="card network" aria-labelledby="network-title">
      <div className="network__head">
        <h2 id="network-title" className="network__title">
          Ara a Rodalies
        </h2>
        <span className="network__live">
          <Radio size={14} aria-hidden="true" /> En directe
        </span>
      </div>

      {trains.length === 0 ? (
        <p className="subtitle">Ara mateix no circula cap tren de Rodalies (o Renfe no n'envia dades).</p>
      ) : (
        <>
          <dl className="network__stats">
            <div>
              <dt>Circulant</dt>
              <dd className="mono">{trains.length}</dd>
            </div>
            <div>
              <dt>Puntuals</dt>
              <dd className={`mono network__tone--${punctualityTone(percent)}`}>{percent}%</dd>
            </div>
            <div>
              <dt>+10 min</dt>
              <dd className={`mono ${veryLate ? 'network__tone--high' : ''}`}>{veryLate}</dd>
            </div>
          </dl>
          {/* Barra de proporció: el número ja és a dalt, el color només ho reforça */}
          <div className="network__bar" aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </div>

          {lines.length > 0 && (
            <div className="network__lines">
              <p className="network__label">Línies amb més retard</p>
              <ul>
                {lines.map((line) => (
                  <li key={line.route}>
                    <Link to={`/mapa?linia=${encodeURIComponent(line.route)}`} className="network__line">
                      <span className="line-chip" style={{ background: line.color, color: textOn(line.color) }}>
                        {line.route}
                      </span>
                      <span className="network__line-text">
                        {line.late} de {line.trains} {line.trains === 1 ? 'tren' : 'trens'} amb retard
                      </span>
                      <span className={`delay-chip delay-chip--${delayBadge(line.worst * 60).tone}`}>fins a +{line.worst}</span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <Link to="/mapa" className="network__more">
        Obrir el mapa en directe <ChevronRight size={16} aria-hidden="true" />
      </Link>
    </section>
  )
}

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { getTrainStats } from '../api/usuaris'
import '../styles/usuaris.css'

const WEEKDAYS = [
  { short: 'Dl', plural: 'dilluns' },
  { short: 'Dt', plural: 'dimarts' },
  { short: 'Dc', plural: 'dimecres' },
  { short: 'Dj', plural: 'dijous' },
  { short: 'Dv', plural: 'divendres' },
  { short: 'Ds', plural: 'dissabtes' },
  { short: 'Dg', plural: 'diumenges' },
]

const todayWeekday = (new Date().getDay() + 6) % 7 // 0 = dilluns

/**
 * Bloc 4 · "Aquest tren, els últims dijous" (RF-38).
 * Retard màxim de cada dia, de les Time Series de Redis (ts:delay:{trip_id}).
 */
export function PunctualityChart({ tripId }: { tripId: string }) {
  const [weekday, setWeekday] = useState(todayWeekday)
  const { data, isPending, isError } = useQuery({
    queryKey: ['train-stats', tripId, weekday],
    queryFn: () => getTrainStats(tripId, weekday),
    placeholderData: keepPreviousData,
  })

  const plural = WEEKDAYS[weekday].plural
  const threshold = data?.late_threshold_min ?? 5
  const values = data?.days.map((d) => d.max_delay_min ?? 0) ?? []
  const scale = Math.max(15, ...values) // com a mínim 15 min d'alçada, perquè 2 min no semblin molt
  const ratio = data?.summary.late_ratio

  let summary = 'Carregant l’històric…'
  if (isError) summary = 'No s’ha pogut carregar l’històric d’aquest tren.'
  else if (data && (ratio === null || ratio === undefined)) summary = `Encara no hi ha dades d’aquest tren els ${plural}.`
  else if (data && ratio !== null && ratio !== undefined)
    summary = `Arriba tard el ${Math.round(ratio * 100)}% dels ${plural}`

  return (
    <section className="card punctuality" aria-labelledby="punctuality-title">
      <h2 id="punctuality-title" className="punctuality__title">
        Aquest tren, els últims {plural}
      </h2>
      <p className="punctuality__summary">
        {summary}
        {data?.summary.avg_delay_min != null && (
          <span className="punctuality__avg"> · retard mitjà +{Math.round(data.summary.avg_delay_min)} min</span>
        )}
      </p>

      <div className="weekday-picker" role="group" aria-label="Dia de la setmana">
        {WEEKDAYS.map((w, i) => (
          <button
            key={w.short}
            type="button"
            aria-pressed={i === weekday}
            aria-label={w.plural}
            onClick={() => setWeekday(i)}
          >
            {w.short}
          </button>
        ))}
      </div>

      {!isPending && data && (
        <div
          className="bars"
          role="img"
          aria-label={`${summary}. ${data.days
            .map((d) => `${formatShortDate(d.day)}: ${d.max_delay_min == null ? 'sense dades' : `+${d.max_delay_min} min`}`)
            .join(', ')}`}
        >
          {/* La zona de les barres (sense la fila dels valors ni la de les dates), per situar-hi la línia */}
          <div className="bars__plot" aria-hidden="true">
            <span className="bars__threshold" style={{ bottom: `${(threshold / scale) * 100}%` }} />
          </div>
          {data.days.map((d) => {
            const missing = d.max_delay_min == null
            const late = !missing && (d.max_delay_min as number) >= threshold
            return (
              <div key={d.day} className="bars__col" aria-hidden="true">
                <span className={`bars__value mono ${late ? 'bars__value--late' : ''}`}>
                  {missing ? '–' : d.max_delay_min ? `+${d.max_delay_min}` : '0'}
                </span>
                <div className="bars__track">
                  <div
                    className={`bars__bar ${late ? 'bars__bar--late' : ''} ${missing ? 'bars__bar--missing' : ''}`}
                    style={{ height: missing ? '100%' : `${Math.max(3, ((d.max_delay_min as number) / scale) * 100)}%` }}
                  />
                </div>
                <span className="bars__label">{formatShortDate(d.day)}</span>
              </div>
            )
          })}
        </div>
      )}

      <p className="punctuality__legend">
        <span className="swatch swatch--late" aria-hidden="true" /> Tard ({threshold} min o més)
        <span className="swatch" aria-hidden="true" /> A l’hora
        <span className="swatch swatch--line" aria-hidden="true" /> {threshold} min
      </p>
    </section>
  )
}

/** "2026-11-12" -> "12/11" */
function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${Number(d)}/${Number(m)}`
}

import { useQuery } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'

import { getForecast, type Forecast } from '../api/usuaris'
import '../styles/usuaris.css'

const WEEKDAY_PLURAL = ['dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabtes', 'diumenges']
const todayWeekday = (new Date().getDay() + 6) % 7 // 0 = dilluns, com a l'API
const CONFIDENCE_LABEL = { alta: 'Confiança alta', mitjana: 'Confiança mitjana', baixa: 'Confiança baixa' }

const decimal1 = new Intl.NumberFormat('ca', { maximumFractionDigits: 1 })
const percent = (ratio: number) => `${Math.round(ratio * 100)}%`
const minutes = (value: number) => `+${decimal1.format(Math.max(value, 0))} min`

/**
 * Bloc 4 · Previsió del retard d'avui (RF-39).
 * Combina el que diu Renfe ara, els reports dels últims 30 minuts i l'històric dels mateixos dies.
 */
export function DelayForecast({ tripId }: { tripId: string }) {
  const { data } = useQuery({
    queryKey: ['train-forecast', tripId],
    queryFn: () => getForecast(tripId),
    refetchInterval: 60_000,
  })

  if (!data || data.cancelled) return null // si està cancel·lat, ja ho diu la capçalera del tren

  return (
    <section className="card forecast" aria-label="Previsió de retard">
      <div className="forecast__top">
        <h2 className="forecast__title">
          <Sparkles size={16} aria-hidden="true" /> Previsió per avui
        </h2>
        {data.confidence && <span className="forecast__confidence">{CONFIDENCE_LABEL[data.confidence]}</span>}
      </div>

      {data.expected_delay_min === null ? (
        <p className="subtitle">Encara no hi ha prou dades d’aquest tren per fer una previsió.</p>
      ) : (
        <>
          <div className="forecast__main">
            <p className={`forecast__value mono ${isLate(data) ? 'forecast__value--late' : ''}`}>
              {data.expected_delay_min <= 0 ? 'A l’hora' : `+${data.expected_delay_min} min`}
            </p>
            {data.late_probability !== null && (
              <p className="forecast__probability">
                <b>{percent(data.late_probability)}</b> de probabilitat d’arribar tard
              </p>
            )}
          </div>
          <ul className="forecast__sources">
            {data.official_min !== null && (
              <li>
                <span>Renfe ara</span>
                <b className="mono">{minutes(data.official_min)}</b>
              </li>
            )}
            {data.reports_count > 0 && data.reports_min !== null && (
              <li>
                <span>
                  {data.reports_count === 1 ? '1 report de viatgers' : `${data.reports_count} reports de viatgers`}
                </span>
                <b className="mono">{minutes(data.reports_min)}</b>
              </li>
            )}
            {data.history_days > 0 && data.history_avg_min !== null && (
              <li>
                <span>
                  Els {WEEKDAY_PLURAL[todayWeekday]}
                  {data.history_late_ratio !== null && ` (tard el ${percent(data.history_late_ratio)})`}
                </span>
                <b className="mono">{minutes(data.history_avg_min)}</b>
              </li>
            )}
          </ul>
        </>
      )}
    </section>
  )
}

const isLate = (f: Forecast) => f.expected_delay_min !== null && f.expected_delay_min >= f.late_threshold_min

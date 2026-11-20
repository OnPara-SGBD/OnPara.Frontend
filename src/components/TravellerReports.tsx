import { useQuery } from '@tanstack/react-query'
import { ChevronRight, MapPin, MessageSquare, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'

import { CATEGORY_LABELS, getTripReports, type ReportOut } from '../api/reports'
import { formatAgo } from '../lib/trajectes'

const SHOWN = 3

/** Els que es mostren: els vius (no descartats ni eliminats), els fiables primer i després els més nous. */
function visible(reports: ReportOut[]): ReportOut[] {
  return reports
    .filter((r) => r.status === 'fiable' || r.status === 'per_confirmar')
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'fiable' ? -1 : 1
      return Date.parse(b.created_at) - Date.parse(a.created_at)
    })
}

/**
 * Bloc 2 · "Què diuen els viatgers" a l'Inici (RF-27): els avisos dels altres viatgers del teu tren,
 * cadascun amb "Fiable" o "Per confirmar". Les dades són del bloc 3 (GET /trips/{trip_id}/reports) i
 * l'estat el decideix el bloc 4 (reputació); aquí només es llegeixen. Per votar-los, la pantalla del tren.
 */
export function TravellerReports({ tripId }: { tripId: string }) {
  const { data = [], isPending, isError } = useQuery({
    // La mateixa clau que la pantalla del tren (bloc 3): comparteixen les dades
    queryKey: ['trip-reports', tripId],
    queryFn: () => getTripReports(tripId),
    refetchInterval: 30_000,
  })
  const reports = visible(data)
  const trainLink = `/tren/${encodeURIComponent(tripId)}`

  return (
    <section className="card traveller-reports" aria-label="Què diuen els viatgers">
      <div className="traveller-reports__head">
        <h2 className="section-label">
          Què diuen els viatgers{reports.length > 0 ? ` (${reports.length})` : ''}
        </h2>
        {reports.length > 0 && (
          <Link to={trainLink} className="traveller-reports__all">
            Veure’ls tots <ChevronRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>

      {isPending && <p className="subtitle">Carregant…</p>}
      {isError && <p className="subtitle">Ara no es poden llegir els avisos dels viatgers.</p>}
      {!isPending && !isError && reports.length === 0 && (
        <p className="subtitle traveller-reports__empty">
          <MessageSquare size={16} aria-hidden="true" /> Cap viatger n’ha dit res encara.{' '}
          <Link to={`${trainLink}/reportar`}>Explica com va</Link>
        </p>
      )}

      <ul className="traveller-reports__list">
        {reports.slice(0, SHOWN).map((report) => (
          <li key={report.report_id} className="traveller-report">
            <div className="traveller-report__tags">
              <span className="badge badge--muted">{CATEGORY_LABELS[report.category] ?? report.category}</span>
              {report.observed_delay_min !== null && report.observed_delay_min !== undefined && (
                <span className="badge badge--late mono">+{report.observed_delay_min} min</span>
              )}
              {report.status === 'fiable' ? (
                <span className="badge badge--trusted">
                  <ShieldCheck size={13} aria-hidden="true" /> Fiable
                </span>
              ) : (
                <span className="badge badge--pending">Per confirmar</span>
              )}
            </div>
            {report.comment && <p className="traveller-report__comment">{report.comment}</p>}
            <p className="traveller-report__meta">
              @{report.alias}
              {report.gps_verified && (
                <>
                  {' · '}
                  <MapPin size={12} aria-hidden="true" /> al tren
                </>
              )}
              {' · '}
              {formatAgo(report.created_at)}
              {report.confirmations > 0 && ` · ${report.confirmations} ho confirmen`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

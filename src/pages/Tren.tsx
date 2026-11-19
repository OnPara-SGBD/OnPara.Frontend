import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, Radio, ThumbsDown, ThumbsUp, TriangleAlert, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'

import { ApiError } from '../api/client'
import { CATEGORY_LABELS, getTrainStops, getTripReports, voteReport } from '../api/reports'
import { DelayForecast } from '../components/DelayForecast'
import { PunctualityChart } from '../components/PunctualityChart'
import { CheckinButton } from '../components/CheckinButton'
import { PageHeader } from '../components/PageHeader'
import { useTrainLive } from '../hooks/useTrainLive'
import '../styles/reports.css'

function formatAgo(iso?: string | null): string {
  if (!iso) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000))
  if (diffSec < 60) return `fa ${diffSec} s`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `fa ${diffMin} min`
  return `fa ${Math.floor(diffMin / 60)} h`
}

function formatDelayLabel(status?: string | null, delaySec?: number | null): { text: string; tone: 'delay' | 'ok' | 'cancelled' } {
  if (status === 'cancellat') return { text: 'TREN CANCEL·LAT', tone: 'cancelled' }
  if (delaySec === null || delaySec === undefined) return { text: 'Sense dada en directe', tone: 'ok' }
  const mins = Math.round(delaySec / 60)
  if (mins > 0) return { text: `+${mins} min de retard`, tone: 'delay' }
  if (mins < 0) return { text: `${mins} min (avançat)`, tone: 'ok' }
  return { text: 'Puntual (0 min)', tone: 'ok' }
}

// Pantalla 3 · Tren en directe (Bloc 3)
export function TrenPage() {
  const { tripId = '' } = useParams()
  const queryClient = useQueryClient()
  const liveConnected = useTrainLive(tripId)
  const [voteError, setVoteError] = useState<string | null>(null)

  const stopsQuery = useQuery({
    queryKey: ['train-stops', tripId],
    queryFn: () => getTrainStops(tripId),
    enabled: Boolean(tripId),
  })

  const reportsQuery = useQuery({
    queryKey: ['trip-reports', tripId],
    queryFn: () => getTripReports(tripId),
    enabled: Boolean(tripId),
  })

  const voteMutation = useMutation({
    mutationFn: ({ reportId, vote }: { reportId: number; vote: 1 | -1 }) => voteReport(reportId, vote),
    onMutate: () => setVoteError(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['trip-reports', tripId] })
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 400) {
        setVoteError('No pots confirmar ni desmentir el teu propi report.')
      } else {
        setVoteError('No s’ha pogut guardar el vot.')
      }
    },
  })

  const train = stopsQuery.data
  const reports = reportsQuery.data ?? []
  const delayInfo = formatDelayLabel(train?.live?.status, train?.live?.delay_s)
  const hasFullReport = reports.some((r) => r.category === 'ple')

  return (
    <main className="page">
      <PageHeader
        title={train ? `${train.route} · ${train.headsign ?? tripId}` : 'Tren en directe'}
        subtitle={`Tren ${tripId}`}
      />

      {stopsQuery.isLoading && <p className="subtitle">Carregant dades del tren…</p>}

      {stopsQuery.isError && (
        <p className="alert-error">
          No s’ha trobat el tren «{tripId}». Prova amb <code>demo-R11-0805</code> després d’executar el seed.
        </p>
      )}

      {train && (
        <>
          <section className="card-dark" aria-label="Estat en directe">
            <div className="live-hero__top">
              <span className="line-badge mono">{train.route}</span>
              <span className={`live-pill ${liveConnected ? '' : 'live-pill--off'}`}>
                <Radio size={14} aria-hidden="true" />
                {liveConnected ? 'En directe' : 'Reconnectant…'}
              </span>
            </div>

            <p
              className={`live-hero__delay mono ${
                delayInfo.tone === 'ok'
                  ? 'live-hero__delay--ok'
                  : delayInfo.tone === 'cancelled'
                    ? 'live-hero__delay--cancelled'
                    : ''
              }`}
            >
              {delayInfo.text}
            </p>

            <div className="live-hero__meta">
              {train.live?.next_stop_name && <span>Propera: {train.live.next_stop_name}</span>}
              <span>
                <Users size={14} aria-hidden="true" /> {train.riders} viatgers a bord
              </span>
              {hasFullReport && <span>Ocupació: Ple</span>}
              {train.live?.updated_at && (
                <span>
                  <Clock size={14} aria-hidden="true" /> Actualitzat {formatAgo(train.live.updated_at)}
                </span>
              )}
            </div>
          </section>

          <div className="live-actions">
            <CheckinButton tripId={tripId} checkedIn={train.checked_in} />
            <Link to="reportar" className="button button-primary">
              <TriangleAlert size={18} aria-hidden="true" /> Reportar
            </Link>
          </div>
        </>
      )}

      <section className="report-list" aria-label="Reports dels viatgers">
        <h2 className="section-heading">Què diuen els viatgers ({reports.length})</h2>
        {voteError && <p className="alert-error">{voteError}</p>}

        {reports.length === 0 ? (
          <div className="card">
            <p className="subtitle">Encara no hi ha reports recents en aquest tren.</p>
          </div>
        ) : (
          reports.map((report) => (
            <article key={report.report_id} className="card report-card">
              <div className="report-card__top">
                <div className="report-card__tags">
                  <span className="chip chip--category">{CATEGORY_LABELS[report.category]}</span>
                  {report.observed_delay_min !== null && report.observed_delay_min !== undefined && (
                    <span className="chip mono">+{report.observed_delay_min} min</span>
                  )}
                  <span className={`chip ${report.status === 'fiable' ? 'chip--trusted' : ''}`}>
                    {report.status === 'fiable' ? 'Fiable' : 'Per confirmar'}
                  </span>
                </div>
                <span className="subtitle">{formatAgo(report.created_at)}</span>
              </div>

              {report.comment && <p className="report-card__comment">{report.comment}</p>}

              <div className="report-card__footer">
                <span className="subtitle">@{report.alias}</span>
                <div className="vote-group">
                  <button
                    type="button"
                    className={`vote-btn ${report.my_vote === 1 ? 'vote-btn--active' : ''}`}
                    disabled={voteMutation.isPending}
                    onClick={() => voteMutation.mutate({ reportId: report.report_id, vote: 1 })}
                  >
                    <ThumbsUp size={14} aria-hidden="true" /> Confirmo ({report.confirmations})
                  </button>
                  <button
                    type="button"
                    className={`vote-btn ${report.my_vote === -1 ? 'vote-btn--active' : ''}`}
                    disabled={voteMutation.isPending}
                    onClick={() => voteMutation.mutate({ reportId: report.report_id, vote: -1 })}
                  >
                    <ThumbsDown size={14} aria-hidden="true" /> {report.denials}
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>

      {train && (
        <section className="card" aria-label="Parades del tren">
          <h2 className="section-heading" style={{ marginBottom: 12 }}>
            Parades
          </h2>
          <ol className="stop-list">
            {train.stops.map((stop) => {
              const hasDifferentExpected = Boolean(stop.expected && stop.expected !== stop.scheduled)
              return (
                <li key={stop.stop_sequence} className={`stop-row ${stop.passed ? 'stop-row--passed' : ''}`}>
                  <span className="stop-row__name">
                    <span
                      className={`stop-dot ${
                        stop.is_next ? 'stop-dot--next' : stop.passed ? 'stop-dot--passed' : ''
                      }`}
                    />
                    {stop.name}
                  </span>
                  <span className="stop-row__times mono">
                    <span className={hasDifferentExpected ? 'stop-time--old' : ''}>{stop.scheduled}</span>
                    {hasDifferentExpected && <span className="stop-time--expected">{stop.expected}</span>}
                  </span>
                </li>
              )
            })}
          </ol>
        </section>
      )}

      {tripId && <DelayForecast tripId={tripId} />}
      {tripId && <PunctualityChart tripId={tripId} />}
    </main>
  )
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock, MapPin, Radio, ThumbsDown, ThumbsUp, TriangleAlert, Users } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'

import { ApiError } from '../api/client'
import {
  CATEGORY_LABELS,
  checkinTrip,
  getTrainStops,
  getTripReports,
  voteReport,
} from '../api/reports'
import type { Category } from '../api/reports'
import { BoardingNotice } from '../components/BoardingNotice'
import { CheckinButton } from '../components/CheckinButton'
import { DelayForecast } from '../components/DelayForecast'
import { PageHeader } from '../components/PageHeader'
import { PunctualityChart } from '../components/PunctualityChart'
import { useExpiredSession } from '../hooks/useExpiredSession'
import { useGeolocation } from '../hooks/useGeolocation'
import { useSession } from '../hooks/useSession'
import { useTrainLive } from '../hooks/useTrainLive'
import type { LiveEvent } from '../hooks/useTrainLive'
import '../styles/reports.css'

function formatAgo(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return ''
  const diffSec = Math.max(0, Math.floor((nowMs - Date.parse(iso)) / 1000))
  if (diffSec < 60) return `fa ${diffSec} s`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `fa ${diffMin} min`
  return `fa ${Math.floor(diffMin / 60)} h`
}

function formatDelayLabel(
  status?: string | null,
  delaySec?: number | null,
): { text: string; tone: 'delay' | 'ok' | 'cancelled' } {
  if (status === 'cancellat') return { text: 'TREN CANCEL·LAT', tone: 'cancelled' }
  if (delaySec === null || delaySec === undefined) return { text: 'Sense dada en directe', tone: 'ok' }
  const mins = Math.round(delaySec / 60)
  if (mins > 0) return { text: `+${mins} min de retard`, tone: 'delay' }
  if (mins < 0) return { text: `${mins} min (avançat)`, tone: 'ok' }
  return { text: 'Puntual (0 min)', tone: 'ok' }
}

function describeLiveEvent(event: LiveEvent): string | null {
  if (event.type === 'report' && event.report?.category) {
    const cat = event.report.category as Category
    const label = CATEGORY_LABELS[cat] ?? event.report.category
    return `Nou report: ${label}`
  }
  if (event.type === 'estat' && event.train) {
    if (event.train.status === 'cancellat') return 'Avís: aquest tren ha estat cancel·lat'
    if (event.train.delay_s !== undefined) {
      const mins = Math.round(Number(event.train.delay_s) / 60)
      return mins > 0 ? `Retard actualitzat: +${mins} min` : 'Estat del tren actualitzat'
    }
  }
  if (event.type === 'vots' && event.status === 'fiable') {
    return 'Un report ha passat a Fiable'
  }
  if (event.type === 'alert' && event.text) {
    return `Avís: ${event.text}`
  }
  return null
}

// Pantalla 3 - Tren en directe
export function TrenPage() {
  const { tripId = '' } = useParams()
  const queryClient = useQueryClient()
  const { user } = useSession()
  const geo = useGeolocation()

  const [voteError, setVoteError] = useState<string | null>(null)
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null)
  const [liveNotice, setLiveNotice] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!liveNotice) return
    const timer = window.setTimeout(() => setLiveNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [liveNotice])

  const handleLiveEvent = useCallback((event: LiveEvent) => {
    const text = describeLiveEvent(event)
    if (text) setLiveNotice(text)
  }, [])

  const liveConnected = useTrainLive(tripId, handleLiveEvent)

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

  useExpiredSession(stopsQuery.error, reportsQuery.error)

  const voteMutation = useMutation({
    mutationFn: ({ reportId, vote }: { reportId: number; vote: 1 | -1 }) => voteReport(reportId, vote),
    onMutate: () => setVoteError(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['trip-reports', tripId] })
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 400) {
        setVoteError(err.message || 'No pots confirmar ni desmentir el teu propi report.')
      } else {
        setVoteError("No s'ha pogut guardar el vot.")
      }
    },
  })

  const gpsCheckinMutation = useMutation({
    mutationFn: (coords: { lat: number; lon: number }) => checkinTrip(tripId, coords),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['train-stops', tripId] })
      if (res.gps_verified) {
        setGpsFeedback(null)
      } else {
        setGpsFeedback('No sembles a menys de 200 m del tren. Pots continuar reportant igualment.')
      }
    },
    onError: (err) => {
      // 409: el tren ha deixat de circular mentre la pantalla era oberta
      setGpsFeedback(err instanceof ApiError && err.status === 409 ? err.message : "No s'ha pogut comprovar la ubicació.")
    },
  })

  async function handleVerifyGps() {
    setGpsFeedback(null)
    const coords = await geo.locate()
    if (!coords) return
    gpsCheckinMutation.mutate(coords)
  }

  const train = stopsQuery.data
  const reports = reportsQuery.data ?? []
  const delayInfo = formatDelayLabel(train?.live?.status, train?.live?.delay_s)
  const hasFullReport = reports.some((r) => r.category === 'ple')

  return (
    <main className="page page--wide">
      <PageHeader
        title={train ? `${train.route} · ${train.headsign ?? tripId}` : 'Tren en directe'}
        subtitle={`Tren ${tripId}`}
      />

      {liveNotice && (
        <p className="live-toast" role="status">
          <Radio size={14} aria-hidden="true" />
          {liveNotice}
        </p>
      )}

      {stopsQuery.isLoading && <p className="subtitle">Carregant dades del tren...</p>}

      {stopsQuery.isError && (
        <p className="alert-error">
          No s'ha trobat el tren "{tripId}". Prova amb <code>demo-R11-0805</code> després d'executar el seed.
        </p>
      )}

      {/* A l'ordinador: l'estat, les accions i els reports a l'esquerra; les parades i l'històric a la dreta */}
      <div className="two-cols">
      <div>
      {train && (
        <>
          <section className="card-dark" aria-label="Estat en directe">
            <div className="live-hero__top">
              <span className="line-badge mono">{train.route}</span>
              {/* "En directe" només si el tren circula: si no, semblaria que es mou quan ja ha arribat */}
              {train.boarding.allowed ? (
                <span className={`live-pill ${liveConnected ? '' : 'live-pill--off'}`}>
                  <Radio size={14} aria-hidden="true" />
                  {liveConnected ? 'En directe' : 'Reconnectant...'}
                </span>
              ) : (
                <span className="live-pill live-pill--off">No circula ara</span>
              )}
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
                  <Clock size={14} aria-hidden="true" /> Actualitzat {formatAgo(train.live.updated_at, nowMs)}
                </span>
              )}
            </div>
          </section>

          {/* Només mentre el tren circula: si no, s'explica per què (el backend també ho comprova) */}
          {!train.boarding.allowed ? (
            <BoardingNotice boarding={train.boarding} />
          ) : (
          <>
          <div className="live-actions">
            <CheckinButton
              tripId={tripId}
              checkedIn={train.checked_in}
              gpsVerified={train.gps_verified}
              boarding={train.boarding}
            />
            <Link to="reportar" className="button button-primary">
              <TriangleAlert size={18} aria-hidden="true" /> Reportar
            </Link>
          </div>

          {train.gps_verified ? (
            <div className="gps-banner gps-banner--verified">
              <span className="gps-banner__text">
                <MapPin size={16} aria-hidden="true" />
                <span>
                  <strong>Viatger verificat</strong> · els teus reports pesen el doble
                </span>
              </span>
            </div>
          ) : (
            <div className="gps-banner">
              <span className="gps-banner__text">
                <MapPin size={16} aria-hidden="true" />
                <span>Ets dins el tren? Verifica-ho amb el GPS (a menys de 200 m).</span>
              </span>
              <button
                type="button"
                className="gps-btn"
                disabled={geo.isLocating || gpsCheckinMutation.isPending}
                onClick={() => void handleVerifyGps()}
              >
                {geo.isLocating || gpsCheckinMutation.isPending ? 'Comprovant...' : 'Verificar GPS'}
              </button>
            </div>
          )}

          {(geo.error || gpsFeedback) && <p className="subtitle">{geo.error ?? gpsFeedback}</p>}
          </>
          )}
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
          reports.map((report) => {
            const isMine = user !== null && report.user_id === user.id
            return (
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
                    {report.gps_verified && (
                      <span className="chip chip--gps">
                        <MapPin size={12} aria-hidden="true" /> Verificat
                      </span>
                    )}
                  </div>
                  <span className="subtitle">{formatAgo(report.created_at, nowMs)}</span>
                </div>

                {report.comment && <p className="report-card__comment">{report.comment}</p>}

                <div className="report-card__footer">
                  <span className="subtitle">
                    @{report.alias}
                    {isMine ? ' (tu)' : ''}
                  </span>
                  <div className="vote-group">
                    <button
                      type="button"
                      className={`vote-btn ${report.my_vote === 1 ? 'vote-btn--active' : ''}`}
                      disabled={voteMutation.isPending || isMine}
                      title={isMine ? 'No pots votar el teu propi report' : undefined}
                      onClick={() => voteMutation.mutate({ reportId: report.report_id, vote: 1 })}
                    >
                      <ThumbsUp size={14} aria-hidden="true" /> Confirmo ({report.confirmations})
                    </button>
                    <button
                      type="button"
                      className={`vote-btn ${report.my_vote === -1 ? 'vote-btn--active' : ''}`}
                      disabled={voteMutation.isPending || isMine}
                      title={isMine ? 'No pots votar el teu propi report' : undefined}
                      onClick={() => voteMutation.mutate({ reportId: report.report_id, vote: -1 })}
                    >
                      <ThumbsDown size={14} aria-hidden="true" /> {report.denials}
                    </button>
                  </div>
                </div>
              </article>
            )
          })
        )}
      </section>
      </div>

      <div className="two-cols__side">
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
      </div>
      </div>
    </main>
  )
}

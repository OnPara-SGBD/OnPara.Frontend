import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MapPin } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'

import { ApiError } from '../api/client'
import { CATEGORIES, checkinTrip, createReport, getTrainStops } from '../api/reports'
import type { Category } from '../api/reports'
import { PageHeader } from '../components/PageHeader'
import { useExpiredSession } from '../hooks/useExpiredSession'
import { useGeolocation } from '../hooks/useGeolocation'
import '../styles/reports.css'

// Pantalla 4 - Reportar
export function ReportarPage() {
  const { tripId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const geo = useGeolocation()

  const [delayInput, setDelayInput] = useState('')
  const [comment, setComment] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null)

  const stopsQuery = useQuery({
    queryKey: ['train-stops', tripId],
    queryFn: () => getTrainStops(tripId),
    enabled: Boolean(tripId),
  })

  useExpiredSession(stopsQuery.error)

  const gpsMutation = useMutation({
    mutationFn: (coords: { lat: number; lon: number }) => checkinTrip(tripId, coords),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['train-stops', tripId] })
      if (res.gps_verified) {
        setGpsFeedback(null)
      } else {
        setGpsFeedback('No sembles a menys de 200 m del tren. Pots enviar el report igualment.')
      }
    },
    onError: () => {
      setGpsFeedback("No s'ha pogut comprovar la ubicació.")
    },
  })

  const mutation = useMutation({
    mutationFn: (category: Category) => {
      const parsedDelay = delayInput.trim() === '' ? null : Number(delayInput)
      return createReport({
        trip_id: tripId,
        category,
        observed_delay_min: parsedDelay !== null && Number.isInteger(parsedDelay) ? parsedDelay : null,
        comment: comment.trim() === '' ? null : comment.trim(),
      })
    },
    onMutate: () => setErrorMessage(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['trip-reports', tripId] })
      void queryClient.invalidateQueries({ queryKey: ['train-forecast', tripId] })
      navigate(`/tren/${encodeURIComponent(tripId)}`, { replace: true })
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 429) {
        setErrorMessage('Has arribat al límit de reports (màxim 5 cada 10 minuts). Espera uns minuts.')
      } else if (err instanceof ApiError && err.status === 422) {
        setErrorMessage('Revisa el retard (0-600 min) o el comentari (màxim 140 caràcters).')
      } else {
        setErrorMessage("No s'ha pogut enviar el report. Torna-ho a provar.")
      }
    },
  })

  async function handleVerifyGps() {
    setGpsFeedback(null)
    const coords = await geo.locate()
    if (!coords) return
    gpsMutation.mutate(coords)
  }

  function handleSend(category: Category) {
    if (delayInput.trim() !== '') {
      const n = Number(delayInput)
      if (!Number.isInteger(n) || n < 0 || n > 600) {
        setErrorMessage('El retard observat ha de ser un número enter entre 0 i 600.')
        return
      }
    }
    mutation.mutate(category)
  }

  const verified = Boolean(stopsQuery.data?.gps_verified || gpsMutation.data?.gps_verified)

  return (
    <main className="page">
      <PageHeader title="Què està passant?" subtitle={`Tren ${tripId}`} />

      {verified ? (
        <div className="gps-banner gps-banner--verified">
          <span className="gps-banner__text">
            <MapPin size={16} aria-hidden="true" />
            <span>
              <strong>Viatger verificat</strong> · el teu report pesa el doble
            </span>
          </span>
        </div>
      ) : (
        <div className="gps-banner">
          <span className="gps-banner__text">
            <MapPin size={16} aria-hidden="true" />
            <span>Verifica amb GPS que ets al tren (opcional).</span>
          </span>
          <button
            type="button"
            className="gps-btn"
            disabled={geo.isLocating || gpsMutation.isPending}
            onClick={() => void handleVerifyGps()}
          >
            {geo.isLocating || gpsMutation.isPending ? 'Comprovant...' : 'Verificar GPS'}
          </button>
        </div>
      )}

      {(geo.error || gpsFeedback) && <p className="subtitle">{geo.error ?? gpsFeedback}</p>}

      {errorMessage && <p className="alert-error">{errorMessage}</p>}

      <p className="subtitle">
        Prem una categoria per enviar el report a l'instant (si vols, afegeix primer el retard o un comentari a sota).
      </p>

      <div className="category-grid" role="group" aria-label="Categories de report">
        {CATEGORIES.map((item) => (
          <button
            key={item.value}
            type="button"
            className="category-btn"
            disabled={mutation.isPending}
            onClick={() => handleSend(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 className="section-heading">Detalls opcionals</h2>

        <div className="form-field">
          <label htmlFor="observed-delay">Retard observat (minuts)</label>
          <input
            id="observed-delay"
            type="number"
            min={0}
            max={600}
            inputMode="numeric"
            placeholder="Ex: 10"
            className="form-input mono"
            value={delayInput}
            onChange={(e) => setDelayInput(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="report-comment">Comentari ({comment.length}/140)</label>
          <textarea
            id="report-comment"
            rows={2}
            maxLength={140}
            placeholder="Ex: Aturat a l'entrada de Sils"
            className="form-input"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </div>
      </section>
    </main>
  )
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ban,
  CircleCheck,
  CirclePause,
  Clock,
  MapPin,
  Send,
  Thermometer,
  TriangleAlert,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { FormEvent } from 'react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { ApiError } from '../api/client'
import { CATEGORIES, CATEGORY_LABELS, checkinTrip, createReport, getTrainStops } from '../api/reports'
import type { Category } from '../api/reports'
import { BoardingNotice } from '../components/BoardingNotice'
import { PageHeader } from '../components/PageHeader'
import { useExpiredSession } from '../hooks/useExpiredSession'
import { useGeolocation } from '../hooks/useGeolocation'
import '../styles/reports.css'

// Una icona per categoria: dins d'un tren ple, es troba abans pel dibuix que llegint (RNF-13)
const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  puntual: CircleCheck,
  retard: Clock,
  ple: Users,
  aturat: CirclePause,
  sense_clima: Thermometer,
  incidencia: TriangleAlert,
  cancellat: Ban,
}

// Pantalla 4 - Reportar
export function ReportarPage() {
  const { tripId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const geo = useGeolocation()

  const [selected, setSelected] = useState<Category | null>(null)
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
    onError: (err) => {
      setGpsFeedback(err instanceof ApiError && err.status === 409 ? err.message : "No s'ha pogut comprovar la ubicació.")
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
      } else if (err instanceof ApiError && err.status === 409) {
        // El tren ja no circula (o no circulava): el backend diu per què
        setErrorMessage(err.message)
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

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!selected) {
      setErrorMessage('Tria primer una categoria.')
      return
    }
    if (delayInput.trim() !== '') {
      const n = Number(delayInput)
      if (!Number.isInteger(n) || n < 0 || n > 600) {
        setErrorMessage('El retard observat ha de ser un número enter entre 0 i 600.')
        return
      }
    }
    mutation.mutate(selected)
  }

  const verified = Boolean(stopsQuery.data?.gps_verified || gpsMutation.data?.gps_verified)

  // Si s'hi arriba amb l'adreça d'un tren que ara no circula: s'explica, en lloc del formulari
  const boarding = stopsQuery.data?.boarding
  if (boarding && !boarding.allowed) {
    return (
      <main className="page">
        <PageHeader title="Què està passant?" subtitle={`Tren ${tripId}`} />
        <BoardingNotice boarding={boarding} />
        <Link to={`/tren/${encodeURIComponent(tripId)}`} className="button">
          Tornar al tren
        </Link>
      </main>
    )
  }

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

      <form className="report-form" onSubmit={handleSubmit}>
        <p className="subtitle">
          Tria què està passant, afegeix detalls si vols i prem enviar.
        </p>

        <div className="category-grid" role="group" aria-label="Categories de report">
          {CATEGORIES.map((item) => {
            const active = selected === item.value
            return (
              <button
                key={item.value}
                type="button"
                className={`category-btn ${active ? 'category-btn--active' : ''}`}
                aria-pressed={active}
                disabled={mutation.isPending}
                onClick={() => {
                  setSelected(item.value)
                  setErrorMessage(null)
                }}
              >
                {(() => {
                  const Icon = CATEGORY_ICONS[item.value]
                  return <Icon size={22} aria-hidden="true" />
                })()}
                {item.label}
              </button>
            )
          })}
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

        <button
          type="submit"
          className="button button-primary report-submit"
          disabled={!selected || mutation.isPending}
        >
          <Send size={18} aria-hidden="true" />
          {mutation.isPending
            ? 'Enviant...'
            : selected
              ? `Enviar report: ${CATEGORY_LABELS[selected]}`
              : 'Tria una categoria per enviar'}
        </button>
      </form>
    </main>
  )
}

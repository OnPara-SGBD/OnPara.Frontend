import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'

import { ApiError } from '../api/client'
import { CATEGORIES, createReport } from '../api/reports'
import type { Category } from '../api/reports'
import { PageHeader } from '../components/PageHeader'
import '../styles/reports.css'

// Pantalla 4 · Reportar (Bloc 3 · màxim 2 tocs des del tren, RNF-13)
export function ReportarPage() {
  const { tripId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [delayInput, setDelayInput] = useState('')
  const [comment, setComment] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (category: Category) => {
      const parsedDelay = delayInput.trim() === '' ? null : Number(delayInput)
      return createReport({
        trip_id: tripId,
        category,
        observed_delay_min: Number.isInteger(parsedDelay) ? parsedDelay : null,
        comment: comment.trim() === '' ? null : comment.trim(),
      })
    },
    onMutate: () => setErrorMessage(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['trip-reports', tripId] })
      navigate(`/tren/${encodeURIComponent(tripId)}`, { replace: true })
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 429) {
        setErrorMessage('Has arribat al límit de reports (màxim 5 cada 10 minuts). Espera uns minuts.')
      } else if (err instanceof ApiError && err.status === 422) {
        setErrorMessage('Revisa el retard (0–600 min) o el comentari (màxim 140 caràcters).')
      } else {
        setErrorMessage('No s’ha pogut enviar el report. Torna-ho a provar.')
      }
    },
  })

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

  return (
    <main className="page">
      <PageHeader title="Què està passant?" subtitle={`Tren ${tripId}`} />

      {errorMessage && <p className="alert-error">{errorMessage}</p>}

      <p className="subtitle">
        Prem una categoria per enviar el report a l’instant (si vols, afegeix primer el retard o un comentari a sota).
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
        <h2 className="section-heading">Detalls opcionals (RF-19)</h2>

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

import { useMutation } from '@tanstack/react-query'
import { Camera } from 'lucide-react'
import { useRef } from 'react'

import { ApiError } from '../api/client'
import { scanTicket, type TicketScan } from '../api/trajectes'
import { dayLabel } from '../lib/trajectes'

/** Què s'ha llegit, en una frase: "Girona → Barcelona-Sants · Demà · 08:05". */
function summary(scan: TicketScan): string | null {
  const parts = []
  if (scan.origin || scan.destination) parts.push(`${scan.origin?.name ?? '?'} → ${scan.destination?.name ?? '?'}`)
  if (scan.service_date) parts.push(dayLabel(scan.service_date))
  if (scan.departure) parts.push(scan.departure)
  return parts.length ? parts.join(' · ') : null
}

/**
 * Bloc 2 · Botó "Escanejar el bitllet" (RF-08). Al mòbil obre la càmera; a l'ordinador, triar una foto.
 * L'API la llegeix amb Tesseract i aquí només s'omple el formulari: l'usuari ho revisa i tria el tren.
 */
export function ScanTicket({ onScan }: { onScan: (scan: TicketScan) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const scan = useMutation({ mutationFn: scanTicket, onSuccess: onScan })

  const read = scan.data ? summary(scan.data) : null
  const complete = Boolean(scan.data?.origin && scan.data?.destination)
  const error =
    scan.error instanceof ApiError && [413, 415, 429, 503].includes(scan.error.status)
      ? scan.error.message
      : scan.error
        ? 'No s’ha pogut llegir la foto. Torna-ho a provar.'
        : null

  return (
    <section className="card scan" aria-label="Escanejar el bitllet">
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          const photo = event.target.files?.[0]
          if (photo) scan.mutate(photo)
          event.target.value = '' // perquè es pugui tornar a triar la mateixa foto
        }}
      />
      <button
        type="button"
        className="button"
        disabled={scan.isPending}
        onClick={() => input.current?.click()}
      >
        <Camera size={18} aria-hidden="true" /> {scan.isPending ? 'Llegint el bitllet…' : 'Escanejar el bitllet'}
      </button>
      <p className="subtitle scan__status" role="status">
        {error ??
          (scan.isSuccess
            ? read
              ? `Hem llegit: ${read}. ${complete ? 'Revisa-ho' : 'Completa el que falta'} i tria el tren.`
              : 'No hem trobat cap estació a la foto. Prova amb més llum o escriu-les a mà.'
            : 'O escriu l’origen i la destinació a mà.')}
      </p>
    </section>
  )
}

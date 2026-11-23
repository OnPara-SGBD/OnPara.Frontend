import { useQuery } from '@tanstack/react-query'
import { Flag, Plus } from 'lucide-react'
import { Link } from 'react-router'

import { getTickets, type Ticket } from '../api/trajectes'
import { ApiStatus } from '../components/ApiStatus'
import { AvisBanner } from '../components/AvisBanner'
import { CheckinButton } from '../components/CheckinButton'
import { LaterToday } from '../components/LaterToday'
import { ProfileChip } from '../components/ProfileChip'
import { TravellerReports } from '../components/TravellerReports'
import { useExpiredSession } from '../hooks/useExpiredSession'
import { useSession } from '../hooks/useSession'
import { addToHhmm, delayMinutes, delayText, formatAgo, formatMinutes, lineColor, shiftTime, todayIso } from '../lib/trajectes'
import '../styles/trajectes.css'

function todayLabel() {
  const text = new Intl.DateTimeFormat('ca', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date())
    .replace(',', '')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** La targeta fosca amb el tren d'avui: retard, propera parada i quan s'ha actualitzat (RF-11, RF-12, RF-15). */
function MyTrainCard({ ticket }: { ticket: Ticket }) {
  const live = ticket.live
  const minutes = delayMinutes(live)
  const state = delayText(live)
  const arrival = shiftTime(ticket.arrival_at, live?.delay_s) ?? ticket.arrival
  const nextStopTime = ticket.next_stop_scheduled ? addToHhmm(ticket.next_stop_scheduled, live?.delay_s) : null

  return (
    <section className="card card-dark my-train" aria-label="El teu tren">
      <div className="my-train__top">
        <span className="line-tag" style={{ background: lineColor(ticket.route_color) }}>
          {ticket.route ?? '—'}
        </span>
        <span className="my-train__route">
          {ticket.origin.name} → {ticket.destination.name}
        </span>
        {live?.status === 'en_curs' && <span className="live-dot">En directe</span>}
      </div>

      <div className="my-train__delay">
        {live?.status === 'cancellat' ? (
          <span className="my-train__big">Cancel·lat</span>
        ) : minutes === null ? (
          // Renfe encara no n'envia el retard: ho diem, en lloc d'un número buit
          <span className="my-train__nodata">
            <strong>Sense dades en directe</strong>
            <span className="my-train__unit">Encara no sabem si va amb retard. Hora prevista segons l’horari.</span>
          </span>
        ) : (
          <>
            <span className="my-train__big mono">{formatMinutes(minutes)}</span>
            <span className="my-train__unit">min · {state.text}</span>
          </>
        )}
      </div>

      <dl className="my-train__facts">
        <div>
          <dt>Surt</dt>
          <dd className="mono">{ticket.departure ?? '—'}</dd>
        </div>
        <div>
          <dt>Arribada prevista</dt>
          <dd className="mono">
            {arrival ?? '—'}
            {minutes !== null && minutes > 0 && ticket.arrival && <s className="my-train__old">{ticket.arrival}</s>}
          </dd>
        </div>
        {live?.next_stop_name && (
          <div>
            <dt>Propera parada</dt>
            <dd>
              {live.next_stop_name}
              {nextStopTime && <span className="mono"> · {nextStopTime}</span>}
            </dd>
          </div>
        )}
      </dl>

      {live?.updated_at && <p className="my-train__ago">Dades de Renfe {formatAgo(live.updated_at)}</p>}

      <div className="my-train__actions">
        <CheckinButton tripId={ticket.trip_id} className="button-primary" />
        <Link to={`/tren/${encodeURIComponent(ticket.trip_id)}/reportar`} className="button">
          <Flag size={18} aria-hidden="true" /> Reportar
        </Link>
      </div>
      <Link to={`/tren/${encodeURIComponent(ticket.trip_id)}`} className="my-train__more">
        Veure totes les parades
      </Link>
    </section>
  )
}

// Pantalla 1 · Inici — el meu tren (Bloc 2)
export function IniciPage() {
  const { isLoggedIn } = useSession()
  const tickets = useQuery({
    queryKey: ['tickets'],
    queryFn: getTickets,
    enabled: isLoggedIn,
    refetchInterval: 30_000, // el retard es torna a llegir cada 30 s (RF-11)
  })
  useExpiredSession(tickets.error)
  const today = tickets.data?.find((t) => t.when === 'avui')
  const upcoming = tickets.data?.find((t) => t.when === 'proper')
  // La resta de trens d'avui que encara han de passar, del més aviat al més tard
  const todayDate = todayIso()
  const laterToday = (tickets.data ?? [])
    .filter((t) => t.id !== today?.id && t.when !== 'anterior' && t.service_date === todayDate)
    .sort((a, b) => (a.departure_at ?? '').localeCompare(b.departure_at ?? ''))

  return (
    <main className="page">
      <header className="home-header">
        <div>
          <p className="subtitle">{todayLabel()}</p>
          <h1 className="title">OnPara</h1>
        </div>
        <ProfileChip />
      </header>

      <ApiStatus />

      <AvisBanner />

      {!isLoggedIn && (
        <section className="card">
          <p className="subtitle">
            <Link to="/login">Entra</Link> per guardar els teus trens i veure aquí el retard del que agafes avui.
          </p>
        </section>
      )}

      {isLoggedIn && tickets.isPending && <p className="subtitle">Carregant el teu tren…</p>}
      {tickets.isError && <p className="form-error">No s’ha pogut carregar la cartera.</p>}

      {today && <MyTrainCard ticket={today} />}
      {today && <LaterToday tickets={laterToday} />}
      {today && <TravellerReports tripId={today.trip_id} />}

      {isLoggedIn && tickets.isSuccess && !today && (
        <section className="card">
          <p className="subtitle">Avui no tens cap tren a la cartera.</p>
          {upcoming && (
            <p>
              El proper: <strong>{upcoming.origin.name} → {upcoming.destination.name}</strong>, a les{' '}
              <span className="mono">{upcoming.departure}</span>.
            </p>
          )}
        </section>
      )}

      <Link to="/afegir" className="button button-primary">
        <Plus size={20} aria-hidden="true" /> Afegir trajecte
      </Link>
    </main>
  )
}

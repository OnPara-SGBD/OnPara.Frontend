import { useQuery } from '@tanstack/react-query'
import { CalendarClock, ChevronRight, Flag, Plus, Radio, Route, Search, Trophy, Users } from 'lucide-react'
import { Link } from 'react-router'

import { getTrainStops } from '../api/reports'
import { getTickets, type Ticket } from '../api/trajectes'
import { ApiStatus } from '../components/ApiStatus'
import { AvisBanner } from '../components/AvisBanner'
import { BoardingNotice } from '../components/BoardingNotice'
import { CheckinButton } from '../components/CheckinButton'
import { LaterToday } from '../components/LaterToday'
import { NetworkStatus } from '../components/NetworkStatus'
import { ProfileChip } from '../components/ProfileChip'
import { TicketLine } from '../components/TicketCard'
import { TravellerReports } from '../components/TravellerReports'
import { useExpiredSession } from '../hooks/useExpiredSession'
import { useSession } from '../hooks/useSession'
import {
  addToHhmm,
  dayLabel,
  delayMinutes,
  delayText,
  formatAgo,
  formatMinutes,
  lineColor,
  shiftTime,
  todayIso,
} from '../lib/trajectes'
import '../styles/home.css'
import '../styles/trajectes.css'

function todayLabel() {
  const text = new Intl.DateTimeFormat('ca', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date())
    .replace(',', '')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** La targeta fosca amb el tren d'avui: retard, propera parada i quan s'ha actualitzat (RF-11, RF-12, RF-15). */
function MyTrainCard({ ticket }: { ticket: Ticket }) {
  // La mateixa consulta (i memòria) que el botó "He pujat": si ara es pot pujar a aquest tren
  const stops = useQuery({
    queryKey: ['train-stops', ticket.trip_id],
    queryFn: () => getTrainStops(ticket.trip_id),
    retry: false,
  })
  const boarding = stops.data?.boarding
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

      {/* El tren d'avui pot no haver sortit encara (o haver arribat): llavors s'explica, sense botons */}
      {boarding && !boarding.allowed ? (
        <BoardingNotice boarding={boarding} />
      ) : (
        <div className="my-train__actions">
          <CheckinButton tripId={ticket.trip_id} boarding={boarding} className="button-primary" />
          <Link to={`/tren/${encodeURIComponent(ticket.trip_id)}/reportar`} className="button">
            <Flag size={18} aria-hidden="true" /> Reportar
          </Link>
        </div>
      )}
      <Link to={`/tren/${encodeURIComponent(ticket.trip_id)}`} className="my-train__more">
        Veure totes les parades
      </Link>
    </section>
  )
}

/** "Bon dia", "Bona tarda" o "Bona nit", segons l'hora. */
function greeting(now = new Date()) {
  const hour = now.getHours()
  if (hour >= 6 && hour < 14) return 'Bon dia'
  if (hour >= 14 && hour < 21) return 'Bona tarda'
  return 'Bona nit'
}

/** Quan avui no tens cap tren però en tens un de guardat per més endavant. */
function NextTripCard({ ticket }: { ticket: Ticket }) {
  const minutes = delayMinutes(ticket.live)
  return (
    <section className="card next-trip" aria-labelledby="next-trip-title">
      <div className="next-trip__head">
        <span className="next-trip__icon" aria-hidden="true">
          <CalendarClock size={18} />
        </span>
        <div>
          <h2 id="next-trip-title" className="next-trip__title">
            El teu proper viatge
          </h2>
          <p className="subtitle">
            {dayLabel(ticket.service_date)} a les <span className="mono">{ticket.departure ?? '—'}</span>
            {minutes !== null && minutes > 0 ? ` · ara porta ${formatMinutes(minutes)} min` : ''}
          </p>
        </div>
      </div>
      <TicketLine ticket={ticket} />
      <p className="next-trip__hint">
        El dia del viatge, aquí veuràs el retard en directe i podràs avisar els altres viatgers.
      </p>
      <Link to={`/tren/${encodeURIComponent(ticket.trip_id)}`} className="button">
        Veure el tren i les parades <ChevronRight size={18} aria-hidden="true" />
      </Link>
    </section>
  )
}

/** Quan no tens cap viatge guardat: què fa OnPara i per on començar. */
function Welcome() {
  const steps = [
    { icon: Search, title: 'Busca el teu tren', text: 'Tria d’on surts i on vas, i el tren que agafaràs.' },
    { icon: Radio, title: 'Segueix-lo en directe', text: 'Retard oficial de Renfe, propera parada i hora prevista.' },
    { icon: Users, title: 'Explica què passa', text: 'Si va ple o està aturat, avisa els altres viatgers.' },
  ]
  return (
    <section className="card welcome" aria-labelledby="welcome-title">
      <h2 id="welcome-title" className="welcome__title">
        Afegeix el tren que agafes i et direm el seu retard real
      </h2>
      <ol className="welcome__steps">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <li key={title}>
            <span className="welcome__num" aria-hidden="true">
              <Icon size={18} />
            </span>
            <span>
              <strong>
                {i + 1}. {title}
              </strong>
              <span className="subtitle">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      <Link to="/afegir" className="button button-primary">
        <Plus size={20} aria-hidden="true" /> Buscar el meu tren
      </Link>
    </section>
  )
}

/** Dreceres a les accions més habituals. */
function QuickActions() {
  return (
    <nav className="quick-actions" aria-label="Dreceres">
      <Link to="/afegir" className="quick-action">
        <Search size={20} aria-hidden="true" />
        <span>
          <strong>Buscar un tren</strong>
          <span>I afegir-lo als teus viatges</span>
        </span>
      </Link>
      <Link to="/cartera" className="quick-action">
        <Route size={20} aria-hidden="true" />
        <span>
          <strong>Els meus viatges</strong>
          <span>Avui, propers i habituals</span>
        </span>
      </Link>
      <Link to="/ranking" className="quick-action">
        <Trophy size={20} aria-hidden="true" />
        <span>
          <strong>Rànquings</strong>
          <span>Viatgers fiables i trens impuntuals</span>
        </span>
      </Link>
    </nav>
  )
}

// Pantalla 1 · Inici — el meu tren (Bloc 2) i l'estat de Rodalies (Bloc 1)
export function IniciPage() {
  const { isLoggedIn, user } = useSession()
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
    <main className="page page--wide">
      <header className="screen-head">
        <div className="screen-head__text">
          <p className="screen-head__eyebrow">{todayLabel()}</p>
          <h1 className="title">
            {greeting()}
            {user ? `, ${user.username}` : ''}
          </h1>
          <p className="screen-head__lead">
            {today
              ? 'El teu tren d’avui, en directe.'
              : 'El retard real dels trens de Rodalies, amb el que diuen Renfe i els viatgers.'}
          </p>
        </div>
        <ProfileChip />
      </header>

      <ApiStatus />
      <AvisBanner />

      <div className="two-cols">
        <div>
          {isLoggedIn && tickets.isPending && <div className="skeleton" style={{ height: 320 }} aria-label="Carregant el teu tren" />}
          {tickets.isError && <p className="form-error">No s’han pogut carregar els teus viatges. Es tornarà a provar sol.</p>}

          {today && (
            <>
              <MyTrainCard ticket={today} />
              <LaterToday tickets={laterToday} />
              <TravellerReports tripId={today.trip_id} />
            </>
          )}

          {tickets.isSuccess && !today && (upcoming ? <NextTripCard ticket={upcoming} /> : <Welcome />)}

          {today && (
            <Link to="/afegir" className="button">
              <Plus size={20} aria-hidden="true" /> Afegir un altre viatge
            </Link>
          )}
        </div>

        <aside className="two-cols__side two-cols__side--sticky" aria-label="Rodalies ara">
          <NetworkStatus />
          <QuickActions />
        </aside>
      </div>
    </main>
  )
}

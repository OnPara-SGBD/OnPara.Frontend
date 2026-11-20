import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import {
  deleteHabitual,
  deleteTicket,
  getHabituals,
  getRecentSearches,
  getTickets,
  type Habitual,
  type RecentSearch,
  type Ticket,
} from '../api/trajectes'
import { AvisBanner } from '../components/AvisBanner'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { HabitualCard } from '../components/HabitualCard'
import { TicketCard, TicketLine } from '../components/TicketCard'
import { useSession } from '../hooks/useSession'
import { dayLabel, delayText, todayIso } from '../lib/trajectes'
import '../styles/trajectes.css'

function RecentRow({ search }: { search: RecentSearch }) {
  const params = new URLSearchParams({
    from: search.origin.stop_id,
    fromName: search.origin.name,
    to: search.destination.stop_id,
    toName: search.destination.name,
  })
  const next = search.next_trip
  return (
    <li className="ticket">
      <Link to={`/afegir?${params.toString()}`} className="ticket__main">
        <span className="ticket__time mono">{next?.departure ?? '—'}</span>
        <span className="ticket__info">
          <span>
            {search.origin.name} → {search.destination.name}
          </span>
          <span className="subtitle">{next ? `Proper tren · ${delayText(next.live).text}` : 'Avui ja no hi ha trens'}</span>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
    </li>
  )
}

/** Per ordenar per hora de sortida. departure_at ja té en compte els trens de després de mitjanit. */
const departureKey = (t: Ticket) => t.departure_at ?? `${t.service_date}T${t.departure ?? '99:99'}`

// Pantalla 6 · Cartera de bitllets (Bloc 2)
export function CarteraPage() {
  const { isLoggedIn } = useSession()
  const queryClient = useQueryClient()
  const tickets = useQuery({ queryKey: ['tickets'], queryFn: getTickets, enabled: isLoggedIn, refetchInterval: 30_000 })
  const recent = useQuery({ queryKey: ['recent-searches'], queryFn: getRecentSearches, enabled: isLoggedIn })
  const habituals = useQuery({ queryKey: ['habituals'], queryFn: getHabituals, enabled: isLoggedIn })
  const [habitualToDelete, setHabitualToDelete] = useState<Habitual | null>(null)
  const removeHabitual = useMutation({
    mutationFn: deleteHabitual,
    onSuccess: () => {
      setHabitualToDelete(null)
      void queryClient.invalidateQueries({ queryKey: ['habituals'] })
    },
  })

  // El trajecte que es vol treure: obre la finestra de confirmació
  const [toDelete, setToDelete] = useState<Ticket | null>(null)
  const remove = useMutation({
    mutationFn: deleteTicket,
    onSuccess: () => {
      setToDelete(null)
      void queryClient.invalidateQueries({ queryKey: ['tickets'] })
    },
  })

  // Avui i propers, del que surt més aviat al que surt més tard; els anteriors, del més recent al més antic
  const today = todayIso()
  const all = [...(tickets.data ?? [])].sort((a, b) => departureKey(a).localeCompare(departureKey(b)))
  const todays = all.filter((t) => t.when !== 'anterior' && t.service_date <= today)
  const upcoming = all.filter((t) => t.when !== 'anterior' && t.service_date > today)
  const past = all.filter((t) => t.when === 'anterior').reverse()
  const card = (t: Ticket) => (
    <TicketCard
      key={t.id}
      ticket={t}
      onDelete={() => {
        remove.reset()
        setToDelete(t)
      }}
    />
  )

  return (
    <main className="page">
      <header className="home-header">
        <h1 className="title">Cartera</h1>
        <Link to="/afegir" className="button button-primary">
          <Plus size={18} aria-hidden="true" /> Afegir
        </Link>
      </header>

      <AvisBanner />

      {!isLoggedIn && (
        <section className="card">
          <p className="subtitle">
            <Link to="/login">Entra</Link> per guardar els teus trens a la cartera.
          </p>
        </section>
      )}
      {tickets.isError && <p className="form-error">No s’ha pogut carregar la cartera.</p>}

      {isLoggedIn && (
        <section className="stack" aria-label="Avui">
          <h2 className="section-label">Avui</h2>
          {tickets.isPending && <p className="subtitle">Carregant…</p>}
          {tickets.isSuccess && todays.length === 0 && <p className="subtitle">Avui no tens cap tren pendent.</p>}
          <ul className="ticket-list">
            {todays.map(card)}
          </ul>
        </section>
      )}

      {habituals.data && habituals.data.length > 0 && (
        <section className="stack" aria-label="Habituals">
          <h2 className="section-label">Habituals</h2>
          <ul className="ticket-list">
            {habituals.data.map((h) => (
              <HabitualCard
                key={h.id}
                habitual={h}
                onDelete={() => {
                  removeHabitual.reset()
                  setHabitualToDelete(h)
                }}
              />
            ))}
          </ul>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="stack" aria-label="Propers">
          <h2 className="section-label">Propers</h2>
          <ul className="ticket-list">
            {upcoming.map(card)}
          </ul>
        </section>
      )}

      {recent.data && recent.data.length > 0 && (
        <section className="stack" aria-label="Consultats">
          <h2 className="section-label">Consultats sense guardar</h2>
          <ul className="ticket-list">
            {recent.data.map((s) => (
              <RecentRow key={`${s.origin.stop_id}-${s.destination.stop_id}`} search={s} />
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 && (
        <section className="stack" aria-label="Anteriors">
          <h2 className="section-label">Anteriors</h2>
          <ul className="ticket-list ticket-list--past">
            {past.map(card)}
          </ul>
        </section>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        title="Vols treure aquest trajecte de la cartera?"
        confirmText="Treure"
        busy={remove.isPending}
        error={remove.isError ? 'No s’ha pogut treure el trajecte. Torna-ho a provar.' : null}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        onClose={() => setToDelete(null)}
      >
        {toDelete && (
          <div className="confirm-dialog__ticket">
            <p className="ticket__day">{dayLabel(toDelete.service_date)}</p>
            <TicketLine ticket={toDelete} />
          </div>
        )}
      </ConfirmDialog>
      <ConfirmDialog
        open={habitualToDelete !== null}
        title="Vols deixar de fer aquest trajecte habitual?"
        confirmText="Deixar-lo"
        busy={removeHabitual.isPending}
        error={removeHabitual.isError ? 'No s’ha pogut treure. Torna-ho a provar.' : null}
        onConfirm={() => habitualToDelete && removeHabitual.mutate(habitualToDelete.id)}
        onClose={() => setHabitualToDelete(null)}
      >
        {habitualToDelete && (
          <p className="subtitle">
            El de les {habitualToDelete.departure}, {habitualToDelete.origin.name} → {habitualToDelete.destination.name}.
            Els bitllets que ja t’havia posat a la cartera s’hi queden.
          </p>
        )}
      </ConfirmDialog>
    </main>
  )
}

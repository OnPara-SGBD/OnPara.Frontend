import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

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

type View = 'avui' | 'propers' | 'habituals' | 'consultats' | 'anteriors'

/** Què es diu quan un apartat és buit, i potser un botó per anar a un altre. */
function EmptyTab({ text, action }: { text: string; action?: [string, () => void] }) {
  return (
    <div className="card wallet-empty">
      <p className="subtitle">{text}</p>
      {action && (
        <button type="button" className="button" onClick={action[1]}>
          {action[0]}
        </button>
      )}
    </div>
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
  // Quin apartat es veu: a l'adreça (?vista=propers), perquè en tornar enrere d'un tren hi siguis encara
  const [params, setParams] = useSearchParams()
  const hasAlert = (list: Ticket[]) => list.some((t) => t.reports > 0 || t.live?.status === 'cancellat')
  const tabs: { key: View; label: string; count: number; alert?: boolean }[] = [
    { key: 'avui', label: 'Avui', count: todays.length, alert: hasAlert(todays) },
    { key: 'propers', label: 'Propers', count: upcoming.length },
    { key: 'habituals', label: 'Habituals', count: habituals.data?.length ?? 0 },
    { key: 'consultats', label: 'Consultats', count: recent.data?.length ?? 0 },
    { key: 'anteriors', label: 'Anteriors', count: past.length },
  ]
  const asked = params.get('vista') as View | null
  // Si no se n'ha triat cap: avui, si n'hi ha; si no, els propers
  const view: View =
    asked && tabs.some((tab) => tab.key === asked) ? asked : todays.length || !upcoming.length ? 'avui' : 'propers'
  const setView = (next: View) => setParams({ vista: next }, { replace: true })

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
        <>
          {/* Un apartat a la vegada, amb quants n'hi ha a cadascun: no cal baixar per trobar-ne un */}
          <div className="wallet-tabs" role="tablist" aria-label="Apartats de la cartera">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`tab-${tab.key}`}
                aria-selected={view === tab.key}
                aria-controls="wallet-panel"
                className={`wallet-tab ${view === tab.key ? 'wallet-tab--on' : ''}`}
                onClick={() => setView(tab.key)}
              >
                {tab.label}
                <span className="wallet-tab__count">{tab.count}</span>
                {tab.alert && <span className="wallet-tab__alert" aria-label="hi ha incidències" />}
              </button>
            ))}
          </div>

          <section id="wallet-panel" role="tabpanel" aria-labelledby={`tab-${view}`} className="stack">
            {tickets.isPending && <p className="subtitle">Carregant…</p>}

            {view === 'avui' &&
              tickets.isSuccess &&
              (todays.length === 0 ? (
                <EmptyTab
                  text="Avui no tens cap tren pendent."
                  action={upcoming.length > 0 ? ['Veure els propers', () => setView('propers')] : undefined}
                />
              ) : (
                <ul className="ticket-list">{todays.map(card)}</ul>
              ))}

            {view === 'propers' &&
              tickets.isSuccess &&
              (upcoming.length === 0 ? (
                <EmptyTab text="No tens cap tren guardat per als propers dies." />
              ) : (
                <ul className="ticket-list">{upcoming.map(card)}</ul>
              ))}

            {view === 'habituals' &&
              (!habituals.data || habituals.data.length === 0 ? (
                <EmptyTab text="Encara no tens cap trajecte habitual. A Afegir bitllet, tria un tren i prem «Repetir-lo cada setmana»." />
              ) : (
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
              ))}

            {view === 'consultats' &&
              (!recent.data || recent.data.length === 0 ? (
                <EmptyTab text="Aquí surten els trajectes que busques sense guardar-los." />
              ) : (
                <ul className="ticket-list">
                  {recent.data.map((s) => (
                    <RecentRow key={`${s.origin.stop_id}-${s.destination.stop_id}`} search={s} />
                  ))}
                </ul>
              ))}

            {view === 'anteriors' &&
              tickets.isSuccess &&
              (past.length === 0 ? (
                <EmptyTab text="Els trens dels últims 14 dies, amb el retard amb què van arribar, sortiran aquí." />
              ) : (
                <ul className="ticket-list ticket-list--past">{past.map(card)}</ul>
              ))}
          </section>
        </>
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

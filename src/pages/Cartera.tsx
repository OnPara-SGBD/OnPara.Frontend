import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, CheckCircle2, ChevronRight, History, Plus, Search } from 'lucide-react'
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
import { useExpiredSession } from '../hooks/useExpiredSession'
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

type View = 'avui' | 'propers' | 'anteriors'

const EMPTY: Record<View, { title: string; text: string }> = {
  avui: {
    title: 'Avui no tens cap viatge pendent',
    text: 'Busca el tren que agafaràs i el veuràs aquí, amb el retard en directe.',
  },
  propers: {
    title: 'Cap viatge per als propers dies',
    text: 'Pots guardar un tren de demà o de qualsevol altre dia, o fer-lo habitual perquè s’afegeixi sol.',
  },
  anteriors: {
    title: 'Encara no hi ha historial',
    text: 'Els viatges dels últims 14 dies sortiran aquí, amb el retard amb què va arribar cada tren.',
  },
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
  useExpiredSession(tickets.error, recent.error, habituals.error)
  const [habitualToDelete, setHabitualToDelete] = useState<Habitual | null>(null)
  const removeHabitual = useMutation({
    mutationFn: deleteHabitual,
    onSuccess: () => {
      setHabitualToDelete(null)
      void queryClient.invalidateQueries({ queryKey: ['habituals'] })
      void queryClient.invalidateQueries({ queryKey: ['tickets'] }) // els seus trens que no han sortit ja no hi són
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
  // Quins bitllets es veuen: a l'adreça (?vista=propers), perquè en tornar enrere d'un tren hi siguis encara
  const [params, setParams] = useSearchParams()
  const hasAlert = (list: Ticket[]) => list.some((t) => t.reports > 0 || t.live?.status === 'cancellat')
  const tabs: { key: View; label: string; count: number; alert?: boolean }[] = [
    { key: 'avui', label: 'Avui', count: todays.length, alert: hasAlert(todays) },
    { key: 'propers', label: 'Propers dies', count: upcoming.length },
    { key: 'anteriors', label: 'Historial', count: past.length },
  ]
  const asked = params.get('vista') as View | null
  // El viatge que s'acaba de guardar (?nou=id, des de Buscar un tren): s'obre la seva pestanya i es destaca
  const newId = Number(params.get('nou')) || null
  const fresh = newId ? all.find((t) => t.id === newId) : undefined
  // El mateix tren que ja hi havia, amb un altre tram (?tambe=id): es diu en el missatge de "Guardat"
  const alsoId = Number(params.get('tambe')) || null
  const sameTrain = alsoId ? all.find((t) => t.id === alsoId) : undefined
  const freshView: View | null = fresh
    ? fresh.when === 'anterior'
      ? 'anteriors'
      : fresh.service_date <= today
        ? 'avui'
        : 'propers'
    : null
  // Si no se n'ha triat cap: la del viatge nou; si no, avui si n'hi ha; si no, els propers
  const view: View =
    asked && tabs.some((tab) => tab.key === asked)
      ? asked
      : (freshView ?? (todays.length || !upcoming.length ? 'avui' : 'propers'))
  const setView = (next: View) => setParams({ vista: next }, { replace: true })
  const shown = view === 'avui' ? todays : view === 'propers' ? upcoming : past

  // Les cerques recents són les que no has guardat: si ja tens aquell trajecte per fer, no hi surt
  const saved = new Set(all.filter((t) => t.when !== 'anterior').map((t) => `${t.origin.stop_id}>${t.destination.stop_id}`))
  const recents = (recent.data ?? []).filter((r) => !saved.has(`${r.origin.stop_id}>${r.destination.stop_id}`))

  const card = (t: Ticket) => (
    <TicketCard
      key={t.id}
      ticket={t}
      showDay={view !== 'avui'}
      highlight={t.id === newId}
      onDelete={() => {
        remove.reset()
        setToDelete(t)
      }}
    />
  )

  return (
    <main className="page page--wide">
      {/* Abans "Cartera": semblava per guardar bitllets de transport. Són els trens que l'usuari segueix (RF-06) */}
      <header className="screen-head">
        <div className="screen-head__text">
          <h1 className="title">Els meus viatges</h1>
          <p className="screen-head__lead">
            Els trens que vols seguir: aquí en veus el retard en directe i t’avisem abans de sortir. No són bitllets
            de transport, només un recordatori.
          </p>
        </div>
        <Link to="/afegir" className="button button-primary">
          <Search size={18} aria-hidden="true" /> Buscar un tren
        </Link>
      </header>

      <AvisBanner />

      {!isLoggedIn && (
        <section className="card">
          <p className="subtitle">
            <Link to="/login">Entra</Link> per guardar els trens que agafes.
          </p>
        </section>
      )}
      {tickets.isError && <p className="form-error">No s’han pogut carregar els teus viatges. Es tornarà a provar sol.</p>}

      {isLoggedIn && (
        <div className="two-cols">
          {/* Els viatges guardats: avui, els propers dies o l'historial, un a la vegada */}
          <section className="stack" aria-label="Els teus viatges">
            <div className="wallet-switch" role="tablist" aria-label="Quins bitllets">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  id={`tab-${tab.key}`}
                  aria-selected={view === tab.key}
                  aria-controls="wallet-panel"
                  onClick={() => setView(tab.key)}
                >
                  {tab.label}
                  <span className="wallet-switch__count">{tab.count}</span>
                  {tab.alert && <span className="wallet-switch__alert" aria-label="hi ha incidències" />}
                </button>
              ))}
            </div>

            {fresh && (
              <p className={`wallet-saved ${fresh.when === 'anterior' ? 'wallet-saved--past' : ''}`} role="status">
                <CheckCircle2 size={18} aria-hidden="true" />
                <span>
                  {params.get('ja') ? 'Aquest tren ja era als teus viatges' : 'Guardat'}: {dayLabel(fresh.service_date).toLowerCase()} a les{' '}
                  {fresh.departure}, {fresh.origin.name} → {fresh.destination.name}.
                  {sameTrain &&
                    ` Ja tenies aquest mateix tren de ${sameTrain.origin.name} a ${sameTrain.destination.name}: ara el tens amb tots dos trams.`}
                  {fresh.when === 'anterior'
                    ? ' Aquest tren ja ha arribat a la destinació, per això és a l’historial.'
                    : view === 'propers'
                      ? ' És a «Propers dies»: el dia del viatge passarà a «Avui».'
                      : ''}
                </span>
              </p>
            )}
            <div id="wallet-panel" role="tabpanel" aria-labelledby={`tab-${view}`}>
              {tickets.isPending && <div className="skeleton" style={{ height: 180 }} aria-label="Carregant" />}
              {tickets.isSuccess && shown.length === 0 && (
                <div className="empty-state">
                  <span className="empty-state__icon" aria-hidden="true">
                    {view === 'anteriors' ? <History size={20} /> : <CalendarPlus size={20} />}
                  </span>
                  <p className="empty-state__title">{EMPTY[view].title}</p>
                  <p>{EMPTY[view].text}</p>
                  {view !== 'anteriors' && (
                    <Link to="/afegir" className="button">
                      <Plus size={18} aria-hidden="true" /> Buscar un tren
                    </Link>
                  )}
                </div>
              )}
              {shown.length > 0 && (
                <ul className={`ticket-list ${view === 'anteriors' ? 'ticket-list--past' : ''}`}>{shown.map(card)}</ul>
              )}
            </div>
          </section>

          {/* Els habituals i les cerques, a la columna de la dreta a l'ordinador i a sota al mòbil */}
          <div className="two-cols__side">
          <section className="stack" aria-label="Trajectes habituals">
            <div className="section-head">
              <div className="section-intro">
                <h2>Trajectes habituals</h2>
                <p>Els que fas cada setmana: el dia que toca, el tren s’afegeix sol i t’avisem abans de sortir.</p>
              </div>
              {/* Un habitual es fa des de Buscar un tren: es tria el tren i "Repetir-lo cada setmana" */}
              <Link to="/afegir" className="section-head__action">
                <Plus size={14} aria-hidden="true" /> Nou
              </Link>
            </div>
            {!habituals.data || habituals.data.length === 0 ? (
              <p className="subtitle wallet-note">
                Encara no en tens cap. A <Link to="/afegir">Buscar un tren</Link>, tria’n un i prem «Repetir-lo cada
                setmana».
              </p>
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
            )}
          </section>

          <section className="stack" aria-label="Cerques recents">
            <div className="section-intro">
              <h2>Cerques recents</h2>
              <p>Trajectes que has buscat sense guardar, amb el proper tren. Toca’n un per tornar-lo a buscar.</p>
            </div>
            {recents.length === 0 ? (
              <p className="subtitle wallet-note">Encara no has buscat cap trajecte.</p>
            ) : (
              <ul className="ticket-list">
                {recents.map((s) => (
                  <RecentRow key={`${s.origin.stop_id}-${s.destination.stop_id}`} search={s} />
                ))}
              </ul>
            )}
          </section>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        title="Vols treure aquest viatge?"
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
            Els seus trens que encara no han sortit es treuen de la cartera; els anteriors es queden.
          </p>
        )}
      </ConfirmDialog>
    </main>
  )
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpDown, Eye, Plus } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'

import { ApiError } from '../api/client'
import { walletAfterSave, findNextTrip, findTransfers, findTrips, type StationRef, type TripOption } from '../api/trajectes'
import { HabitualForm } from '../components/HabitualForm'
import { HorariSpeed } from '../components/HorariSpeed'
import { useSession } from '../hooks/useSession'
import { PageHeader } from '../components/PageHeader'
import { ScanTicket } from '../components/ScanTicket'
import { StationPicker } from '../components/StationPicker'
import { TransferOptions } from '../components/TransferOptions'
import { TripLine } from '../components/TripLine'
import { dayLabel, delayText, shiftTime, todayIso } from '../lib/trajectes'
import '../styles/trajectes.css'

/** "00:00", "01:00"... "23:00", com el desplegable de Renfe. */
const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`)

/** El tren que surt més a prop de l'hora del bitllet escanejat (l'OCR pot llegir malament un número). */
function closestTo(trips: TripOption[], hhmm: string | null): TripOption | undefined {
  if (!hhmm) return undefined
  const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
  const target = minutes(hhmm)
  return [...trips].sort((a, b) => Math.abs(minutes(a.departure) - target) - Math.abs(minutes(b.departure) - target))[0]
}

/** Origen i destinació que venen a l'adreça (?from=79300&fromName=Girona&to=...), p. ex. des de la Cartera. */
function stationFromParams(params: URLSearchParams, key: 'from' | 'to'): StationRef | null {
  const stopId = params.get(key)
  const name = params.get(`${key}Name`)
  return stopId && name ? { stop_id: stopId, name } : null
}

function TripChoice({ trip, selected, onSelect }: { trip: TripOption; selected: boolean; onSelect: () => void }) {
  const state = delayText(trip.live)
  const now = trip.live?.status === 'en_curs' && state.tone === 'late'
  return (
    <li>
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        className={`trip-choice ${selected ? 'trip-choice--selected' : ''}`}
        onClick={onSelect}
      >
        <span className="trip-choice__dot" aria-hidden="true" />
        <span className="trip-choice__info">
          <TripLine
            departure={trip.departure}
            arrival={trip.arrival}
            arrivalLate={shiftTime(trip.arrival_at, trip.live?.delay_s)}
            route={trip.route}
            routeColor={trip.route_color}
            durationMin={trip.duration_min}
          />
          <span className={`trip-choice__status trip-choice__status--${state.tone}`}>
            {now ? `Ara mateix ${state.text}` : state.text}
            {trip.headsign ? ` · direcció ${trip.headsign}` : ''}
          </span>
        </span>
      </button>
    </li>
  )
}

/**
 * Quan no hi ha trens: diu quin és el proper tren disponible (fins a 14 dies endavant) i hi porta,
 * o que no n'hi ha cap si les dues estacions no tenen cap tren directe.
 */
function NoTrips(props: {
  origin: StationRef
  destination: StationRef
  day?: string
  hour: string
  isToday: boolean
  onGo: (trip: TripOption) => void
}) {
  const { origin, destination, day, hour, isToday, onGo } = props
  const from = origin.stop_id
  const to = destination.stop_id
  const next = useQuery({
    queryKey: ['next-trip', from, to, day, hour],
    queryFn: () => findNextTrip(from, to, day, hour || undefined),
  })
  // Si no hi ha tren directe, potser sí amb un canvi de tren
  const transfers = useQuery({
    queryKey: ['transfers', from, to, day, hour],
    queryFn: () => findTransfers(from, to, day, hour || undefined),
  })
  const withTransfer = transfers.data ?? []
  const when = isToday && !hour ? 'Avui ja no queden trens directes' : `No hi ha trens directes ${isToday ? 'avui' : 'aquest dia'}${hour ? ` a partir de les ${hour}` : ''}`

  return (
    <div className="card no-trips">
      <p className="no-trips__title">{when}.</p>
      {next.isPending && <p className="subtitle">Buscant el proper tren…</p>}
      {next.isSuccess && next.data && (
        <>
          <p className="subtitle">
            El proper tren disponible és el de <strong>{dayLabel(next.data.service_date).toLowerCase()}</strong> a les{' '}
            <strong className="mono">{next.data.departure}</strong> (arriba a les {next.data.arrival}).
          </p>
          <button type="button" className="button" onClick={() => onGo(next.data!)}>
            Veure aquest tren
          </button>
        </>
      )}
      {next.isSuccess && !next.data && withTransfer.length === 0 && transfers.isSuccess && (
        <p className="subtitle">
          Entre aquestes dues estacions no hi passa cap tren directe, i tampoc no n’hem trobat cap combinació amb un
          sol canvi de tren.
        </p>
      )}
      {withTransfer.length > 0 && (
        <>
          <p className="subtitle">
            {next.data ? 'També pots anar-hi amb un canvi de tren:' : 'No hi ha cap tren directe, però hi pots anar amb un canvi de tren:'}
          </p>
          <TransferOptions options={withTransfer} origin={origin} destination={destination} />
        </>
      )}
    </div>
  )
}

// Pantalla 2 · Afegir bitllet (Bloc 2): origen i destinació, quin tren agafes i a la cartera
export function AfegirTrajectePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isAdmin = useSession().user?.role === 'admin'

  // Tot el que tria l'usuari va a l'adreça (?from=…&to=…&date=…&after=…&trip=…), no a la memòria.
  // Així, si consulta un tren i torna enrere, ho troba tal com ho havia deixat (i l'enllaç es pot compartir).
  const [params, setParams] = useSearchParams()
  const update = (patch: Record<string, string | null>) => {
    // Partim de l'adreça real del navegador i no de la de l'últim render: si arriben dos canvis
    // seguits (triar l'estació en sortir del camp i canviar l'hora), el segon no esborra el primer.
    const next = new URLSearchParams(window.location.search)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }
  const stationPatch = (key: 'from' | 'to', station: StationRef | null) => ({
    [key]: station?.stop_id ?? null,
    [`${key}Name`]: station?.name ?? null,
    trip: null,
  })

  const origin = stationFromParams(params, 'from')
  const destination = stationFromParams(params, 'to')
  const picked = params.get('trip')
  const setOrigin = (station: StationRef | null) => update(stationPatch('from', station))
  const setDestination = (station: StationRef | null) => update(stationPatch('to', station))
  const setPicked = (tripId: string | null) => update({ trip: tripId })

  // Com al web de Renfe: quin dia i des de quina hora. Hora buida = "ara" (avui) o "tot el dia" (un altre dia)
  const today = todayIso()
  const askedDay = params.get('date')
  const day = askedDay && askedDay > today ? askedDay : today
  const hour = params.get('after') ?? ''
  const isToday = day === today
  const setDay = (value: string) => update({ date: value === today ? null : value, trip: null })
  const setHour = (value: string) => update({ after: value, trip: null })

  const ready = Boolean(origin && destination && origin.stop_id !== destination.stop_id)
  const tripsQuery = useQuery({
    queryKey: ['trips', origin?.stop_id, destination?.stop_id, day, hour],
    queryFn: () => findTrips(origin!.stop_id, destination!.stop_id, isToday ? undefined : day, hour || undefined),
    enabled: ready && Boolean(day),
    refetchInterval: isToday ? 30_000 : false, // el retard de cada tren canvia (RF-11)
  })
  const trips = tripsQuery.data?.trips ?? []
  const scannedTime = params.get('at') // hora que hi havia al bitllet escanejat
  const selected = trips.find((t) => t.trip_id === picked) ?? closestTo(trips, scannedTime) ?? trips[0]

  const save = useMutation({
    // En guardar, a la cartera amb el viatge nou destacat i a la seva pestanya: abans s'obria sempre
    // "Avui" i un tren de demà quedava amagat a "Propers dies" (semblava que no s'havia guardat)
    mutationFn: (trip: TripOption) =>
      walletAfterSave({
        trip_id: trip.trip_id,
        origin_stop_id: origin!.stop_id,
        destination_stop_id: destination!.stop_id,
        service_date: trip.service_date,
        source: params.get('src') === 'ocr' ? 'ocr' : 'manual',
      }),
    onSuccess: (url) => {
      void queryClient.invalidateQueries({ queryKey: ['tickets'] })
      void queryClient.invalidateQueries({ queryKey: ['recent-searches'] })
      navigate(url)
    },
  })

  const saveError =
    save.error instanceof ApiError && save.error.status === 409
      ? 'Aquest tren ja és als teus viatges.'
      : save.error
        ? 'No s’ha pogut guardar. Torna-ho a provar.'
        : null

  return (
    <main className="page">
      {/* Abans "Afegir bitllet": aquí es busca un tren i es guarda per seguir-lo, no es compra cap bitllet */}
      <PageHeader title="Buscar un tren" subtitle="Tria d’on surts i on vas, i guarda el tren per seguir-lo en directe." />

      <ScanTicket
        onScan={(scan) =>
          update({
            ...(scan.origin ? stationPatch('from', scan.origin) : {}),
            ...(scan.destination ? stationPatch('to', scan.destination) : {}),
            date: scan.service_date && scan.service_date > today ? scan.service_date : null,
            // L'hora del bitllet: es busca des d'aquella hora en punt i es marca el tren que surt a l'hora exacta
            after: scan.departure ? `${scan.departure.slice(0, 2)}:00` : null,
            at: scan.departure,
            src: 'ocr',
            trip: null,
          })
        }
      />

      <section className="card stack" aria-label="Trajecte">
        <StationPicker label="Origen" value={origin} onChange={setOrigin} placeholder="D’on surts? (p. ex. Girona)" />
        <button
          type="button"
          className="icon-button swap-button"
          aria-label="Intercanviar origen i destinació"
          onClick={() => update({ ...stationPatch('from', destination), ...stationPatch('to', origin) })}
        >
          <ArrowUpDown size={18} aria-hidden="true" />
        </button>
        <StationPicker
          label="Destinació"
          value={destination}
          onChange={setDestination}
          placeholder="On vas? (p. ex. Barcelona-Sants)"
        />
        {origin && destination && origin.stop_id === destination.stop_id && (
          <p className="form-error">L’origen i la destinació són la mateixa estació.</p>
        )}
        <div className="when-row">
          <div className="field">
            <label className="field__label" htmlFor="trip-day">
              Dia
            </label>
            <input
              id="trip-day"
              type="date"
              className="input"
              value={day}
              min={today}
              onChange={(event) => setDay(event.target.value)}
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="trip-hour">
              Des de les
            </label>
            <select
              id="trip-hour"
              className="input"
              value={hour}
              onChange={(event) => setHour(event.target.value)}
            >
              <option value="">{isToday ? 'Ara' : '00:00'}</option>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {ready && (
        <section className="stack" aria-label="Trens">
          <h2 className="section-label">Quin tren agafes?{isToday ? '' : ` · ${dayLabel(day)}`}</h2>
          {tripsQuery.isPending && <p className="subtitle">Buscant trens…</p>}
          {tripsQuery.isError && <p className="form-error">No s’han pogut carregar els trens.</p>}
          {tripsQuery.isSuccess && trips.length === 0 && (
            <NoTrips
              origin={origin!}
              destination={destination!}
              day={isToday ? undefined : day}
              hour={hour}
              isToday={isToday}
              onGo={(trip) =>
                update({
                  date: trip.service_date > today ? trip.service_date : null,
                  after: `${trip.departure.slice(0, 2)}:00`,
                  at: trip.departure,
                  trip: null,
                })
              }
            />
          )}
          <ul className="trip-choices" role="radiogroup" aria-label="Trens disponibles">
            {trips.map((trip) => (
              <TripChoice
                key={`${trip.trip_id}-${trip.service_date}`}
                trip={trip}
                selected={trip.trip_id === selected?.trip_id}
                onSelect={() => setPicked(trip.trip_id)}
              />
            ))}
          </ul>
          {/* D'on surt l'horari (Redis o PostgreSQL) i quant tarda: només per als administradors, per a la demo */}
          {isAdmin && tripsQuery.data?.horari && trips.length > 0 && (
            <HorariSpeed
              horari={tripsQuery.data.horari}
              from={origin!.stop_id}
              to={destination!.stop_id}
              day={isToday ? undefined : day}
            />
          )}

          {/* Sempre a la vista (sticky) mentre es mira la llista: amb 20 trens, els botons quedaven molt avall.
              És dins la secció dels trens perquè no pugi per sobre de l'origen i la destinació */}
          {selected && (
            <div className="save-bar">
              {saveError && <p className="form-error">{saveError}</p>}
              <button
                type="button"
                className="button button-primary"
                disabled={save.isPending}
                onClick={() => save.mutate(selected)}
              >
                <Plus size={20} aria-hidden="true" />{' '}
                {save.isPending ? 'Guardant…' : `Guardar el tren de les ${selected.departure}`}
              </button>
              <div className="save-bar__more">
                {/* RF-07: que vagi sol a la cartera cada setmana */}
                <HabitualForm
                  key={selected.trip_id}
                  trip={selected}
                  origin={origin!}
                  destination={destination!}
                  onSaved={() => navigate('/cartera')}
                />
                {/* RF-10: consultar un tren sense guardar-lo */}
                <button
                  type="button"
                  className="button"
                  onClick={() => navigate(`/tren/${encodeURIComponent(selected.trip_id)}`)}
                >
                  <Eye size={18} aria-hidden="true" /> Només consultar-lo
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  )
}

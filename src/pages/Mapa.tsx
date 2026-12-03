import 'leaflet/dist/leaflet.css'
import '../styles/mapa.css'

import { useQuery } from '@tanstack/react-query'
import L from 'leaflet'
import { ArrowRight, Radio, X } from 'lucide-react'
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import {
  CircleMarker,
  MapContainer,
  Marker,
  type MarkerProps,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import { Link, useSearchParams } from 'react-router'

import {
  ageLabel,
  clockOf,
  delayBadge,
  getMapLines,
  getMapStations,
  getMapTrains,
  getTrainPath,
  isWaiting,
  lineSummaries,
  textOn,
  type DelayTone,
  type MapLine,
  type MapStation,
  type TrainPath,
  type TrainState,
  whereLabel,
} from '../api/directe'
import { StationArrivals } from '../components/StationArrivals'
import { TrainPathCard } from '../components/TrainPathCard'
import { MAP_TRAINS_KEY, useMapLive } from '../hooks/useMapLive'

const CATALUNYA: [number, number] = [41.7, 1.9]
const LIST_LIMIT = 60

// --- Cada tren al mapa: un símbol de tren ---------------------------------------------------
// De lluny (tot Catalunya): una bombolla del color de la línia amb un tren a dins, un anell del
// color del retard i una fletxa a la vora que apunta cap on va (el camp heading que calcula el
// worker live). A Barcelona n'hi ha molts junts i una etiqueta amb text no es llegiria.
// De prop (zoom 10 o més) o el tren triat: [🚆 R4 ↗ | +12], la línia amb el seu color, la fletxa
// i els minuts de retard amb el color del retard (RF-31: el número sempre, no només el color).
const DETAIL_ZOOM = 10
const TRAIN_SVG =
  '<svg class="train-glyph" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" ' +
  'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
  '<rect x="5" y="2.5" width="14" height="14.5" rx="3.5"/><path d="M5 10h14"/>' +
  '<path d="M9 13.6h.01M15 13.6h.01"/><path d="M8.5 21.5l2-4.5M15.5 21.5l-2-4.5"/></svg>'
const ARROW_SVG =
  '<svg class="pin-arrow__svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" ' +
  'stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V4M5 11l7-7 7 7"/></svg>'

const icons = new Map<string, L.DivIcon>()
function trainIcon(
  route: string,
  color: string,
  delay: string,
  tone: DelayTone,
  heading: number | null,
  selected: boolean,
  detailed: boolean,
  waiting: boolean,
): L.DivIcon {
  // La fletxa es guarda de 10 en 10 graus: prou precís i no es creen centenars d'icones.
  // Un tren que encara no ha sortit no en porta: és aturat a l'origen.
  const deg = heading === null || waiting ? null : Math.round(heading / 10) * 10
  const key = [route, color, delay, tone, deg, selected, detailed, waiting].join('|')
  let icon = icons.get(key)
  if (!icon) {
    const ink = textOn(color)
    icon = detailed || selected
      ? L.divIcon({
          className: 'train-pin-wrap',
          html:
            `<span class="train-pin${selected ? ' train-pin--selected' : ''}${waiting ? ' train-pin--waiting' : ''}">` +
            `<b style="background:${color};color:${ink}">${TRAIN_SVG}${route}` +
            (deg === null ? '' : `<span class="pin-arrow" style="transform:rotate(${deg}deg)">${ARROW_SVG}</span>`) +
            `</b><i class="train-pin__delay train-pin__delay--${tone}">${delay}</i></span>`,
          iconSize: [96, 24],
          iconAnchor: [48, 12],
          popupAnchor: [0, -13],
        })
      : L.divIcon({
          className: 'train-pin-wrap',
          html:
            `<span class="train-marker${waiting ? ' train-marker--waiting' : ''}" style="--line:${color}">` +
            (deg === null ? '' : `<span class="train-dir" style="transform:rotate(${deg}deg)"></span>`) +
            `<span class="train-dot train-dot--${tone}" style="background:${color};color:${ink}">${TRAIN_SVG}</span></span>`,
          iconSize: [40, 40],
          iconAnchor: [20, 20],
          popupAnchor: [0, -14],
        })
    icons.set(key, icon)
  }
  return icon
}

// --- Els trens es desplacen, no salten ------------------------------------------------------
// Renfe dona una posició nova cada 20-30 s. En lloc de fer saltar el marcador, es fa lliscar fins
// a la posició nova en 1,5 s i fa un pols: així es veu quin tren s'acaba de moure.
// (Si la pestanya no és visible, el tren va directe a la posició final.)
const GLIDE_MS = 1500
const PULSE_MS = 2200
function useGlide(marker: RefObject<L.Marker | null>, lat: number, lon: number) {
  useEffect(() => {
    const m = marker.current
    if (!m) return
    // Des d'on és ara (si l'animació anterior no havia acabat, des d'on s'havia quedat)
    const start = m.getLatLng()
    const end = L.latLng(lat, lon)
    if (start.equals(end) || document.hidden) {
      m.setLatLng(end)
      return
    }
    const el = m.getElement()
    el?.classList.add('train-moving')
    const pulse = window.setTimeout(() => el?.classList.remove('train-moving'), PULSE_MS)
    const t0 = performance.now()
    const anim = { frame: 0 }
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / GLIDE_MS)
      const e = k * (2 - k) // comença ràpid i frena en arribar
      m.setLatLng([start.lat + (end.lat - start.lat) * e, start.lng + (end.lng - start.lng) * e])
      if (k < 1) anim.frame = requestAnimationFrame(step)
    }
    anim.frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(anim.frame)
      window.clearTimeout(pulse)
      el?.classList.remove('train-moving')
    }
  }, [marker, lat, lon])
}

/** Un marcador de tren que llisca fins a cada posició nova. */
function TrainMarker({
  lat,
  lon,
  onRef,
  ...props
}: { lat: number; lon: number; onRef: (marker: L.Marker | null) => void } & Omit<MarkerProps, 'position' | 'ref'>) {
  const marker = useRef<L.Marker | null>(null)
  // La posició inicial només: les següents les mou useGlide (si no, react-leaflet el faria saltar)
  const [initial] = useState<[number, number]>(() => [lat, lon])
  useGlide(marker, lat, lon)
  return (
    <Marker
      {...props}
      position={initial}
      ref={(m) => {
        marker.current = m
        onRef(m)
      }}
    />
  )
}

/** Avisa quan canvia el zoom, per passar de punts a etiquetes. */
function ZoomWatcher({ onZoom }: { onZoom: (zoom: number) => void }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()) })
  return null
}

function delaySentence(minutes: number | null): string {
  if (minutes === null) return 'Sense dada de retard'
  if (minutes > 0) return `+${minutes} min de retard`
  if (minutes < 0) return `${Math.abs(minutes)} min avançat`
  return 'Puntual'
}

/** Mou el mapa: a la línia triada (o a totes, si no n'hi ha cap) i al tren triat de la llista. */
function MapFocus({
  line,
  all,
  target,
  elsewhere,
}: {
  line?: MapLine
  all: MapLine[]
  target: TrainState | null
  /** S'ha obert l'enllaç amb una estació o un tren: no s'enquadren totes les línies */
  elsewhere: boolean
}) {
  const map = useMap()
  useEffect(() => {
    if (elsewhere && !line) return
    const points = (line ? [line] : all).flatMap((l) => l.paths.flat())
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [24, 24] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line, all, map])
  useEffect(() => {
    if (target?.lat != null && target.lon != null) map.flyTo([target.lat, target.lon], Math.max(map.getZoom(), 12), { duration: 0.6 })
  }, [target, map])
  return null
}

/** Quan es tria una estació, el mapa hi vola. */
function StationFocus({ station }: { station: MapStation | undefined }) {
  const map = useMap()
  const stopId = station?.stop_id
  useEffect(() => {
    if (station) map.flyTo([station.lat, station.lon], Math.max(map.getZoom(), 13), { duration: 0.6 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopId, map])
  return null
}

/** Quan s'obre el trajecte d'un tren, el mapa l'enquadra sencer (un sol cop per tren). */
function PathFocus({ path, follow }: { path: TrainPath | undefined; follow: boolean }) {
  const map = useMap()
  const tripId = path?.trip_id
  useEffect(() => {
    if (!path || !follow) return
    map.fitBounds(L.latLngBounds(path.shape), { padding: [40, 40] })
    // Només quan canvia de tren: no cada vegada que es tornen a demanar les dades
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, follow, map])
  return null
}

/** El punt del traçat més proper a on és el tren: fins aquí, el que ja ha fet. */
function splitIndex(path: TrainPath, at: [number, number] | null): number {
  let target = at
  if (!target) {
    const passed = path.stops.filter((s) => s.passed)
    const last = passed[passed.length - 1]
    if (!last) return 0
    target = [last.lat, last.lon]
  }
  let best = 0
  let bestD = Infinity
  path.shape.forEach(([lat, lon], i) => {
    const d = (lat - target[0]) ** 2 + ((lon - target[1]) * 0.75) ** 2
    if (d < bestD) {
      bestD = d
      best = i
    }
  })
  return best
}

const STATION_ZOOM = 11 // de més lluny, 200 estacions taparien els trens

// Pantalla 5 · Mapa en directe (Bloc 1 · RF-30, RF-31, RF-33)
export function MapaPage() {
  const connected = useMapLive()
  const [params, setParams] = useSearchParams()
  const route = params.get('linia')
  const stationId = params.get('estacio')
  const pathTrip = params.get('tren')
  const [onlyLate, setOnlyLate] = useState(false)
  const [showWaiting, setShowWaiting] = useState(false)
  const [focused, setFocused] = useState<TrainState | null>(null)
  const [followPath, setFollowPath] = useState(true)
  const [now, setNow] = useState(() => Date.now())
  const [zoom, setZoom] = useState(8)
  const markers = useRef(new Map<string, L.Marker>())
  const panel = useRef<HTMLElement>(null)

  // "fa 20 s" es va actualitzant sol, i també quins trens ja han sortit
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000)
    return () => window.clearInterval(timer)
  }, [])

  const linesQuery = useQuery({ queryKey: ['map-lines'], queryFn: getMapLines, staleTime: 60 * 60 * 1000 })
  const stationsQuery = useQuery({ queryKey: ['map-stations'], queryFn: getMapStations, staleTime: 60 * 60 * 1000 })
  // El WebSocket manté la llista al dia; per si de cas, es torna a demanar sencera cada minut
  const trainsQuery = useQuery({ queryKey: MAP_TRAINS_KEY, queryFn: getMapTrains, refetchInterval: 60_000 })
  const pathQuery = useQuery({
    queryKey: ['train-path', pathTrip],
    queryFn: () => getTrainPath(pathTrip ?? ''),
    enabled: !!pathTrip,
    refetchInterval: 30_000,
  })
  const path = pathTrip ? pathQuery.data : undefined

  const lines = useMemo(() => linesQuery.data ?? [], [linesQuery.data])
  const lineByRoute = useMemo(() => new Map(lines.map((l) => [l.route, l])), [lines])
  const stations = useMemo(() => stationsQuery.data ?? [], [stationsQuery.data])
  const allTrains = useMemo(() => trainsQuery.data ?? [], [trainsQuery.data])
  // Renfe ja posa al mapa els trens que surten d'aquí a una hora, aturats a l'origen: no circulen
  const running = useMemo(() => allTrains.filter((t) => !isWaiting(t, now)), [allTrains, now])
  const waitingCount = allTrains.length - running.length
  const summaries = useMemo(() => lineSummaries(running), [running])
  const summary = summaries.find((s) => s.route === route)

  const shown = (showWaiting ? allTrains : allTrains.filter((t) => !isWaiting(t, now) || t.trip_id === pathTrip))
    .filter((t) => !route || t.route === route || t.trip_id === pathTrip)
    .filter((t) => !onlyLate || (delayBadge(t.delay_s).minutes ?? 0) >= 3 || t.trip_id === pathTrip)
  const list = [...shown].sort((a, b) => (b.delay_s ?? 0) - (a.delay_s ?? 0))
  const pathTrain = allTrains.find((t) => t.trip_id === pathTrip)

  const lineColor = (r: string | null | undefined) => lineByRoute.get(r ?? '')?.color ?? '#16181d'
  const colorOf = (t: TrainState) => t.route_color ?? lineColor(t.route)

  // Els paràmetres de l'adreça: ?linia=R1&estacio=79300&tren=5136J... (es pot compartir l'enllaç)
  const setParam = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }
  const chooseLine = (next: string | null) => {
    setFocused(null)
    setParam({ linia: next })
  }
  const openPath = (tripId: string, follow = true) => {
    setFollowPath(follow)
    setParam({ tren: tripId })
  }
  const focusTrain = (train: TrainState) => {
    setFocused(train)
    openPath(train.trip_id, false) // el mapa ja vola cap al tren
    window.setTimeout(() => markers.current.get(train.trip_id)?.openPopup(), 650) // quan acaba el vol
  }
  const chooseStation = (station: MapStation) => {
    setParam({ estacio: station.stop_id, tren: null })
  }

  // Al mòbil el panell és sota el mapa: s'hi baixa quan s'obre una estació o un trajecte
  useEffect(() => {
    if ((stationId || pathTrip) && window.matchMedia('(max-width: 959px)').matches) {
      panel.current?.querySelector('.map-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [stationId, pathTrip])

  // Línies ordenades com al rètol de Renfe: R1, R2, R2N, R2S, R3... (les que no tenen trens també)
  const routes = [...new Set([...lines.map((l) => l.route), ...summaries.map((s) => s.route)])].sort((a, b) =>
    a.localeCompare(b, 'ca', { numeric: true }),
  )

  // Estacions visibles: de prop, o les de la línia triada, i sempre la triada i les del trajecte obert
  const visibleStations = stations.filter(
    (st) => zoom >= STATION_ZOOM || st.stop_id === stationId || (route !== null && st.lines.includes(route)),
  )

  const split = path ? splitIndex(path, pathTrain?.lat != null && pathTrain.lon != null ? [pathTrain.lat, pathTrain.lon] : null) : 0
  const pathColor = path?.route_color ?? '#16181d'
  const pathWaiting = pathTrain && isWaiting(pathTrain, now) ? clockOf(pathTrain.departure_at) : null
  const selectedStation = stations.find((st) => st.stop_id === stationId)
  const stationName = selectedStation?.name

  return (
    <main className="mapa">
      <section className="mapa__panel" aria-label="Línies i trens" ref={panel}>
        <header className="mapa__head">
          <h1 className="title">Mapa en directe</h1>
          <p className="mapa__status">
            <span className={`mapa-live ${connected ? 'mapa-live--on' : ''}`} aria-hidden="true" />
            {trainsQuery.isPending
              ? 'Carregant els trens…'
              : `${running.length} trens circulant · ${connected ? 'en directe' : 'reconnectant…'}`}
          </p>
          <p className="mapa__help">
            Cada <b>símbol de tren</b> és un tren que circula ara: <b>la seva línia</b>, <b>els minuts de retard</b> que
            diu Renfe i una <b>fletxa cap on va</b>. Toca un tren per veure'n <b>el trajecte</b>, o una <b>estació</b>{' '}
            (apropa't) per veure'n <b>els propers trens</b>.
          </p>
        </header>

        {trainsQuery.isError && <p className="form-error">No s'han pogut carregar els trens. Es tornarà a provar sol.</p>}

        {pathTrip && path && (
          <TrainPathCard
            path={path}
            renfeDelay={pathTrain?.delay_s}
            waitingSince={pathWaiting}
            backLabel={stationId && stationName ? `Propers trens a ${stationName}` : null}
            onBack={() => setParam({ tren: null })}
            onClose={() => {
              setFocused(null)
              setParam({ tren: null })
            }}
          />
        )}
        {pathTrip && pathQuery.isError && <p className="form-error">No s'ha trobat el trajecte d'aquest tren.</p>}

        {stationId && !pathTrip && (
          <StationArrivals
            stopId={stationId}
            selectedTrip={pathTrip}
            lineColor={lineColor}
            onClose={() => setParam({ estacio: null })}
            onTrain={(tripId) => openPath(tripId)}
          />
        )}

        <div className="mapa__filters">
          <div className="line-filter" role="group" aria-label="Triar una línia">
            <button type="button" className="line-filter__all" aria-pressed={!route} onClick={() => chooseLine(null)}>
              Totes
            </button>
            {routes.map((r) => {
              const color = lineByRoute.get(r)?.color ?? summaries.find((s) => s.route === r)?.color ?? '#16181d'
              const count = summaries.find((s) => s.route === r)?.trains ?? 0
              return (
                <button
                  key={r}
                  type="button"
                  className="line-filter__line"
                  aria-pressed={route === r}
                  aria-label={`Línia ${r}: ${count} trens`}
                  style={{ ['--line' as string]: color, ['--line-text' as string]: textOn(color) }}
                  onClick={() => chooseLine(route === r ? null : r)}
                >
                  {r}
                  <span className="line-filter__count">{count}</span>
                </button>
              )
            })}
          </div>
          <label className="switch">
            <input type="checkbox" checked={onlyLate} onChange={(e) => setOnlyLate(e.target.checked)} />
            <span className="switch__track" aria-hidden="true" />
            Només els que porten retard (3 min o més)
          </label>
          {waitingCount > 0 && (
            <label className="switch">
              <input type="checkbox" checked={showWaiting} onChange={(e) => setShowWaiting(e.target.checked)} />
              <span className="switch__track" aria-hidden="true" />
              Mostra també els {waitingCount} que encara esperen a l'origen per sortir
            </label>
          )}
        </div>

        {route && (
          <div className="line-summary" style={{ ['--line' as string]: lineColor(route) }}>
            <div>
              <p className="line-summary__name">
                <span className="line-chip" style={{ background: lineColor(route), color: textOn(lineColor(route)) }}>
                  {route}
                </span>
                {/* No el nom de Renfe ("Terrassa - Manresa"): una línia té diversos recorreguts i en diria només un */}
                Línia {route}
              </p>
              <p className="subtitle">
                {summary
                  ? `${summary.trains} trens circulant · ${summary.late} amb retard${summary.worst > 0 ? ` · el més endarrerit, +${summary.worst} min` : ''}`
                  : 'Ara mateix no hi circula cap tren.'}
              </p>
            </div>
            <button type="button" className="icon-button" aria-label="Veure totes les línies" onClick={() => chooseLine(null)}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="train-list">
          <p className="train-list__label">
            {list.length === 0 ? 'Cap tren' : `${list.length} ${list.length === 1 ? 'tren' : 'trens'}`}, del més endarrerit al més puntual
          </p>
          <ul>
            {list.slice(0, LIST_LIMIT).map((train) => {
              const badge = delayBadge(train.delay_s)
              const color = colorOf(train)
              const waits = isWaiting(train, now)
              return (
                <li key={train.trip_id}>
                  <button
                    type="button"
                    className={`train-row ${pathTrip === train.trip_id ? 'train-row--active' : ''}`}
                    onClick={() => focusTrain(train)}
                  >
                    <span className="line-chip" style={{ background: color, color: textOn(color) }}>
                      {train.route}
                    </span>
                    <span className="train-row__text">
                      <span className="train-row__dest">
                        <ArrowRight size={13} aria-hidden="true" /> {train.headsign ?? 'Destinació desconeguda'}
                      </span>
                      <span className="train-row__next">
                        {waits ? `Encara no ha sortit · surt a les ${clockOf(train.departure_at)}` : whereLabel(train)}
                      </span>
                    </span>
                    <span className={`delay-chip delay-chip--${badge.tone}`}>{badge.minutes === null ? '?' : `${badge.text}′`}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {list.length > LIST_LIMIT && (
            <p className="subtitle">I {list.length - LIST_LIMIT} més: tria una línia per veure-les totes.</p>
          )}
        </div>
      </section>

      <div className="mapa__map">
        <MapContainer center={CATALUNYA} zoom={8} className="map">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Dades: <a href="https://data.renfe.com">Renfe</a>'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {lines.map((line) =>
            line.paths.map((linePath, i) => {
              // Amb un trajecte obert, totes les línies s'apaguen perquè es vegi el del tren
              const dimmed = (route !== null && line.route !== route) || !!path
              return (
                <Polyline
                  key={`${line.route}-${i}-${dimmed}`}
                  positions={linePath}
                  interactive={false}
                  pathOptions={{ color: line.color, weight: dimmed ? 2 : route ? 6 : 3.5, opacity: dimmed ? 0.15 : 0.85 }}
                />
              )
            }),
          )}

          {path && (
            <>
              {/* El trajecte del tren: vora blanca, el tros fet en gris i el que falta del color de la línia */}
              <Polyline positions={path.shape} interactive={false} pathOptions={{ color: '#ffffff', weight: 11, opacity: 0.95 }} />
              <Polyline
                positions={path.shape.slice(0, split + 1)}
                interactive={false}
                pathOptions={{ color: '#8a8f98', weight: 6, opacity: 0.9, dashArray: '2 9', lineCap: 'round' }}
              />
              <Polyline positions={path.shape.slice(split)} interactive={false} pathOptions={{ color: pathColor, weight: 7, opacity: 1 }} />
              {path.stops.map((stop, i) => {
                const ends = i === 0 || i === path.stops.length - 1
                return (
                  <CircleMarker
                    key={`path-${stop.stop_id}-${i}`}
                    center={[stop.lat, stop.lon]}
                    radius={stop.is_next || ends ? 7 : 5}
                    pathOptions={{
                      color: stop.passed ? '#8a8f98' : pathColor,
                      weight: 3,
                      fillColor: stop.is_next ? pathColor : '#ffffff',
                      fillOpacity: 1,
                    }}
                    eventHandlers={{ click: () => setParam({ estacio: stop.stop_id, tren: null }) }}
                  >
                    <Tooltip direction="top" offset={[0, -6]} permanent={stop.is_next || ends} className="stop-tip">
                      {stop.name} · {stop.expected && !stop.passed ? stop.expected : stop.scheduled}
                    </Tooltip>
                  </CircleMarker>
                )
              })}
            </>
          )}

          {!path &&
            visibleStations.map((st) => {
              const selected = st.stop_id === stationId
              return (
                <CircleMarker
                  key={st.stop_id}
                  center={[st.lat, st.lon]}
                  radius={selected ? 9 : 5.5}
                  pathOptions={{
                    color: selected ? '#c2410c' : '#16181d',
                    weight: selected ? 4 : 2,
                    fillColor: '#ffffff',
                    fillOpacity: 1,
                  }}
                  eventHandlers={{ click: () => chooseStation(st) }}
                >
                  <Tooltip direction="top" offset={[0, -6]} permanent={selected} className="stop-tip">
                    {st.name}
                  </Tooltip>
                </CircleMarker>
              )
            })}

          {shown.map((train) => {
            if (train.lat == null || train.lon == null) return null
            const badge = delayBadge(train.delay_s)
            const color = colorOf(train)
            const waits = isWaiting(train, now)
            const selected = focused?.trip_id === train.trip_id || pathTrip === train.trip_id
            return (
              <TrainMarker
                key={train.trip_id}
                lat={train.lat}
                lon={train.lon}
                zIndexOffset={selected ? 1000 : waits ? -500 : 0}
                icon={trainIcon(
                  train.route ?? '?',
                  color,
                  badge.minutes === null ? '?' : badge.text,
                  badge.tone,
                  train.heading ?? null,
                  selected,
                  zoom >= DETAIL_ZOOM,
                  waits,
                )}
                title={
                  waits
                    ? `${train.route} cap a ${train.headsign ?? '?'} · surt a les ${clockOf(train.departure_at)}`
                    : `${train.route} cap a ${train.headsign ?? '?'} · ${delaySentence(badge.minutes)}`
                }
                onRef={(marker) => {
                  if (marker) markers.current.set(train.trip_id, marker)
                  else markers.current.delete(train.trip_id)
                }}
              >
                <Popup>
                  <div className="train-popup">
                    <span className="train-popup__head">
                      <span className="line-chip" style={{ background: color, color: textOn(color) }}>
                        {train.route}
                      </span>
                      <span className="train-popup__dest">→ {train.headsign ?? 'Destinació desconeguda'}</span>
                    </span>
                    {waits ? (
                      <strong className="train-popup__delay">Encara no ha sortit · surt a les {clockOf(train.departure_at)}</strong>
                    ) : (
                      <strong className={`train-popup__delay train-popup__delay--${badge.tone}`}>{delaySentence(badge.minutes)}</strong>
                    )}
                    {train.next_stop_name && !waits && <span>{whereLabel(train)}</span>}
                    {train.updated_at && <span className="train-popup__age">Dada de Renfe {ageLabel(train.updated_at, now)}</span>}
                    {pathTrip !== train.trip_id && (
                      <button type="button" className="train-popup__path" onClick={() => openPath(train.trip_id)}>
                        Veure el trajecte al mapa
                      </button>
                    )}
                    <Link to={`/tren/${encodeURIComponent(train.trip_id)}`} className="train-popup__link">
                      Parades i reports del tren <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                </Popup>
              </TrainMarker>
            )
          })}
          <MapFocus
            line={route ? lineByRoute.get(route) : undefined}
            all={lines}
            target={focused}
            elsewhere={!!stationId || !!pathTrip}
          />
          <PathFocus path={path} follow={followPath} />
          {!pathTrip && <StationFocus station={selectedStation} />}
          <ZoomWatcher onZoom={setZoom} />
        </MapContainer>

        <ul className="mapa-legend" aria-label="Com es llegeix una etiqueta">
          <li className="mapa-legend__how">
            <span className="train-pin train-pin--static">
              <b style={{ background: '#F7A30D', color: textOn('#F7A30D') }}>
                <span dangerouslySetInnerHTML={{ __html: TRAIN_SVG }} />
                R4
              </b>
              <i className="train-pin__delay train-pin__delay--mid">+5</i>
            </span>
            = un tren de la R4 amb 5 min de retard
          </li>
          <li className="mapa-legend__how">
            <span
              className="train-marker train-marker--static"
              style={{ ['--line' as string]: '#F7A30D' }}
              aria-hidden="true"
              dangerouslySetInnerHTML={{
                __html:
                  '<span class="train-dir" style="transform:rotate(45deg)"></span>' +
                  `<span class="train-dot train-dot--mid" style="background:#F7A30D;color:${textOn('#F7A30D')}">${TRAIN_SVG}</span>`,
              }}
            />
            De lluny: dins, el color de la línia; l'anell, el retard; la fletxa, cap on va. Fa un pols quan es mou
          </li>
          <li className="mapa-legend__how">
            <i className="legend-station" aria-hidden="true" /> Estació (apropa't): toca-la per veure'n els propers trens
          </li>
          <li>
            <i className="legend-dot legend-dot--ok" /> Menys de 3 min
          </li>
          <li>
            <i className="legend-dot legend-dot--mid" /> De 3 a 9 min
          </li>
          <li>
            <i className="legend-dot legend-dot--high" /> 10 min o més
          </li>
          <li className="mapa-legend__live">
            <Radio size={13} aria-hidden="true" /> Dades obertes de Renfe
          </li>
        </ul>
      </div>
    </main>
  )
}

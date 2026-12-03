import 'leaflet/dist/leaflet.css'
import '../styles/mapa.css'

import { useQuery } from '@tanstack/react-query'
import L from 'leaflet'
import { ArrowRight, Radio, X } from 'lucide-react'
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, Marker, type MarkerProps, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { Link, useSearchParams } from 'react-router'

import {
  ageLabel,
  delayBadge,
  getMapLines,
  getMapTrains,
  lineSummaries,
  textOn,
  type DelayTone,
  type MapLine,
  type TrainState,
  whereLabel,
} from '../api/directe'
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
): L.DivIcon {
  // La fletxa es guarda de 10 en 10 graus: prou precís i no es creen centenars d'icones
  const deg = heading === null ? null : Math.round(heading / 10) * 10
  const key = [route, color, delay, tone, deg, selected, detailed].join('|')
  let icon = icons.get(key)
  if (!icon) {
    const ink = textOn(color)
    icon = detailed || selected
      ? L.divIcon({
          className: 'train-pin-wrap',
          html:
            `<span class="train-pin${selected ? ' train-pin--selected' : ''}">` +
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
            `<span class="train-marker" style="--line:${color}">` +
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
function MapFocus({ line, all, target }: { line?: MapLine; all: MapLine[]; target: TrainState | null }) {
  const map = useMap()
  useEffect(() => {
    const points = (line ? [line] : all).flatMap((l) => l.paths.flat())
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [24, 24] })
  }, [line, all, map])
  useEffect(() => {
    if (target?.lat != null && target.lon != null) map.flyTo([target.lat, target.lon], Math.max(map.getZoom(), 12), { duration: 0.6 })
  }, [target, map])
  return null
}

// Pantalla 5 · Mapa en directe (Bloc 1 · RF-30, RF-31, RF-33)
export function MapaPage() {
  const connected = useMapLive()
  const [params, setParams] = useSearchParams()
  const route = params.get('linia')
  const [onlyLate, setOnlyLate] = useState(false)
  const [focused, setFocused] = useState<TrainState | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [zoom, setZoom] = useState(8)
  const markers = useRef(new Map<string, L.Marker>())

  // "fa 20 s" es va actualitzant sol
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000)
    return () => window.clearInterval(timer)
  }, [])

  const linesQuery = useQuery({ queryKey: ['map-lines'], queryFn: getMapLines, staleTime: 60 * 60 * 1000 })
  // El WebSocket manté la llista al dia; per si de cas, es torna a demanar sencera cada minut
  const trainsQuery = useQuery({ queryKey: MAP_TRAINS_KEY, queryFn: getMapTrains, refetchInterval: 60_000 })

  const lines = useMemo(() => linesQuery.data ?? [], [linesQuery.data])
  const lineByRoute = useMemo(() => new Map(lines.map((l) => [l.route, l])), [lines])
  const allTrains = useMemo(() => trainsQuery.data ?? [], [trainsQuery.data])
  const summaries = useMemo(() => lineSummaries(allTrains), [allTrains])
  const summary = summaries.find((s) => s.route === route)

  const shown = allTrains
    .filter((t) => !route || t.route === route)
    .filter((t) => !onlyLate || (delayBadge(t.delay_s).minutes ?? 0) >= 3)
  const list = [...shown].sort((a, b) => (b.delay_s ?? 0) - (a.delay_s ?? 0))

  const colorOf = (t: TrainState) => t.route_color ?? lineByRoute.get(t.route ?? '')?.color ?? '#16181d'
  const chooseLine = (next: string | null) => {
    setFocused(null)
    setParams(next ? { linia: next } : {}, { replace: true })
  }
  const focusTrain = (train: TrainState) => {
    setFocused(train)
    window.setTimeout(() => markers.current.get(train.trip_id)?.openPopup(), 650) // quan acaba el vol
  }

  // Línies ordenades com al rètol de Renfe: R1, R2, R2N, R2S, R3... (les que no tenen trens també)
  const routes = [...new Set([...lines.map((l) => l.route), ...summaries.map((s) => s.route)])].sort((a, b) =>
    a.localeCompare(b, 'ca', { numeric: true }),
  )

  return (
    <main className="mapa">
      <section className="mapa__panel" aria-label="Línies i trens">
        <header className="mapa__head">
          <h1 className="title">Mapa en directe</h1>
          <p className="mapa__status">
            <span className={`mapa-live ${connected ? 'mapa-live--on' : ''}`} aria-hidden="true" />
            {trainsQuery.isPending
              ? 'Carregant els trens…'
              : `${allTrains.length} trens circulant · ${connected ? 'en directe' : 'reconnectant…'}`}
          </p>
          <p className="mapa__help">
            Cada <b>símbol de tren</b> és un tren que circula ara: <b>la seva línia</b>, <b>els minuts de retard</b> que
            diu Renfe i una <b>fletxa cap on va</b>. Quan Renfe en dona la posició nova, el tren avança i fa un pols.
            Toca'n un de la llista per trobar-lo al mapa.
          </p>
        </header>

        {trainsQuery.isError && <p className="form-error">No s'han pogut carregar els trens. Es tornarà a provar sol.</p>}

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
        </div>

        {route && (
          <div className="line-summary" style={{ ['--line' as string]: lineByRoute.get(route)?.color ?? '#16181d' }}>
            <div>
              <p className="line-summary__name">
                <span className="line-chip" style={{ background: lineByRoute.get(route)?.color, color: textOn(lineByRoute.get(route)?.color) }}>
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
              return (
                <li key={train.trip_id}>
                  <button
                    type="button"
                    className={`train-row ${focused?.trip_id === train.trip_id ? 'train-row--active' : ''}`}
                    onClick={() => focusTrain(train)}
                  >
                    <span className="line-chip" style={{ background: color, color: textOn(color) }}>
                      {train.route}
                    </span>
                    <span className="train-row__text">
                      <span className="train-row__dest">
                        <ArrowRight size={13} aria-hidden="true" /> {train.headsign ?? 'Destinació desconeguda'}
                      </span>
                      <span className="train-row__next">{whereLabel(train)}</span>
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
            line.paths.map((path, i) => {
              const dimmed = route !== null && line.route !== route
              return (
                <Polyline
                  key={`${line.route}-${i}-${dimmed}`}
                  positions={path}
                  pathOptions={{ color: line.color, weight: dimmed ? 2 : route ? 6 : 3.5, opacity: dimmed ? 0.15 : 0.85 }}
                />
              )
            }),
          )}
          {shown.map((train) => {
            if (train.lat == null || train.lon == null) return null
            const badge = delayBadge(train.delay_s)
            const color = colorOf(train)
            return (
              <TrainMarker
                key={train.trip_id}
                lat={train.lat}
                lon={train.lon}
                zIndexOffset={focused?.trip_id === train.trip_id ? 1000 : 0}
                icon={trainIcon(
                  train.route ?? '?',
                  color,
                  badge.minutes === null ? '?' : badge.text,
                  badge.tone,
                  train.heading ?? null,
                  focused?.trip_id === train.trip_id,
                  zoom >= DETAIL_ZOOM,
                )}
                title={`${train.route} cap a ${train.headsign ?? '?'} · ${delaySentence(badge.minutes)}`}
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
                    <strong className={`train-popup__delay train-popup__delay--${badge.tone}`}>{delaySentence(badge.minutes)}</strong>
                    {train.next_stop_name && <span>{whereLabel(train)}</span>}
                    {train.updated_at && <span className="train-popup__age">Dada de Renfe {ageLabel(train.updated_at, now)}</span>}
                    <Link to={`/tren/${encodeURIComponent(train.trip_id)}`} className="train-popup__link">
                      Parades i reports del tren <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                </Popup>
              </TrainMarker>
            )
          })}
          <MapFocus line={route ? lineByRoute.get(route) : undefined} all={lines} target={focused} />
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

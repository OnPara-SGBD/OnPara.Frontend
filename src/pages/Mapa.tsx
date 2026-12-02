import 'leaflet/dist/leaflet.css'
import '../styles/mapa.css'

import { useQuery } from '@tanstack/react-query'
import L from 'leaflet'
import { useEffect, useMemo, useState } from 'react'
import { MapContainer, Marker, Polyline, Popup, TileLayer } from 'react-leaflet'
import { Link } from 'react-router'

import { ageLabel, delayBadge, getMapLines, getMapTrains, type DelayTone, type MapLine, type TrainState } from '../api/directe'
import { MAP_TRAINS_KEY, useMapLive } from '../hooks/useMapLive'

const CATALUNYA: [number, number] = [41.7, 1.9]

// Una icona per a cada combinació de minuts i color: Leaflet no les ha de tornar a crear
const icons = new Map<string, L.DivIcon>()
function trainIcon(text: string, tone: DelayTone): L.DivIcon {
  const key = `${text}|${tone}`
  let icon = icons.get(key)
  if (!icon) {
    icon = L.divIcon({
      className: 'train-pin-wrap',
      html: `<span class="train-pin train-pin--${tone}">${text}</span>`,
      iconSize: [36, 22],
      iconAnchor: [18, 11],
      popupAnchor: [0, -12],
    })
    icons.set(key, icon)
  }
  return icon
}

function TrainMarker({ train, line, now }: { train: TrainState; line?: MapLine; now: number }) {
  const badge = delayBadge(train.delay_s)
  if (train.lat == null || train.lon == null) return null // null o undefined: sense posició
  return (
    <Marker
      position={[train.lat, train.lon]}
      icon={trainIcon(badge.text, badge.tone)}
      title={`${train.route ?? ''} · ${badge.minutes === null ? 'sense dada de retard' : `${badge.text} min`}`}
    >
      <Popup>
        <div className="train-popup">
          <span className="train-popup__line" style={{ background: line?.color, color: line?.text_color }}>
            {train.route}
          </span>
          <strong className="train-popup__delay">
            {badge.minutes === null ? 'Sense dada de retard' : badge.minutes > 0 ? `+${badge.minutes} min de retard` : badge.minutes < 0 ? `${badge.text} min (avançat)` : 'Puntual'}
          </strong>
          {train.next_stop_name && <span>Propera parada: {train.next_stop_name}</span>}
          {train.updated_at && <span className="train-popup__age">Actualitzat {ageLabel(train.updated_at, now)}</span>}
          <Link to={`/tren/${encodeURIComponent(train.trip_id)}`} className="train-popup__link">
            Veure el tren
          </Link>
        </div>
      </Popup>
    </Marker>
  )
}

// Pantalla 5 · Mapa en directe (Bloc 1 · RF-30, RF-31)
export function MapaPage() {
  const connected = useMapLive()
  const [now, setNow] = useState(() => Date.now())

  // "fa 20 s" es va actualitzant sol
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000)
    return () => window.clearInterval(timer)
  }, [])

  const linesQuery = useQuery({ queryKey: ['map-lines'], queryFn: getMapLines, staleTime: 60 * 60 * 1000 })
  // El WebSocket manté la llista al dia; per si de cas, es torna a demanar sencera cada minut
  const trainsQuery = useQuery({ queryKey: MAP_TRAINS_KEY, queryFn: getMapTrains, refetchInterval: 60_000 })

  const linesByRoute = useMemo(
    () => new Map((linesQuery.data ?? []).map((line) => [line.route, line])),
    [linesQuery.data],
  )
  const trains = trainsQuery.data ?? []

  return (
    <main className="page mapa-page">
      <header className="mapa-header">
        <h1 className="title">Mapa</h1>
        <p className="subtitle">
          <span className={`mapa-live ${connected ? 'mapa-live--on' : ''}`} aria-hidden="true" />
          {trainsQuery.isPending
            ? 'Carregant els trens…'
            : `${trains.length} trens circulant · ${connected ? 'en directe' : 'reconnectant…'}`}
        </p>
      </header>

      {trainsQuery.isError && (
        <p className="alert-error">No s'han pogut carregar els trens. Es tornarà a provar sol.</p>
      )}

      <MapContainer center={CATALUNYA} zoom={8} className="map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Dades: <a href="https://data.renfe.com">Renfe</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {(linesQuery.data ?? []).map((line) =>
          line.paths.map((path, i) => (
            <Polyline
              key={`${line.route}-${i}`}
              positions={path}
              pathOptions={{ color: line.color, weight: 3, opacity: 0.75 }}
            />
          )),
        )}
        {trains.map((train) => (
          <TrainMarker key={train.trip_id} train={train} line={linesByRoute.get(train.route ?? '')} now={now} />
        ))}
      </MapContainer>

      <ul className="mapa-legend" aria-label="Llegenda del retard">
        <li><span className="train-pin train-pin--ok">0</span> Puntual (menys de 3 min)</li>
        <li><span className="train-pin train-pin--mid">+5</span> De 3 a 9 min</li>
        <li><span className="train-pin train-pin--high">+12</span> 10 min o més</li>
      </ul>
    </main>
  )
}

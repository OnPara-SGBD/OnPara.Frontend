// Bloc 1 · Mapa: el buscador. Una sola casella per a estacions, línies i trens.
//
// Es busca dins les dades que el mapa ja té (estacions, línies i trens en directe): no fa cap
// petició nova i respon a cada lletra. Ignora accents i majúscules ("girona" troba "Girona",
// "macanet" troba "Maçanet"). Un tren es troba per la línia, la destinació, la propera parada
// o el número de Renfe (5136J15816R11 -> "15816").
import { MapPin, Search, TrainFront, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'

import { normalize, textOn, trainMatches, trainNumber, type MapStation, type TrainState } from '../api/directe'

type Result =
  | { kind: 'station'; key: string; station: MapStation }
  | { kind: 'line'; key: string; route: string }
  | { kind: 'train'; key: string; train: TrainState }

const MAX_STATIONS = 5
const MAX_TRAINS = 5

export function MapSearch({
  value,
  onChange,
  stations,
  trains,
  routes,
  lineColor,
  onStation,
  onLine,
  onTrain,
}: {
  value: string
  onChange: (text: string) => void
  stations: MapStation[]
  trains: TrainState[]
  routes: string[]
  lineColor: (route: string) => string
  onStation: (station: MapStation) => void
  onLine: (route: string) => void
  onTrain: (train: TrainState) => void
}) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const q = normalize(value)

  const results = useMemo<Result[]>(() => {
    if (!q) return []
    const lines = routes.filter((r) => normalize(r) === q || (q.length >= 2 && normalize(r).startsWith(q)))
    // Estacions: primer les que comencen pel text, després les que el contenen
    const st = stations
      .map((station) => ({ station, at: normalize(station.name).indexOf(q) }))
      .filter((x) => x.at >= 0)
      .sort((a, b) => Number(a.at > 0) - Number(b.at > 0) || a.station.name.localeCompare(b.station.name, 'ca'))
      .slice(0, MAX_STATIONS)
    const tr = trains.filter((t) => trainMatches(t, q)).slice(0, MAX_TRAINS)
    return [
      ...lines.map((route): Result => ({ kind: 'line', key: `l-${route}`, route })),
      ...st.map(({ station }): Result => ({ kind: 'station', key: `s-${station.stop_id}`, station })),
      ...tr.map((train): Result => ({ kind: 'train', key: `t-${train.trip_id}`, train })),
    ]
  }, [q, routes, stations, trains])

  const choose = (result: Result) => {
    setOpen(false)
    if (result.kind === 'station') {
      onStation(result.station)
      onChange('')
    } else if (result.kind === 'line') {
      onLine(result.route)
      onChange('')
    } else {
      onTrain(result.train)
    }
  }

  const showList = open && q.length > 0

  return (
    <div className="map-search">
      <label className="map-search__box">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          aria-label="Buscar al mapa: estació, línia, destinació o número de tren"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
          placeholder="Estació, línia, destinació o núm. de tren"
          value={value}
          onChange={(e) => {
            onChange(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((i) => Math.min(i + 1, results.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((i) => Math.max(i - 1, 0))
            } else if (e.key === 'Enter' && results[active]) {
              e.preventDefault()
              choose(results[active])
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
        />
        {value && (
          <button type="button" className="map-search__clear" aria-label="Esborrar la cerca" onClick={() => onChange('')}>
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </label>

      {showList && (
        <ul className="map-search__list" id={listId} role="listbox" aria-label="Resultats">
          {results.length === 0 && <li className="map-search__empty">Cap estació, línia ni tren amb «{value}».</li>}
          {results.map((result, i) => (
            <li
              key={result.key}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`map-search__item ${i === active ? 'map-search__item--active' : ''}`}
              onMouseDown={(e) => e.preventDefault()} // que el blur no tanqui la llista abans del clic
              onClick={() => choose(result)}
              onMouseEnter={() => setActive(i)}
            >
              {result.kind === 'station' && (
                <>
                  <MapPin size={16} aria-hidden="true" className="map-search__icon" />
                  <span className="map-search__text">
                    <b>{result.station.name}</b>
                    <small>Estació · propers trens</small>
                  </span>
                  <span className="map-search__lines">
                    {result.station.lines.slice(0, 3).map((line) => (
                      <span key={line} className="line-chip line-chip--small" style={{ background: lineColor(line), color: textOn(lineColor(line)) }}>
                        {line}
                      </span>
                    ))}
                  </span>
                </>
              )}
              {result.kind === 'line' && (
                <>
                  <span className="line-chip" style={{ background: lineColor(result.route), color: textOn(lineColor(result.route)) }}>
                    {result.route}
                  </span>
                  <span className="map-search__text">
                    <b>Línia {result.route}</b>
                    <small>Veure només aquesta línia</small>
                  </span>
                </>
              )}
              {result.kind === 'train' && (
                <>
                  <TrainFront size={16} aria-hidden="true" className="map-search__icon" />
                  <span className="map-search__text">
                    <b>
                      {result.train.route} → {result.train.headsign ?? '?'}
                    </b>
                    <small>
                      Tren {trainNumber(result.train.trip_id) ?? result.train.trip_id}
                      {result.train.next_stop_name ? ` · propera: ${result.train.next_stop_name}` : ''}
                    </small>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

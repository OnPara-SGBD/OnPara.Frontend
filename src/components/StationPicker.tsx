import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { LocateFixed, MapPin, TrendingUp } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { nearStations, popularStations, searchStations, type StationNear, type StationRef } from '../api/trajectes'

/** Espera que l'usuari pari d'escriure abans de buscar, per no fer una crida per tecla. */
function useDebounced<T>(value: T, ms = 200): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), ms)
    return () => window.clearTimeout(timer)
  }, [value, ms])
  return debounced
}

/** "Barcelona-Sants" i "barcelona sants" compten com el mateix nom. */
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase()

/** 263 -> "263 m"; 5071 -> "5,1 km". */
const formatDistance = (meters: number) =>
  meters < 1000 ? `${meters} m` : `${(meters / 1000).toLocaleString('ca', { maximumFractionDigits: 1 })} km`

type Props = {
  label: string
  value: StationRef | null
  onChange: (station: StationRef | null) => void
  placeholder?: string
}

/**
 * Bloc 2 · Camp d'estació amb suggeriments (RF-04). Mentre escrius, busca a GET /stations,
 * que fa servir Redis Search i tolera errors: "gerona", "Barna Sants", "macanet".
 * Sense text, ofereix les estacions a prop (GPS + geodistance de Redis Search) i les més buscades.
 */
export function StationPicker({ label, value, onChange, placeholder }: Props) {
  const id = useId()
  const [text, setText] = useState(value?.name ?? '')
  const [open, setOpen] = useState(false)
  const query = useDebounced(text.trim())

  // Si el valor canvia des de fora (botó d'intercanviar), el text el segueix.
  // Quan es buida (perquè l'usuari torna a escriure) no es toca el que escriu.
  const [lastStopId, setLastStopId] = useState(value?.stop_id)
  if (value?.stop_id !== lastStopId) {
    setLastStopId(value?.stop_id)
    if (value) setText(value.name)
  }

  const { data: stations = [], isFetching } = useQuery({
    queryKey: ['stations', query],
    queryFn: () => searchStations(query),
    enabled: open && query.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  })

  // Sense text: estacions a prop (amb el GPS, només si l'usuari ho demana) i les més buscades
  const showSuggestions = open && query.length < 2
  const { data: popular = [] } = useQuery({
    queryKey: ['stations-popular'],
    queryFn: popularStations,
    enabled: showSuggestions,
    staleTime: 5 * 60_000,
  })
  const [near, setNear] = useState<StationNear[] | null>(null)
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setGeoError('Aquest navegador no pot saber on ets.')
      return
    }
    setLocating(true)
    setGeoError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        nearStations(position.coords.latitude, position.coords.longitude)
          .then((stations) => {
            setNear(stations)
            if (stations.length === 0) setGeoError('No hi ha cap estació a menys de 15 km.')
          })
          .catch(() => setGeoError('No s’han pogut buscar les estacions.'))
          .finally(() => setLocating(false))
      },
      () => {
        setLocating(false)
        setGeoError('No has donat permís per saber on ets.')
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 },
    )
  }

  const choose = (station: StationRef) => {
    onChange({ stop_id: station.stop_id, name: station.name })
    setText(station.name)
    setOpen(false)
  }

  const showList = open && query.length >= 2

  return (
    <div className="field station-picker">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="input"
        value={text}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        onChange={(event) => {
          setText(event.target.value)
          setOpen(true)
          if (value) onChange(null)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          // Si ha escrit el nom sencer però no l'ha triat de la llista, el triem nosaltres
          if (!value) {
            const exact = stations.find((station) => normalize(station.name) === normalize(text))
            if (exact) choose(exact)
          }
          window.setTimeout(() => setOpen(false), 150)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && stations[0]) {
            event.preventDefault()
            choose(stations[0])
          }
        }}
      />
      {!value && !open && text.trim() !== '' && (
        <p className="field__hint station-picker__hint">Tria una estació de la llista</p>
      )}
      {showSuggestions && (
        <ul id={`${id}-list`} className="station-list" role="listbox">
          <li>
            <button
              type="button"
              className="station-list__locate"
              onMouseDown={(event) => event.preventDefault()}
              onClick={locate}
              disabled={locating}
            >
              <LocateFixed size={16} aria-hidden="true" />
              <span className="station-list__name">{locating ? 'Buscant on ets…' : 'Estacions a prop meu'}</span>
            </button>
          </li>
          {geoError && <li className="station-list__empty">{geoError}</li>}
          {near?.map((station) => (
            <li key={`near-${station.stop_id}`} role="option" aria-selected={value?.stop_id === station.stop_id}>
              <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => choose(station)}>
                <MapPin size={16} aria-hidden="true" />
                <span className="station-list__name">{station.name}</span>
                <span className="station-list__lines mono">{formatDistance(station.distance_m)}</span>
              </button>
            </li>
          ))}
          {popular.length > 0 && <li className="station-list__heading">Més buscades</li>}
          {popular.map((station) => (
            <li key={`pop-${station.stop_id}`} role="option" aria-selected={value?.stop_id === station.stop_id}>
              <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => choose(station)}>
                <TrendingUp size={16} aria-hidden="true" />
                <span className="station-list__name">{station.name}</span>
                {station.stop_id.startsWith('demo-') && <span className="station-list__demo">trens de prova</span>}
                <span className="station-list__lines mono">{station.lines.slice(0, 4).join(' ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {showList && (
        <ul id={`${id}-list`} className="station-list" role="listbox">
          {stations.length === 0 && !isFetching && <li className="station-list__empty">Cap estació amb aquest nom</li>}
          {stations.map((station) => (
            <li key={station.stop_id} role="option" aria-selected={value?.stop_id === station.stop_id}>
              <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => choose(station)}>
                <MapPin size={16} aria-hidden="true" />
                <span className="station-list__name">{station.name}</span>
                {station.stop_id.startsWith('demo-') && <span className="station-list__demo">trens de prova</span>}
                <span className="station-list__lines mono">{station.lines.slice(0, 4).join(' ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

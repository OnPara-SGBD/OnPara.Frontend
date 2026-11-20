import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { MapPin } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { searchStations, type StationRef } from '../api/trajectes'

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

type Props = {
  label: string
  value: StationRef | null
  onChange: (station: StationRef | null) => void
  placeholder?: string
}

/**
 * Bloc 2 · Camp d'estació amb suggeriments (RF-04). Mentre escrius, busca a GET /stations,
 * que fa servir Redis Search i tolera errors: "gerona", "Barna Sants", "macanet".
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
      {showList && (
        <ul id={`${id}-list`} className="station-list" role="listbox">
          {stations.length === 0 && !isFetching && <li className="station-list__empty">Cap estació amb aquest nom</li>}
          {stations.map((station) => (
            <li key={station.stop_id} role="option" aria-selected={value?.stop_id === station.stop_id}>
              <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => choose(station)}>
                <MapPin size={16} aria-hidden="true" />
                <span className="station-list__name">{station.name}</span>
                {station.stop_id.startsWith('demo-') && <span className="station-list__demo">prova</span>}
                <span className="station-list__lines mono">{station.lines.slice(0, 4).join(' ')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

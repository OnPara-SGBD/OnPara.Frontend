// Bloc 1 · El mapa en directe (RF-30).
//
//   const connected = useMapLive()
//
// Obre el WebSocket /ws/map. L'API hi reenvia el canal trains:all de Redis: el worker "live"
// hi publica un tren cada vegada que canvia (retard, parada, posició o estat). Cada missatge
// actualitza aquell tren a la llista ['map-trains'] de React Query, sense tornar a demanar-la.
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { mapSocketUrl, trainFromLive, type TrainState } from '../api/directe'

export const MAP_TRAINS_KEY = ['map-trains']

export function useMapLive(): boolean {
  const queryClient = useQueryClient()
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    let closed = false
    let socket: WebSocket | null = null
    let retryTimer: number | undefined

    const connect = () => {
      socket = new WebSocket(mapSocketUrl())
      socket.onopen = () => {
        if (!closed) setConnected(true)
      }
      socket.onmessage = (msg) => {
        let train: TrainState | null = null
        try {
          const event = JSON.parse(String(msg.data)) as { type?: string; train?: Record<string, string> }
          if (event.type === 'estat' && event.train) train = trainFromLive(event.train)
        } catch {
          return // missatge que no és JSON
        }
        if (!train) return
        const updated = train
        queryClient.setQueryData<TrainState[]>(MAP_TRAINS_KEY, (old) => {
          const previous = old?.find((t) => t.trip_id === updated.trip_id)
          const others = (old ?? []).filter((t) => t.trip_id !== updated.trip_id)
          // Un tren cancel·lat o que ja ha acabat surt del mapa, com a trains:geo
          if (updated.status === 'cancellat' || updated.status === 'finalitzat') return others
          if (updated.lat == null || updated.lon == null) return old ?? []
          // La destinació i el color són de l'horari, no del directe: es conserven els que ja hi havia.
          // La direcció també, si aquesta volta no n'ha portat cap (tren aturat a l'estació).
          return [
            ...others,
            {
              ...updated,
              headsign: previous?.headsign ?? null,
              route_color: previous?.route_color ?? null,
              heading: updated.heading ?? previous?.heading ?? null,
              departure_at: previous?.departure_at ?? null,
            },
          ]
        })
      }
      socket.onclose = () => {
        if (closed) return
        setConnected(false)
        retryTimer = window.setTimeout(connect, 3000) // es torna a connectar sol
      }
      socket.onerror = () => socket?.close()
    }

    connect()
    return () => {
      closed = true
      setConnected(false)
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      socket?.close()
    }
  }, [queryClient])

  return connected
}

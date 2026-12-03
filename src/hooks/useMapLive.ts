// Bloc 1 · El mapa en directe (RF-30).
//
//   const connected = useMapLive()
//
// Obre el WebSocket /ws/map. L'API hi reenvia el canal trains:all de Redis: el worker "live"
// hi publica un tren cada vegada que canvia (retard, parada, posició o estat). Cada missatge
// actualitza aquell tren a la llista ['map-trains'] de React Query, sense tornar a demanar-la.
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { getMapTrains, mapSocketUrl, trainFromLive, type TrainState } from '../api/directe'

export const MAP_TRAINS_KEY = ['map-trains']

/**
 * La consulta dels trens del mapa, la mateixa per al mapa i per a "Ara a Rodalies" de l'Inici
 * (comparteixen la memòria de React Query). Sense age_s, que canvia a cada petició: així React
 * Query reaprofita els trens que no han canviat i el mapa no els torna a dibuixar.
 */
export const mapTrainsQuery = {
  queryKey: MAP_TRAINS_KEY,
  queryFn: async (): Promise<TrainState[]> => (await getMapTrains()).map((t) => ({ ...t, age_s: null })),
  refetchInterval: 60_000,
}

// Renfe dona les dades de tots els trens alhora cada 20-30 s: el worker en publica un centenar
// de missatges en un instant. Si cadascun redibuixés el mapa, serien cent redibuixos seguits i el
// mapa s'encallaria. Es van guardant i s'apliquen tots junts com a molt cada 400 ms.
const FLUSH_MS = 400

export function useMapLive(): boolean {
  const queryClient = useQueryClient()
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    let closed = false
    let socket: WebSocket | null = null
    let retryTimer: number | undefined
    let flushTimer: number | undefined
    const pending = new Map<string, TrainState>()

    const flush = () => {
      flushTimer = undefined
      if (pending.size === 0) return
      const updates = [...pending.values()]
      pending.clear()
      queryClient.setQueryData<TrainState[]>(MAP_TRAINS_KEY, (old) => {
        // Els trens que no canvien conserven el mateix objecte: així el mapa només redibuixa els que sí
        const byId = new Map((old ?? []).map((t) => [t.trip_id, t]))
        for (const updated of updates) {
          const previous = byId.get(updated.trip_id)
          // Un tren cancel·lat o que ja ha acabat surt del mapa, com a trains:geo
          if (updated.status === 'cancellat' || updated.status === 'finalitzat') {
            byId.delete(updated.trip_id)
            continue
          }
          if (updated.lat == null || updated.lon == null) continue
          // La destinació, el color i l'hora de sortida són de l'horari, no del directe: es conserven.
          // La direcció també, si aquesta volta no n'ha portat cap (tren aturat a l'estació).
          byId.set(updated.trip_id, {
            ...updated,
            headsign: previous?.headsign ?? null,
            route_color: previous?.route_color ?? null,
            departure_at: previous?.departure_at ?? null,
            heading: updated.heading ?? previous?.heading ?? null,
          })
        }
        return [...byId.values()]
      })
    }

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
        pending.set(train.trip_id, train)
        if (flushTimer === undefined) flushTimer = window.setTimeout(flush, FLUSH_MS)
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
      if (flushTimer !== undefined) window.clearTimeout(flushTimer)
      socket?.close()
    }
  }, [queryClient])

  return connected
}

import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

/**
 * Bloc 3 · Subscriu la pantalla al WebSocket /ws/trips/{tripId} (RF-34).
 * Quan arriba un canvi (estat, report, vots o riders), refresca les dades del tren al moment.
 */
export function useTrainLive(tripId: string | undefined): boolean {
  const queryClient = useQueryClient()
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!tripId) return

    let closed = false
    let socket: WebSocket | null = null
    let retryTimer: number | undefined

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const url = `${protocol}//${window.location.host}/ws/trips/${encodeURIComponent(tripId)}`
      socket = new WebSocket(url)

      socket.onopen = () => {
        if (!closed) setConnected(true)
      }

      socket.onmessage = () => {
        void queryClient.invalidateQueries({ queryKey: ['train-stops', tripId] })
        void queryClient.invalidateQueries({ queryKey: ['trip-reports', tripId] })
      }

      socket.onclose = () => {
        if (closed) return
        setConnected(false)
        retryTimer = window.setTimeout(connect, 3000)
      }

      socket.onerror = () => {
        socket?.close()
      }
    }

    connect()

    return () => {
      closed = true
      setConnected(false)
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      socket?.close()
    }
  }, [tripId, queryClient])

  return connected
}

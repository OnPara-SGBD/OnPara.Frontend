// WebSocket per rebre canvis del tren en directe

import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

export type LiveEvent = {
  type?: string
  train?: Record<string, string>
  report?: Record<string, string>
  riders?: number
  report_id?: number
  status?: string
  text?: string
}

export function useTrainLive(
  tripId: string | undefined,
  onEvent?: (event: LiveEvent) => void,
): boolean {
  const queryClient = useQueryClient()
  const [connected, setConnected] = useState(false)
  const onEventRef = useRef(onEvent)

  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])

  useEffect(() => {
    if (!tripId) return

    const abort = new AbortController()
    let socket: WebSocket | null = null
    let retryTimer: number | undefined

    const connect = () => {
      if (abort.signal.aborted) return
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const url = `${protocol}//${window.location.host}/ws/trips/${encodeURIComponent(tripId)}`
      socket = new WebSocket(url)

      socket.onopen = () => {
        if (!abort.signal.aborted) setConnected(true)
      }

      socket.onmessage = (msg) => {
        void queryClient.invalidateQueries({ queryKey: ['train-stops', tripId] })
        void queryClient.invalidateQueries({ queryKey: ['trip-reports', tripId] })
        void queryClient.invalidateQueries({ queryKey: ['train-forecast', tripId] })
        try {
          const parsed = JSON.parse(String(msg.data)) as LiveEvent
          onEventRef.current?.(parsed)
        } catch {
          // missatge no JSON
        }
      }

      socket.onclose = () => {
        if (abort.signal.aborted) return
        setConnected(false)
        retryTimer = window.setTimeout(connect, 3000)
      }

      socket.onerror = () => {
        socket?.close()
      }
    }

    connect()

    return () => {
      abort.abort()
      setConnected(false)
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      socket?.close()
    }
  }, [tripId, queryClient])

  return connected
}

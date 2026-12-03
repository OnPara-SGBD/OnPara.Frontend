// Bloc 4 · Connexió a "Sota el capó" (WebSocket /ws/redis, administradors i compte de demo).
//
//   const monitor = useRedisMonitor((events) => { ... })   // onEvents: per animar el mapa
//   monitor.events, monitor.overview, monitor.compare(100000)
import { useCallback, useEffect, useRef, useState } from 'react'

import { getToken } from '../api/client'
import type { CompareResult, MonitorMessage, Overview, RedisEvent, Story } from '../api/monitor'

export type FeedEvent = RedisEvent & { id: number }

const MAX_FEED = 80
const MAX_STORIES = 40
const RETRY_MS = 2000

export function useRedisMonitor(onEvents?: (events: FeedEvent[]) => void) {
  const [status, setStatus] = useState<'connectant' | 'connectat' | 'tallat' | 'sense permís'>('connectant')
  const [events, setEvents] = useState<FeedEvent[]>([])
  const [stories, setStories] = useState<Story[]>([])
  const [overview, setOverview] = useState<Overview | null>(null)
  const [services, setServices] = useState<Record<string, string>>({})
  const [comparison, setComparison] = useState<CompareResult | null>(null)
  const [comparing, setComparing] = useState<number | null>(null)
  const [compareFailed, setCompareFailed] = useState(false)
  const [paused, setPaused] = useState(false)

  const socket = useRef<WebSocket | null>(null)
  const nextId = useRef(1)
  const pausedRef = useRef(paused)
  const handler = useRef(onEvents)

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])
  useEffect(() => {
    handler.current = onEvents
  }, [onEvents])

  useEffect(() => {
    const state = { stopped: false, retry: 0 }

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const token = encodeURIComponent(getToken() ?? '')
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/redis?token=${token}`)
      socket.current = ws
      setStatus('connectant')

      ws.onopen = () => setStatus('connectat')
      ws.onclose = (event) => {
        if (state.stopped) return
        if (event.code === 4401 || event.code === 4403) {
          setStatus('sense permís')
          return
        }
        setStatus('tallat')
        state.retry = window.setTimeout(connect, RETRY_MS)
      }
      ws.onmessage = (message) => {
        const data = JSON.parse(message.data as string) as MonitorMessage
        switch (data.type) {
          case 'hello':
            setServices(data.services)
            break
          case 'events': {
            const batch = data.events.map((e) => ({ ...e, id: nextId.current++ }))
            handler.current?.(batch)
            const newestFirst = [...batch].reverse()
            if (!pausedRef.current) setEvents((old) => [...newestFirst, ...old].slice(0, MAX_FEED))
            break
          }
          case 'stories': {
            const newestFirst = [...data.stories].reverse()
            if (!pausedRef.current) setStories((old) => [...newestFirst, ...old].slice(0, MAX_STORIES))
            break
          }
          case 'overview': {
            const { type: _type, ...rest } = data
            setOverview(rest)
            break
          }
          case 'compare_started':
            setComparing(data.size)
            setCompareFailed(false)
            break
          case 'compare': {
            const { type: _type, ...rest } = data
            setComparison(rest)
            setComparing(null)
            break
          }
          case 'compare_error':
            setComparing(null)
            setCompareFailed(true)
            break
        }
      }
    }

    connect()
    return () => {
      state.stopped = true
      window.clearTimeout(state.retry)
      socket.current?.close()
    }
  }, [])

  const compare = useCallback((size: number) => {
    socket.current?.send(JSON.stringify({ type: 'compare', size }))
  }, [])

  return {
    status,
    events,
    stories,
    overview,
    services,
    comparison,
    comparing,
    compareFailed,
    paused,
    setPaused,
    clear: () => {
      setEvents([])
      setStories([])
    },
    compare,
  }
}

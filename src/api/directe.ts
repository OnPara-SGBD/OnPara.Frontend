// Bloc 1 · Renfe en directe i mapa: crides a l'API d'aquest bloc.
//
// - GET /trains/{trip_id}: estat en directe d'un tren (Redis: train:{trip_id})
// - GET /map/trains: tots els trens que circulen, amb la posició (Redis: trains:geo)
// - GET /map/lines: recorreguts de les línies (PostgreSQL, amb memòria cau a Redis)
// - WebSocket /ws/map: cada canvi d'un tren, al moment (Redis Pub/Sub: trains:all)
import { request } from './client'
import type { components } from './types'

export type TrainState = components['schemas']['TrainOut']
export type MapLine = components['schemas']['MapLineOut']

export const getTrain = (tripId: string) => request<TrainState>(`/trains/${encodeURIComponent(tripId)}`)

export const getMapTrains = () => request<TrainState[]>('/map/trains')

export const getMapLines = () => request<MapLine[]>('/map/lines')

/** Adreça del WebSocket del mapa (passa pel proxy /ws de Vite). */
export function mapSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/map`
}

/**
 * Un missatge del WebSocket: {"type": "estat", "train": {...}} amb els camps de train:{trip_id}.
 * A Redis tot són textos ("780"), així que es converteixen al mateix format que GET /map/trains.
 */
export function trainFromLive(raw: Record<string, string>): TrainState | null {
  if (!raw.trip_id) return null
  const num = (value?: string) => (value === undefined || value === '' ? null : Number(value))
  const status = raw.status as TrainState['status']
  return {
    trip_id: raw.trip_id,
    route: raw.route || null,
    status: status ?? null,
    delay_s: num(raw.delay_s),
    next_stop_id: raw.next_stop_id || null,
    next_stop_name: raw.next_stop_name || null,
    lat: num(raw.lat),
    lon: num(raw.lon),
    updated_at: raw.updated_at || null,
    age_s: null,
  }
}

export type DelayTone = 'ok' | 'mid' | 'high'

/** Minuts de retard i color (RF-31: el número sempre, mai només el color). */
export function delayBadge(delaySec: number | null | undefined): { text: string; tone: DelayTone; minutes: number | null } {
  if (delaySec === null || delaySec === undefined) return { text: '?', tone: 'ok', minutes: null }
  const minutes = Math.round(delaySec / 60)
  const text = minutes > 0 ? `+${minutes}` : minutes < 0 ? `−${Math.abs(minutes)}` : '0'
  const tone: DelayTone = minutes >= 10 ? 'high' : minutes >= 3 ? 'mid' : 'ok'
  return { text, tone, minutes }
}

/** "fa 20 s", "fa 3 min" (RF-15) a partir de l'hora de la dada de Renfe. */
export function ageLabel(updatedAt: string | null | undefined, now = Date.now()): string | null {
  if (!updatedAt) return null
  const seconds = Math.max(0, Math.round((now - new Date(updatedAt).getTime()) / 1000))
  if (seconds < 60) return `fa ${seconds} s`
  const minutes = Math.floor(seconds / 60)
  return minutes < 60 ? `fa ${minutes} min` : `fa ${Math.floor(minutes / 60)} h`
}

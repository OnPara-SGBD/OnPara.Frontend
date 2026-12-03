// Bloc 1 · Renfe en directe i mapa: crides a l'API d'aquest bloc.
//
// - GET /trains/{trip_id}: estat en directe d'un tren (Redis: train:{trip_id})
// - GET /map/trains: tots els trens que circulen, amb la posició (Redis: trains:geo)
// - GET /map/lines: recorreguts de les línies (PostgreSQL, amb memòria cau a Redis)
// - WebSocket /ws/map: cada canvi d'un tren, al moment (Redis Pub/Sub: trains:all)
// - GET /map/stations: les estacions (Redis Search: idx:stations)
// - GET /map/stations/{id}/arrivals: els propers trens d'una estació (horari + train:{trip_id})
// - GET /map/trains/{id}/path: el trajecte d'un tren, amb les parades fetes i les que falten
import { request } from './client'
import type { components } from './types'

export type TrainState = components['schemas']['TrainOut']
export type MapLine = components['schemas']['MapLineOut']
export type MapStation = components['schemas']['MapStationOut']
export type StationArrivals = components['schemas']['StationArrivalsOut']
export type Arrival = components['schemas']['ArrivalOut']
export type TrainPath = components['schemas']['TrainPathOut']

export const getMapStations = () => request<MapStation[]>('/map/stations')

export const getStationArrivals = (stopId: string) =>
  request<StationArrivals>(`/map/stations/${encodeURIComponent(stopId)}/arrivals`)

export const getTrainPath = (tripId: string) => request<TrainPath>(`/map/trains/${encodeURIComponent(tripId)}/path`)

/**
 * Si el tren encara espera a l'origen. Renfe ja posa al mapa els trens fins a una hora abans
 * de sortir, aturats a la primera estació: no circulen encara.
 */
export function isWaiting(train: Pick<TrainState, 'departure_at'>, now = Date.now()): boolean {
  return !!train.departure_at && new Date(train.departure_at).getTime() > now
}

/** "19:18" d'una data ISO, en hora local. */
export function clockOf(iso: string | null | undefined): string | null {
  if (!iso) return null
  return new Date(iso).toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' })
}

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
    headsign: null, // no és a Redis: es manté la que ja es tenia (vegeu useMapLive)
    route_color: null,
    status: status ?? null,
    delay_s: num(raw.delay_s),
    next_stop_id: raw.next_stop_id || null,
    next_stop_name: raw.next_stop_name || null,
    lat: num(raw.lat),
    lon: num(raw.lon),
    heading: num(raw.heading),
    departure_at: null, // és de l'horari: es manté la que ja es tenia (vegeu useMapLive)
    stop_status: (raw.stop_status || null) as TrainState['stop_status'],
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

/**
 * Color del text que es llegeix bé sobre el color d'una línia: negre sobre els clars (R1 blau cel,
 * R2N groc) i blanc sobre els foscos. Fórmula de luminància relativa del W3C (WCAG 2).
 */
export function textOn(hex: string | null | undefined): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex ?? '')
  if (!match) return '#ffffff'
  const channel = (i: number) => {
    const c = parseInt(match[1].slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4)
  return luminance > 0.4 ? '#16181d' : '#ffffff'
}

/** To de la puntualitat d'un conjunt de trens: 80 % o més és bo, del 60 % al 79 %, regular. */
export function punctualityTone(percent: number): DelayTone {
  return percent >= 80 ? 'ok' : percent >= 60 ? 'mid' : 'high'
}

export type LineSummary ={ route: string; color: string; trains: number; late: number; worst: number }

/** Resum per línia: quants trens hi circulen, quants porten 3 min o més i el retard més gran. */
export function lineSummaries(trains: TrainState[]): LineSummary[] {
  const byRoute = new Map<string, LineSummary>()
  for (const train of trains) {
    if (!train.route) continue
    const line = byRoute.get(train.route) ?? { route: train.route, color: train.route_color ?? '#16181d', trains: 0, late: 0, worst: 0 }
    const minutes = delayBadge(train.delay_s).minutes ?? 0
    line.trains += 1
    if (minutes >= 3) line.late += 1
    line.worst = Math.max(line.worst, minutes)
    byRoute.set(train.route, line)
  }
  // Les que van pitjor primer
  return [...byRoute.values()].sort((a, b) => b.late - a.late || b.worst - a.worst || a.route.localeCompare(b.route))
}

/**
 * "Propera parada: Blanes" o "Aturat a l'estació · propera: Blanes".
 * stop_status és el current_status de Renfe; només "aturat" és fiable de veritat (mirant el feed,
 * els altres dos estats no distingeixen bé si el tren just surt o ja és a mig camí).
 */
export function whereLabel(train: Pick<TrainState, 'stop_status' | 'next_stop_name'>): string {
  const stop = train.next_stop_name
  if (train.stop_status === 'aturat') return stop ? `Aturat a l'estació · propera: ${stop}` : "Aturat a l'estació"
  return stop ? `Propera parada: ${stop}` : 'En ruta'
}

/** "fa 20 s", "fa 3 min" (RF-15) a partir de l'hora de la dada de Renfe. */
export function ageLabel(updatedAt: string | null | undefined, now = Date.now()): string | null {
  if (!updatedAt) return null
  const seconds = Math.max(0, Math.round((now - new Date(updatedAt).getTime()) / 1000))
  if (seconds < 60) return `fa ${seconds} s`
  const minutes = Math.floor(seconds / 60)
  return minutes < 60 ? `fa ${minutes} min` : `fa ${Math.floor(minutes / 60)} h`
}

// --- Buscador del mapa ------------------------------------------------------------

/** Sense accents ni majúscules: "Maçanet" -> "macanet". */
export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/·/g, '')
    .toLowerCase()
    .trim()
}

/** El número del tren que fa servir Renfe: 5136J15816R11 -> 15816. */
export function trainNumber(tripId: string): string | null {
  return /^\d{4}[A-Z](\d+)[A-Z]/.exec(tripId)?.[1] ?? null
}

/** Si un tren coincideix amb el text del buscador (ja normalitzat). */
export function trainMatches(train: TrainState, q: string): boolean {
  if (!q) return true
  return [train.route, train.headsign, train.next_stop_name, trainNumber(train.trip_id)]
    .filter(Boolean)
    .some((field) => normalize(String(field)).includes(q))
}


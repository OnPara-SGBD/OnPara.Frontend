// Bloc 2 · Horaris, trajectes i cartera: crides a l'API d'aquest bloc
// (cerca d'estacions, trens d'un trajecte, trajectes consultats i la cartera).
// Els tipus venen de ./types (regenerats amb: npm run gen:api).
import { ApiError, getToken, request } from './client'
import type { components } from './types'

export type Station = components['schemas']['StationOut']
export type StationRef = components['schemas']['StationRef']
export type Live = components['schemas']['LiveOut']
export type TripOption = components['schemas']['TripOptionOut']
export type RecentSearch = components['schemas']['RecentSearchOut']
export type Ticket = components['schemas']['TicketOut']
export type TicketIn = components['schemas']['TicketIn']

/** Estacions que s'assemblen al text, encara que estigui mal escrit (RF-04). Redis Search. */
export const searchStations = (q: string) => request<Station[]>(`/stations?q=${encodeURIComponent(q)}`)

export type StationNear = components['schemas']['StationNearOut']
export type StationPopular = components['schemas']['StationPopularOut']

/** Estacions a prop d'on ets, la més propera primer (Redis Search amb geodistance). */
export const nearStations = (lat: number, lon: number) =>
  request<StationNear[]>(`/stations/near?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`)

/** Les estacions que més busquen els usuaris (Sorted Set stations:popular). */
export const popularStations = () => request<StationPopular[]>('/stations/popular')

/**
 * Trens que fan el trajecte, amb el retard en directe (RF-05).
 * Sense dia ni hora: d'avui a partir d'ara. Amb dia ("2026-11-21") i/o hora ("18:00"): com al web de Renfe.
 */
export async function findTrips(from: string, to: string, day?: string, after?: string): Promise<TripsResult> {
  const params = new URLSearchParams({ from, to })
  if (day) params.set('date', day)
  if (after) params.set('after', after)
  const token = getToken()
  const res = await fetch(`/api/trips?${params.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) throw new ApiError(res.status, `Error ${res.status}`)
  // L'API diu d'on ha llegit l'horari i quant ha tardat: Server-Timing: horari;dur=0.39;desc="redis"
  const timing = /dur=([\d.]+)/.exec(res.headers.get('Server-Timing') ?? '')
  const source = res.headers.get('X-Horari-Font')
  return {
    trips: (await res.json()) as TripOption[],
    horari: source && timing ? { source: source as 'redis' | 'postgres', ms: Number(timing[1]) } : null,
  }
}

export type TripsResult = {
  trips: TripOption[]
  /** D'on ha sortit l'horari: de la memòria cau de Redis o de PostgreSQL, i quant ha tardat al servidor */
  horari: { source: 'redis' | 'postgres'; ms: number } | null
}

export type HorariBench = components['schemas']['HorariBenchOut']

/** La mateixa consulta de l'horari, 5 vegades a PostgreSQL i 5 a Redis: quant tarda cadascun. */
export function benchTrips(from: string, to: string, day?: string) {
  const params = new URLSearchParams({ from, to })
  if (day) params.set('date', day)
  return request<HorariBench>(`/trips/bench?${params.toString()}`)
}

/** El proper tren disponible a partir del dia i l'hora, fins a 14 dies endavant. null = no n'hi ha cap. */
export function findNextTrip(from: string, to: string, day?: string, after?: string) {
  const params = new URLSearchParams({ from, to })
  if (day) params.set('date', day)
  if (after) params.set('after', after)
  return request<TripOption | null>(`/trips/next?${params.toString()}`)
}

export type Transfer = components['schemas']['TransferOut']

/** Trajectes amb un transbord, per quan no hi ha cap tren directe. */
export function findTransfers(from: string, to: string, day?: string, after?: string) {
  const params = new URLSearchParams({ from, to })
  if (day) params.set('date', day)
  if (after) params.set('after', after)
  return request<Transfer[]>(`/trips/transfers?${params.toString()}`)
}

/** Els últims trajectes consultats sense guardar, amb el proper tren de cadascun (RF-10). */
export const getRecentSearches = () => request<RecentSearch[]>('/trips/recent')

/** La cartera: el tren d'avui, els propers i els anteriors amb el retard final (RF-06, RF-09). */
export const getTickets = () => request<Ticket[]>('/tickets')

/** Guarda un tren a la cartera (RF-06). 409 si ja hi és. */
export const addTicket = (body: TicketIn) =>
  request<Ticket>('/tickets', { method: 'POST', body: JSON.stringify(body) })

/**
 * On s'ha d'anar després de guardar un tren: a la cartera, amb el viatge nou destacat (?nou=id).
 * La cartera obre sola la pestanya on és (avui, propers dies o historial).
 * Si ja el tenies (409), el busca a la llista i el destaca igual (?ja=1).
 */
export async function walletAfterSave(body: TicketIn): Promise<string> {
  try {
    const ticket = await addTicket(body)
    // Ja tenies aquest mateix tren aquest dia amb un altre tram? La Cartera ho dirà (?tambe=id)
    const sameTrain = (await getTickets()).find(
      (t) => t.id !== ticket.id && t.trip_id === ticket.trip_id && t.service_date === ticket.service_date,
    )
    return sameTrain ? `/cartera?nou=${ticket.id}&tambe=${sameTrain.id}` : `/cartera?nou=${ticket.id}`
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 409)) throw error
    const existing = (await getTickets()).find(
      (t) =>
        t.trip_id === body.trip_id &&
        t.origin.stop_id === body.origin_stop_id &&
        t.destination.stop_id === body.destination_stop_id &&
        (!body.service_date || t.service_date === body.service_date),
    )
    return existing ? `/cartera?nou=${existing.id}&ja=1` : '/cartera'
  }
}

export type TicketScan = components['schemas']['TicketScanOut']

/** Llegeix una foto del bitllet amb OCR (RF-08): origen, destinació, dia i hora. Tot pot venir buit. */
export async function scanTicket(photo: File): Promise<TicketScan> {
  const token = getToken()
  const body = new FormData()
  body.append('photo', photo)
  // Sense Content-Type: el navegador hi posa el multipart amb el separador correcte
  const res = await fetch('/api/tickets/scan', {
    method: 'POST',
    body,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    const detail = await res
      .json()
      .then((b: { detail?: unknown }) => (typeof b.detail === 'string' ? b.detail : null))
      .catch(() => null)
    throw new ApiError(res.status, detail ?? `Error ${res.status}`)
  }
  return (await res.json()) as TicketScan
}

export type Habitual = components['schemas']['HabitualOut']
export type HabitualIn = components['schemas']['HabitualIn']
export type Avis = components['schemas']['AvisOut']

/** Els meus trajectes habituals (RF-07). */
export const getHabituals = () => request<Habitual[]>('/habituals')

/** Fer habitual un trajecte. 422 si cap dia triat surt un tren a aquella hora, 409 si ja el tens. */
export const addHabitual = (body: HabitualIn) =>
  request<Habitual>('/habituals', { method: 'POST', body: JSON.stringify(body) })

export type HabitualPatch = components['schemas']['HabitualPatch']

/** Canviar els dies o l'avís d'un habitual. 422 si cap dia triat surt un tren a aquella hora. */
export const updateHabitual = (id: number, body: HabitualPatch) =>
  request<Habitual>(`/habituals/${id}`, { method: 'PATCH', body: JSON.stringify(body) })

/** Deixar de fer-lo habitual (els bitllets que ja havia posat a la cartera s'hi queden). */
export async function deleteHabitual(id: number): Promise<void> {
  const token = getToken()
  const res = await fetch(`/api/habituals/${id}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) throw new ApiError(res.status, `Error ${res.status}`)
}

/** Els últims avisos abans de sortir (RF-07). Els nous arriben pel WebSocket /ws/avisos. */
export const getAvisos = () => request<Avis[]>('/avisos')

/** Adreça del WebSocket dels avisos. El token va a l'adreça: un WebSocket no pot portar capçaleres. */
export function avisosSocketUrl(token: string): string {
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws'
  return `${scheme}://${window.location.host}/ws/avisos?token=${encodeURIComponent(token)}`
}

/** Treu un trajecte de la cartera. L'API respon 204 sense cos, per això no fa servir request(). */
export async function deleteTicket(id: number): Promise<void> {
  const token = getToken()
  const res = await fetch(`/api/tickets/${id}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) throw new ApiError(res.status, `Error ${res.status}`)
}

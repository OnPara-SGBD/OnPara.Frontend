// Bloc 2 · Com es mostren els retards, les hores i els dies a l'Inici, la Cartera i Afegir bitllet.
// El retard es mostra sempre amb el número, mai només amb el color (RNF-14).
import type { Live } from '../api/trajectes'

/** Minuts de retard arrodonits, o null si Renfe no en dona. */
export function delayMinutes(live?: Live | null): number | null {
  if (live?.delay_s === null || live?.delay_s === undefined) return null
  return Math.round(live.delay_s / 60)
}

/** "+7", "0", "−2" (amb el signe menys tipogràfic, com al disseny). */
export function formatMinutes(minutes: number): string {
  if (minutes > 0) return `+${minutes}`
  if (minutes < 0) return `−${Math.abs(minutes)}`
  return '0'
}

export type DelayTone = 'late' | 'ok' | 'cancelled' | 'unknown'

/** Text curt de l'estat d'un tren que encara no ha arribat: "+7 min de retard", "Previst puntual"... */
export function delayText(live?: Live | null): { text: string; tone: DelayTone } {
  if (live?.status === 'cancellat') return { text: 'Cancel·lat', tone: 'cancelled' }
  const minutes = delayMinutes(live)
  if (minutes === null) return { text: 'Previst puntual', tone: 'unknown' }
  if (minutes > 0) return { text: `${formatMinutes(minutes)} min de retard`, tone: 'late' }
  if (minutes < 0) return { text: `${Math.abs(minutes)} min avançat`, tone: 'ok' }
  return { text: 'Puntual', tone: 'ok' }
}

/** Afegeix el retard a una hora: ("2026-11-19T09:24:00+01:00", 420) -> "09:31". */
export function shiftTime(iso: string | null | undefined, delaySeconds: number | null | undefined): string | null {
  if (!iso) return null
  const date = new Date(Date.parse(iso) + Math.max(delaySeconds ?? 0, 0) * 1000)
  return new Intl.DateTimeFormat('ca', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(date)
}

/** "HH:MM" + segons de retard -> "HH:MM" (per a la propera parada). */
export function addToHhmm(hhmm: string, delaySeconds: number | null | undefined): string {
  const [h, m] = hhmm.split(':').map(Number)
  const total = (h * 60 + m + Math.round(Math.max(delaySeconds ?? 0, 0) / 60)) % (24 * 60)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** "fa 20 s", "fa 3 min", "fa 2 h" (RF-15). */
export function formatAgo(iso?: string | null, now = Date.now()): string {
  if (!iso) return ''
  const seconds = Math.max(0, Math.floor((now - Date.parse(iso)) / 1000))
  if (seconds < 60) return `fa ${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `fa ${minutes} min`
  return `fa ${Math.floor(minutes / 60)} h`
}

/** Dia d'un trajecte: "Avui", "Demà", "Ahir", "Dimecres" (si és a prop) o "12 de nov.". */
export function dayLabel(isoDate: string, today = new Date()): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const day = new Date(y, m - 1, d)
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const diff = Math.round((day.getTime() - start.getTime()) / 86_400_000)
  if (diff === 0) return 'Avui'
  if (diff === 1) return 'Demà'
  if (diff === -1) return 'Ahir'
  const text =
    Math.abs(diff) < 7
      ? new Intl.DateTimeFormat('ca', { weekday: 'long' }).format(day)
      : new Intl.DateTimeFormat('ca', { day: 'numeric', month: 'short' }).format(day)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** La data d'avui a Catalunya, "2026-11-20" (el format dels <input type="date">). */
export function todayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(now)
}

/** Els dies de la setmana com els guarda l'API: 0 dilluns ... 6 diumenge. */
export const WEEKDAYS = ['Dl', 'Dt', 'Dc', 'Dj', 'Dv', 'Ds', 'Dg']

/** [0,1,2,3,4] -> "De dilluns a divendres"; [5,6] -> "Caps de setmana"; si no, "Dl, Dc, Dv". */
export function weekdaysText(days: number[]): string {
  const key = [...days].sort().join(',')
  if (key === '0,1,2,3,4') return 'De dilluns a divendres'
  if (key === '5,6') return 'Caps de setmana'
  if (key === '0,1,2,3,4,5,6') return 'Cada dia'
  return [...days].sort().map((d) => WEEKDAYS[d]).join(', ')
}

/** Dia de la setmana d'una data "2026-11-20" (0 dilluns ... 6 diumenge). */
export function weekdayOf(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  return (new Date(y, m - 1, d).getDay() + 6) % 7
}

/** "1 h 19 min", "45 min". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${Math.floor(minutes / 60)} h`
}

/** Color oficial de la línia ("0069AA") com a color CSS, o el de marca si no en té. */
export const lineColor = (color?: string | null) => (color ? `#${color}` : 'var(--accent)')

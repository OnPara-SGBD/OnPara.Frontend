// Crides a l'API de reports, check-in, vots i parades

import { request } from './client'
import type { components } from './types'

export type CheckinIn = components['schemas']['CheckinIn']
export type CheckinOut = components['schemas']['CheckinOut']
export type ReportIn = components['schemas']['ReportIn']
export type ReportOut = components['schemas']['ReportOut']
export type VoteIn = components['schemas']['VoteIn']
export type VoteOut = components['schemas']['VoteOut']
export type TrainStopsOut = components['schemas']['TrainStopsOut']
/** Si ara es pot dir "He pujat" i reportar en aquest tren (el backend ho comprova igualment) */
export type Boarding = components['schemas']['BoardingOut']
export type StopOut = components['schemas']['StopOut']
export type Category = ReportIn['category']

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'puntual', label: 'Puntual' },
  { value: 'retard', label: 'Retard' },
  { value: 'ple', label: 'Ple' },
  { value: 'aturat', label: 'Aturat' },
  { value: 'sense_clima', label: 'Sense clima' },
  { value: 'incidencia', label: 'Incidència' },
  { value: 'cancellat', label: 'Cancel·lat' },
]

export const CATEGORY_LABELS: Record<Category, string> = Object.fromEntries(
  CATEGORIES.map((item) => [item.value, item.label]),
) as Record<Category, string>

export function checkinTrip(tripId: string, coords?: CheckinIn): Promise<CheckinOut> {
  return request<CheckinOut>(`/trips/${encodeURIComponent(tripId)}/checkin`, {
    method: 'POST',
    ...(coords ? { body: JSON.stringify(coords) } : {}),
  })
}

export function getTrainStops(tripId: string): Promise<TrainStopsOut> {
  return request<TrainStopsOut>(`/trains/${encodeURIComponent(tripId)}/stops`)
}

export function getTripReports(tripId: string): Promise<ReportOut[]> {
  return request<ReportOut[]>(`/trips/${encodeURIComponent(tripId)}/reports`)
}

export function createReport(body: ReportIn): Promise<ReportOut> {
  return request<ReportOut>('/reports', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export function voteReport(reportId: number, vote: VoteIn['vote']): Promise<VoteOut> {
  return request<VoteOut>(`/reports/${reportId}/vote`, {
    method: 'POST',
    body: JSON.stringify({ vote }),
  })
}

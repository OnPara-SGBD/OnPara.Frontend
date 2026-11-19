// Bloc 3 · Reports i temps real: crides a l'API d'aquest bloc
// (check-in, reports, vots i parades del tren).
// Els tipus venen de ./types (regenerats amb: npm run gen:api).

import { request } from './client'
import type { components } from './types'

export type CheckinOut = components['schemas']['CheckinOut']
export type ReportIn = components['schemas']['ReportIn']
export type ReportOut = components['schemas']['ReportOut']
export type VoteIn = components['schemas']['VoteIn']
export type VoteOut = components['schemas']['VoteOut']
export type TrainStopsOut = components['schemas']['TrainStopsOut']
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

export function checkinTrip(tripId: string): Promise<CheckinOut> {
  return request<CheckinOut>(`/trips/${encodeURIComponent(tripId)}/checkin`, {
    method: 'POST',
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

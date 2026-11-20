// Bloc 4 · Usuaris, reputació i històric: crides a l'API d'aquest bloc.
import { request } from './client'
import type { components } from './types'

export type User = components['schemas']['UserOut']
export type Session = components['schemas']['SessionOut']
type Credentials = components['schemas']['LoginIn']

/** Crea un compte i hi entra (RF-01). */
export const register = (credentials: Credentials) =>
  request<Session>('/auth/register', { method: 'POST', body: JSON.stringify(credentials) })

/** Inicia sessió (RF-02). */
export const login = (credentials: Credentials) =>
  request<Session>('/auth/login', { method: 'POST', body: JSON.stringify(credentials) })

export type AuthProviders = components['schemas']['AuthProvidersOut']
export type GoogleLoginResult = components['schemas']['GoogleLoginOut']

/** Maneres d'entrar que ofereix el servidor: Google (si té Client ID) i el compte de demo. */
export const getAuthProviders = () => request<AuthProviders>('/auth/providers')

/**
 * Entra amb el token que ha donat Google. La primera vegada torna `needs_username`
 * amb una proposta d'àlies: s'ha de tornar a cridar amb el mateix token i l'àlies triat.
 */
export const googleLogin = (credential: string, username?: string) =>
  request<GoogleLoginResult>('/auth/google', { method: 'POST', body: JSON.stringify({ credential, username }) })

/** Entra amb el compte de demo (botó "Prova-la"). */
export const demoLogin = () => request<Session>('/auth/demo', { method: 'POST' })

/** Qui ha iniciat la sessió. Falla amb 401 si no n'hi ha cap. */
export const me = () => request<User>('/auth/me')

export type Profile = components['schemas']['ProfileOut']
export type Movement = components['schemas']['MovementOut']

/** El meu perfil: reputació (de Redis), estadístiques i darrers moviments (RF-23, RF-28). */
export const getProfile = () => request<Profile>('/profile')

export type TrainStats = components['schemas']['TrainStatsOut']

/** Puntualitat d'un tren per dia de la setmana (RF-38). weekday: 0 = dilluns; per defecte, el d'avui. */
export const getTrainStats = (tripId: string, weekday?: number) =>
  request<TrainStats>(
    `/trains/${encodeURIComponent(tripId)}/stats${weekday === undefined ? '' : `?weekday=${weekday}`}`,
  )

export type Forecast = components['schemas']['ForecastOut']

/** Previsió del retard d'avui amb Renfe, els reports recents i l'històric (RF-39). */
export const getForecast = (tripId: string) =>
  request<Forecast>(`/trains/${encodeURIComponent(tripId)}/forecast`)

export type UserRanking = components['schemas']['UserRankingOut']
export type RankedUser = components['schemas']['RankedUserOut']
export type TrainRanking = components['schemas']['TrainRankingOut']
export type LateTrain = components['schemas']['LateTrainOut']

/** Viatgers amb més reputació, i la meva posició si he iniciat sessió (RF-29). */
export const getUserRanking = (limit = 10) => request<UserRanking>(`/ranking/users?limit=${limit}`)

/** Trens que arriben tard més sovint els últims `days` dies (RF-40). */
export const getTrainRanking = (days = 30, limit = 10) =>
  request<TrainRanking>(`/ranking/trains?days=${days}&limit=${limit}`)

// --- Moderació (RF-41), només administradors ---

export type ModerationReport = components['schemas']['ModerationReportOut']
export type ModerationUser = components['schemas']['ModerationUserOut']

export const getModerationReports = () => request<ModerationReport[]>('/admin/reports?limit=50')

export const removeReport = (reportId: number) =>
  request<void>(`/admin/reports/${reportId}`, { method: 'DELETE' })

export const searchUsers = (q: string) => request<ModerationUser[]>(`/admin/users?q=${encodeURIComponent(q)}`)

export const setUserBlocked = (userId: number, blocked: boolean) =>
  request<ModerationUser>(`/admin/users/${userId}/block`, { method: blocked ? 'POST' : 'DELETE' })

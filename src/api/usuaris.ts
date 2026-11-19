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

/** Qui ha iniciat la sessió. Falla amb 401 si no n'hi ha cap. */
export const me = () => request<User>('/auth/me')

export type Profile = components['schemas']['ProfileOut']
export type Movement = components['schemas']['MovementOut']

/** El meu perfil: reputació (de Redis), estadístiques i darrers moviments (RF-23, RF-28). */
export const getProfile = () => request<Profile>('/profile')

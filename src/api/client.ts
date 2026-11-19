// Totes les crides a l'API passen per aquí.
// Les adreces comencen per /api: en desenvolupament, Vite les redirigeix al backend
// (vegeu vite.config.ts). Els tipus (types.ts) es generen amb: npm run gen:api
import type { components } from './types'

export type Health = components['schemas']['HealthOut']

const BASE = '/api'
const TOKEN_KEY = 'onpara.token'

// --- Sessió: el token que dona el login es guarda al navegador i s'envia a cada crida ---

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // Sense accés al localStorage (navegació privada...): la sessió no es recordarà
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    // res a fer
  }
}

// --- Crides ---

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Treu el missatge d'error que envia FastAPI ({"detail": "..."}) per poder-lo mostrar. */
async function errorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: unknown }
    if (typeof body.detail === 'string') return body.detail
  } catch {
    // la resposta no era JSON
  }
  return `Error ${res.status}`
}

/** Crida genèrica a l'API que retorna JSON. Hi afegeix el token si hi ha sessió. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  })
  if (!res.ok) {
    throw new ApiError(res.status, await errorMessage(res))
  }
  if (res.status === 204) return undefined as T // sense contingut (per exemple, un DELETE)
  return (await res.json()) as T
}

export const api = {
  /** Estat de l'API i de les bases de dades. Retorna 503 si alguna base no respon. */
  async health(): Promise<Health> {
    const res = await fetch(`${BASE}/health`)
    if (res.status === 200 || res.status === 503) {
      return (await res.json()) as Health
    }
    throw new ApiError(res.status, `${res.status} ${res.statusText}`)
  },
}

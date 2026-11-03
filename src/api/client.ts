// Totes les crides a l'API passen per aquí.
// Les adreces comencen per /api: en desenvolupament, Vite les redirigeix al backend
// (vegeu vite.config.ts). Els tipus (types.ts) es generen amb: npm run gen:api
import type { components } from './types'

export type Health = components['schemas']['HealthOut']

const BASE = '/api'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Crida genèrica a l'API que retorna JSON. Fes-la servir per als endpoints nous. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    throw new ApiError(res.status, `${res.status} ${res.statusText}`)
  }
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

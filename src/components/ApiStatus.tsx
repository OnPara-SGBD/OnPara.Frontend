import { useQuery } from '@tanstack/react-query'
import { WifiOff } from 'lucide-react'

import { api } from '../api/client'

/**
 * Avís de connexió. Abans sempre deia "API ok · Redis ok · PostgreSQL ok": útil per
 * desenvolupar, però a l'usuari no li diu res. Ara només surt quan alguna cosa falla,
 * i en llenguatge de l'usuari (l'estat tècnic és a http://localhost:8000/health).
 */
export function ApiStatus() {
  const { data, isError } = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    refetchInterval: 15_000,
    retry: false,
  })

  const down = isError || (data && (data.redis !== 'ok' || data.postgres !== 'ok'))
  if (!down) return null
  return (
    <p className="connection-banner" role="alert">
      <WifiOff size={18} aria-hidden="true" />
      No hi ha connexió amb el servidor. Les dades que veus poden no estar al dia.
    </p>
  )
}

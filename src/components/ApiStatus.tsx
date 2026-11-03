import { useQuery } from '@tanstack/react-query'

import { api } from '../api/client'

/** Mostra si l'app veu el backend. Serveix per comprovar que tot està connectat. */
export function ApiStatus() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    refetchInterval: 10_000,
    retry: false,
  })

  if (isPending) {
    return <p className="api-status">Connectant amb el backend…</p>
  }
  if (isError) {
    return (
      <p className="api-status api-status--error">
        No es pot connectar amb el backend. Està engegat amb <span className="mono">docker compose up</span>?
      </p>
    )
  }

  const allOk = data.redis === 'ok' && data.postgres === 'ok'
  return (
    <p className={`api-status ${allOk ? 'api-status--ok' : 'api-status--error'}`}>
      <span className="api-status__dot" aria-hidden="true" />
      API {data.api} · Redis {data.redis} · PostgreSQL {data.postgres}
    </p>
  )
}

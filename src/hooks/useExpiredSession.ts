// Bloc 2 · Si l'API diu 401 (la sessió ja no val: el token ha caducat o l'usuari s'ha tornat a
// crear amb seed_demo.py), es tanca la sessió i RequireSession porta a la pantalla d'entrar,
// en lloc de deixar la pantalla amb "No s'ha pogut carregar" i dades velles.
import { useEffect } from 'react'

import { ApiError } from '../api/client'
import { useSession } from './useSession'

export function useExpiredSession(...errors: unknown[]) {
  const { signOut } = useSession()
  const expired = errors.some((error) => error instanceof ApiError && error.status === 401)
  useEffect(() => {
    if (expired) signOut()
    // signOut canvia a cada render; només cal quan passa a caducada
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expired])
}

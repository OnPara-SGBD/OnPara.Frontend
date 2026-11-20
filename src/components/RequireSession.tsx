import { Navigate, Outlet, useLocation } from 'react-router'

import { useSession } from '../hooks/useSession'

/**
 * Bloc 4 · Porta d'entrada: sense sessió, qualsevol pantalla porta a /login.
 * Es recorda on volia anar per tornar-hi després d'entrar.
 */
export function RequireSession() {
  const { user, isLoading } = useSession()
  const location = useLocation()

  if (isLoading) return null // un moment, mentre es comprova el token guardat
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}

// Bloc 4 · La sessió de l'usuari: qui és i com entrar o sortir.
//
//   const { user, isLoggedIn, signIn, signOut } = useSession()
//
// Qualsevol pantalla el pot fer servir per saber si hi ha sessió.
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, clearToken, getToken, setToken } from '../api/client'
import { getProfile, me, type Session } from '../api/usuaris'

export function useSession() {
  const queryClient = useQueryClient()
  const hasToken = getToken() !== null

  const { data: user, isPending } = useQuery({
    queryKey: ['me'],
    enabled: hasToken,
    retry: false,
    queryFn: async () => {
      try {
        return await me()
      } catch (error) {
        // Token caducat o no vàlid: el traiem i quedem sense sessió
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          clearToken()
          return null
        }
        throw error
      }
    },
  })

  return {
    user: user ?? null,
    isLoggedIn: Boolean(user),
    isLoading: hasToken && isPending,
    /** Desa la sessió que retorna el login o el registre. */
    signIn(session: Session) {
      setToken(session.access_token)
      queryClient.removeQueries({ queryKey: ['profile'] })
      queryClient.setQueryData(['me'], session.user)
    },
    signOut() {
      clearToken()
      queryClient.removeQueries({ queryKey: ['profile'] })
      queryClient.setQueryData(['me'], null)
      // La resta de dades (reports amb el meu vot, cartera...) es tornen a demanar sense sessió
      queryClient.invalidateQueries({ predicate: (q) => !['me', 'profile'].includes(String(q.queryKey[0])) })
    },
  }
}

/** El perfil de l'usuari de la sessió (només es demana si hi ha sessió). */
export function useProfile() {
  const { isLoggedIn } = useSession()
  return useQuery({ queryKey: ['profile'], queryFn: getProfile, enabled: isLoggedIn })
}

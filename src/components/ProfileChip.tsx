import { Link } from 'react-router'

import { useProfile, useSession } from '../hooks/useSession'
import { formatReputation, initials } from '../lib/format'

/** Bloc 4 · Botó del perfil a la capçalera: inicial i reputació de l'usuari (de rep:ranking). */
export function ProfileChip() {
  const { user } = useSession()
  const { data: profile } = useProfile()

  if (!user) {
    return (
      <Link to="/login" className="profile-chip" aria-label="Entrar">
        <span className="avatar">?</span>
        <span>Entra</span>
      </Link>
    )
  }
  return (
    <Link to="/perfil" className="profile-chip" aria-label={`El meu perfil: reputació ${profile ? formatReputation(profile.reputation.value) : ''}`}>
      <span className="avatar">{initials(user.username)}</span>
      <span className="mono">{profile ? formatReputation(profile.reputation.value) : '…'}</span>
    </Link>
  )
}

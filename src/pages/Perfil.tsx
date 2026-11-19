import { LogOut } from 'lucide-react'
import { Link } from 'react-router'

import { Pending } from '../components/Pending'
import { useSession } from '../hooks/useSession'

// Pantalla 7 · Perfil i reputació (Bloc 4)
export function PerfilPage() {
  const { user, isLoading, signOut } = useSession()

  if (isLoading) {
    return (
      <main className="page">
        <h1 className="title">Perfil</h1>
        <p className="subtitle">Carregant…</p>
      </main>
    )
  }

  if (!user) {
    return (
      <main className="page">
        <h1 className="title">Perfil</h1>
        <section className="card stack">
          <p className="card__lead">Entra per veure la teva reputació i fer reports.</p>
          <p className="subtitle">Els teus reports només compten si saben qui els ha fet.</p>
          <Link to="/login" className="button button-primary">
            Entrar o crear un compte
          </Link>
        </section>
      </main>
    )
  }

  return (
    <main className="page">
      <header className="home-header">
        <h1 className="title">Perfil</h1>
        <button type="button" className="icon-button" onClick={signOut} aria-label="Tancar la sessió">
          <LogOut size={18} aria-hidden="true" />
        </button>
      </header>

      <section className="profile-head">
        <span className="avatar avatar--lg">{user.username.charAt(0).toUpperCase()}</span>
        <div>
          <p className="profile-head__name">{user.username}</p>
          <p className="subtitle">{user.role === 'admin' ? 'Administrador' : 'Viatger'}</p>
        </div>
      </section>

      <Pending
        items={[
          { text: 'Reputació (encerts + 1) / (reports + 2)', req: 'RF-23' },
          { text: 'Etiqueta "Viatger fiable"', req: 'RF-27' },
          { text: 'Reports, encerts i verificats per GPS', req: 'RF-23' },
          { text: 'Darrers moviments de punts amb el motiu', req: 'RF-28' },
        ]}
      />

      <button type="button" className="button" onClick={signOut}>
        Tancar la sessió
      </button>
    </main>
  )
}

import { Cpu, ShieldCheck, TrainFront, Trophy } from 'lucide-react'
import { Link, NavLink } from 'react-router'

import { useProfile, useSession } from '../hooks/useSession'
import { formatReputation, initials } from '../lib/format'
import { MAIN_NAV } from './nav'

/**
 * Menú lateral de l'ordinador (a partir de 960 px). Al mòbil no surt: hi ha la barra inferior.
 * A dalt les quatre seccions, a sota les pantalles secundàries i, al final, qui ha entrat.
 */
export function SideNav() {
  const { user } = useSession()
  const { data: profile } = useProfile()
  const isAdmin = user?.role === 'admin'

  return (
    <aside className="sidenav" aria-label="Menú">
      <Link to="/" className="sidenav__brand">
        <span className="sidenav__logo" aria-hidden="true">
          <TrainFront size={20} />
        </span>
        OnPara
      </Link>

      <nav className="sidenav__group" aria-label="Navegació principal">
        {MAIN_NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className="sidenav__item">
            <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>

      <nav className="sidenav__group" aria-label="Més">
        <p className="sidenav__label">Més</p>
        <NavLink to="/ranking" className="sidenav__item">
          <Trophy size={19} strokeWidth={1.9} aria-hidden="true" /> Rànquings
        </NavLink>
        {isAdmin && (
          <NavLink to="/admin" end className="sidenav__item">
            <ShieldCheck size={19} strokeWidth={1.9} aria-hidden="true" /> Moderació
          </NavLink>
        )}
        {isAdmin && (
          <NavLink to="/admin/redis" className="sidenav__item">
            <Cpu size={19} strokeWidth={1.9} aria-hidden="true" /> Sota el capó
          </NavLink>
        )}
      </nav>

      <div className="sidenav__spacer" />

      {user && (
        <Link to="/perfil" className="sidenav__user" aria-label={`El meu perfil (${user.username})`}>
          <span className="avatar">{initials(user.username)}</span>
          <span className="sidenav__user-text">
            <span className="sidenav__user-name">{user.username}</span>
            <span className="sidenav__user-meta">
              Reputació <span className="mono">{profile ? formatReputation(profile.reputation.value) : '…'}</span>
            </span>
          </span>
        </Link>
      )}
      <p className="sidenav__source">
        Horaris i retards: dades obertes de Renfe, actualitzades cada 30 s.
      </p>
    </aside>
  )
}

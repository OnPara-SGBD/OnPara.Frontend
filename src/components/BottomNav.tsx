import { NavLink } from 'react-router'

import { MAIN_NAV } from './nav'

/** Barra de navegació inferior del mòbil (a l'ordinador hi ha el menú lateral, SideNav). */
export function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Navegació principal">
      {MAIN_NAV.map(({ to, short, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === '/'} className="bottom-nav__item">
          <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
          <span>{short}</span>
        </NavLink>
      ))}
    </nav>
  )
}

import { Map, Ticket, TrainFront, User } from 'lucide-react'
import { NavLink } from 'react-router'

const items = [
  { to: '/', label: 'Inici', icon: TrainFront },
  { to: '/cartera', label: 'Cartera', icon: Ticket },
  { to: '/mapa', label: 'Mapa', icon: Map },
  { to: '/perfil', label: 'Perfil', icon: User },
]

export function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Navegació principal">
      {items.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} end={to === '/'} className="bottom-nav__item">
          <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

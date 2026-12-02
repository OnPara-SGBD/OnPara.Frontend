import { Outlet, useLocation } from 'react-router'

import { BottomNav } from './BottomNav'
import { MAIN_NAV } from './nav'
import { SideNav } from './SideNav'

/**
 * L'estructura de totes les pantalles amb sessió.
 * - Ordinador: menú lateral fix a l'esquerra i el contingut a la dreta.
 * - Mòbil: el contingut a pantalla completa i la barra inferior, només a les quatre
 *   pantalles principals (a les secundàries, com la d'un tren, hi ha el botó de tornar).
 */
export function AppShell() {
  const { pathname } = useLocation()
  const isMain = MAIN_NAV.some((item) => item.to === pathname)

  return (
    <div className="shell">
      <SideNav />
      <div className="shell__main">
        <Outlet />
        {isMain && <BottomNav />}
      </div>
    </div>
  )
}

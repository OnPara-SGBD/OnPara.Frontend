import { House, Map, Route, User, type LucideIcon } from 'lucide-react'

/**
 * Les quatre seccions principals de l'app. Les fan servir el menú lateral (ordinador)
 * i la barra inferior (mòbil), perquè tinguin sempre els mateixos noms i icones.
 *
 * "Els meus viatges" (abans "Cartera"): són els trens que l'usuari vol seguir, no bitllets.
 * La ruta continua sent /cartera perquè no es trenquin els enllaços que ja existeixen.
 */
export const MAIN_NAV: { to: string; label: string; short: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Inici', short: 'Inici', icon: House },
  { to: '/cartera', label: 'Els meus viatges', short: 'Viatges', icon: Route },
  { to: '/mapa', label: 'Mapa en directe', short: 'Mapa', icon: Map },
  { to: '/perfil', label: 'Perfil i reputació', short: 'Perfil', icon: User },
]

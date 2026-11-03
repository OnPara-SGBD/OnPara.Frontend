import { Plus } from 'lucide-react'
import { Link } from 'react-router'

import { ApiStatus } from '../components/ApiStatus'
import { Pending } from '../components/Pending'

function todayLabel() {
  const text = new Intl.DateTimeFormat('ca', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date())
    .replace(',', '')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// Pantalla 1 · Inici — el meu tren (Bloc 2)
export function IniciPage() {
  return (
    <main className="page">
      <header className="home-header">
        <div>
          <p className="subtitle">{todayLabel()}</p>
          <h1 className="title">OnPara</h1>
        </div>
        <Link to="/perfil" className="profile-chip" aria-label="El meu perfil">
          <span className="avatar">?</span>
          <span className="mono">0,50</span>
        </Link>
      </header>

      <ApiStatus />

      <Pending
        items={[
          { text: 'Targeta del teu tren: retard i propera parada', req: 'RF-11, RF-12' },
          { text: 'Quan es va actualitzar cada dada ("fa 20 s")', req: 'RF-15' },
          { text: 'Botons "He pujat" i "Reportar"', req: 'RF-16, RF-18' },
          { text: 'Què diuen els viatgers (Fiable / Per confirmar)', req: 'RF-27' },
        ]}
      />

      <Link to="/afegir" className="button button-primary">
        <Plus size={20} aria-hidden="true" /> Afegir trajecte
      </Link>
      <Link to="/tren/exemple" className="button">
        Veure la pantalla d'un tren
      </Link>
    </main>
  )
}

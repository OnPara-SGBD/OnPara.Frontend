import { Plus } from 'lucide-react'
import { Link } from 'react-router'

import { Pending } from '../components/Pending'

// Pantalla 6 · Cartera de bitllets (Bloc 2)
export function CarteraPage() {
  return (
    <main className="page">
      <header className="home-header">
        <h1 className="title">Cartera</h1>
        <Link to="/afegir" className="button button-primary">
          <Plus size={18} aria-hidden="true" /> Afegir
        </Link>
      </header>
      <Pending
        items={[
          { text: 'Trajectes d\'avui i propers', req: 'RF-06' },
          { text: 'Trajectes que consultes sense guardar', req: 'RF-10' },
          { text: 'Trajectes anteriors amb el retard final', req: 'RF-09' },
        ]}
      />
    </main>
  )
}

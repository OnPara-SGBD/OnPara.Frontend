import { TriangleAlert } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { PageHeader } from '../components/PageHeader'
import { Pending } from '../components/Pending'

// Pantalla 3 · Tren en directe (Bloc 3)
export function TrenPage() {
  const { tripId } = useParams()
  return (
    <main className="page">
      <PageHeader title="Tren en directe" subtitle={`Tren ${tripId}`} />
      <Pending
        items={[
          { text: 'Retard, ocupació i viatgers a bord', req: 'RF-11' },
          { text: 'Parades amb hora programada i prevista', req: 'RF-12' },
          { text: 'Avís clar si el tren està cancel·lat', req: 'RF-13' },
          { text: 'Canvis en directe sense refrescar (WebSocket)', req: 'RF-34' },
          { text: 'Gràfic "aquest tren, els últims dijous"', req: 'RF-38' },
        ]}
      />
      <Link to="reportar" className="button button-primary">
        <TriangleAlert size={20} aria-hidden="true" /> Reportar què passa
      </Link>
    </main>
  )
}

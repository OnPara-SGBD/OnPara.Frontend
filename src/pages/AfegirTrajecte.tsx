import { PageHeader } from '../components/PageHeader'
import { Pending } from '../components/Pending'

// Pantalla 2 · Afegir bitllet (Bloc 2)
export function AfegirTrajectePage() {
  return (
    <main className="page">
      <PageHeader title="Afegir bitllet" />
      <Pending
        items={[
          { text: 'Escanejar el bitllet amb la càmera (OCR)', req: 'RF-08' },
          { text: 'Origen i destinació amb cerca tolerant a errors', req: 'RF-04' },
          { text: 'Trens que fan el trajecte a partir d\'ara', req: 'RF-05' },
          { text: 'Botó "Afegir a la cartera"', req: 'RF-06' },
        ]}
      />
    </main>
  )
}

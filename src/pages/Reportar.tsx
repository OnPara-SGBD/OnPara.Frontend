import { PageHeader } from '../components/PageHeader'
import { Pending } from '../components/Pending'

// Pantalla 4 · Reportar (Bloc 3)
export function ReportarPage() {
  return (
    <main className="page">
      <PageHeader title="Què està passant?" />
      <Pending
        items={[
          { text: 'Categories: puntual, retard, ple, aturat, sense clima, incidència, cancel·lat', req: 'RF-18' },
          { text: 'Retard observat i comentari opcional', req: 'RF-19' },
          { text: 'Avís de viatger verificat per GPS', req: 'RF-17' },
          { text: 'Com a màxim 2 tocs des del tren', req: 'RNF-13' },
        ]}
      />
    </main>
  )
}

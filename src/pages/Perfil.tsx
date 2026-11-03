import { Pending } from '../components/Pending'

// Pantalla 7 · Perfil i reputació (Bloc 4)
export function PerfilPage() {
  return (
    <main className="page">
      <h1 className="title">Perfil</h1>
      <Pending
        items={[
          { text: 'Registre i inici de sessió', req: 'RF-01, RF-02' },
          { text: 'Reputació (encerts + 1) / (reports + 2)', req: 'RF-23' },
          { text: 'Etiqueta "Viatger fiable"', req: 'RF-27' },
          { text: 'Darrers moviments de punts amb el motiu', req: 'RF-28' },
        ]}
      />
    </main>
  )
}

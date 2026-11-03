import 'leaflet/dist/leaflet.css'
import { MapContainer, TileLayer } from 'react-leaflet'

import { Pending } from '../components/Pending'

// Pantalla 5 · Mapa en directe (Bloc 1)
export function MapaPage() {
  return (
    <main className="page">
      <h1 className="title">Mapa</h1>
      <MapContainer center={[41.75, 2.2]} zoom={8} className="map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
      </MapContainer>
      <Pending
        items={[
          { text: 'Línies de Rodalies i posició de cada tren', req: 'RF-30' },
          { text: 'Color segons el retard, sempre amb els minuts', req: 'RF-31' },
          { text: 'Filtres per línia i "amb incidències"', req: 'RF-33' },
        ]}
      />
    </main>
  )
}

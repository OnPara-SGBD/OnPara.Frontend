import { Navigate, Route, Routes } from 'react-router'

import { AppShell } from './components/AppShell'
import { RequireSession } from './components/RequireSession'
import { AdminPage } from './pages/Admin'
import { AfegirTrajectePage } from './pages/AfegirTrajecte'
import { CarteraPage } from './pages/Cartera'
import { IniciPage } from './pages/Inici'
import { LoginPage } from './pages/Login'
import { MapaPage } from './pages/Mapa'
import { PerfilPage } from './pages/Perfil'
import { RankingPage } from './pages/Ranking'
import { ReportarPage } from './pages/Reportar'
import { SotaElCapoPage } from './pages/SotaElCapo'
import { TrenPage } from './pages/Tren'

export default function App() {
  return (
    <div className="app">
      <Routes>
        <Route path="login" element={<LoginPage />} />
        {/* Bloc 4: sense sessió, totes aquestes pantalles porten a /login */}
        <Route element={<RequireSession />}>
          {/* Menú lateral a l'ordinador i barra inferior al mòbil (AppShell) */}
          <Route element={<AppShell />}>
            <Route index element={<IniciPage />} />
            <Route path="cartera" element={<CarteraPage />} />
            <Route path="mapa" element={<MapaPage />} />
            <Route path="perfil" element={<PerfilPage />} />
            <Route path="afegir" element={<AfegirTrajectePage />} />
            <Route path="ranking" element={<RankingPage />} />
            <Route path="admin" element={<AdminPage />} />
            <Route path="admin/redis" element={<SotaElCapoPage />} />
            <Route path="tren/:tripId" element={<TrenPage />} />
            <Route path="tren/:tripId/reportar" element={<ReportarPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

import { Navigate, Outlet, Route, Routes } from 'react-router'

import { BottomNav } from './components/BottomNav'
import { AdminPage } from './pages/Admin'
import { AfegirTrajectePage } from './pages/AfegirTrajecte'
import { CarteraPage } from './pages/Cartera'
import { IniciPage } from './pages/Inici'
import { LoginPage } from './pages/Login'
import { MapaPage } from './pages/Mapa'
import { PerfilPage } from './pages/Perfil'
import { RankingPage } from './pages/Ranking'
import { ReportarPage } from './pages/Reportar'
import { TrenPage } from './pages/Tren'

// Les 4 pantalles principals porten la barra de navegació inferior
function TabsLayout() {
  return (
    <>
      <Outlet />
      <BottomNav />
    </>
  )
}

export default function App() {
  return (
    <div className="app">
      <Routes>
        <Route element={<TabsLayout />}>
          <Route index element={<IniciPage />} />
          <Route path="cartera" element={<CarteraPage />} />
          <Route path="mapa" element={<MapaPage />} />
          <Route path="perfil" element={<PerfilPage />} />
        </Route>
        <Route path="afegir" element={<AfegirTrajectePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="ranking" element={<RankingPage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="tren/:tripId" element={<TrenPage />} />
        <Route path="tren/:tripId/reportar" element={<ReportarPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

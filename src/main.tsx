// Els estils comuns s'importen ABANS que l'App: així els de cada pantalla (que s'importen
// des de les pàgines) van després i els poden especialitzar. Si anessin al revés, els comuns
// trepitjarien els de les pantalles.
import './styles/global.css'
import './styles/components.css'
import './styles/layout.css'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'

import App from './App'

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)

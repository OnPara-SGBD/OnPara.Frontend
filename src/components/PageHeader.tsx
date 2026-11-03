import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'

/** Capçalera de les pantalles secundàries: botó de tornar i títol. */
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <header className="page-header">
      <button type="button" className="icon-button" onClick={() => navigate(-1)} aria-label="Tornar">
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <div className="page-header__text">
        <h1 className="page-header__title">{title}</h1>
        {subtitle && <p className="subtitle">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}

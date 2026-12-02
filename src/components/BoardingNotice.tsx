import { Clock } from 'lucide-react'

import type { Boarding } from '../api/reports'

/**
 * Bloc 3 · Quan ara no es pot pujar a un tren (no circula, encara no ha sortit, ja ha arribat
 * o està cancel·lat): en lloc dels botons "He pujat" i "Reportar", per què no i quan es podrà.
 */
export function BoardingNotice({ boarding }: { boarding: Boarding }) {
  return (
    <section className="boarding-notice" role="status">
      <Clock size={20} aria-hidden="true" />
      <div>
        <strong>{boarding.reason ?? 'Ara no es pot pujar a aquest tren.'}</strong>
        <span>
          {boarding.opens_at
            ? 'Quan hi siguis, aquí podràs dir que hi has pujat i explicar als altres què passa.'
            : 'Només es pot dir que s’hi ha pujat, i reportar-hi, mentre el tren circula.'}
        </span>
      </div>
    </section>
  )
}

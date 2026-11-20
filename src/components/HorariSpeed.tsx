import { useMutation } from '@tanstack/react-query'
import { Database, Zap } from 'lucide-react'

import { benchTrips, type TripsResult } from '../api/trajectes'

const ms = (value: number) => `${value.toLocaleString('ca', { maximumFractionDigits: value < 1 ? 2 : 1 })} ms`

/**
 * Bloc 2 · Nota sota la llista de trens: d'on ha sortit l'horari (memòria cau de Redis o PostgreSQL)
 * i quant ha tardat. "Comparar" fa la mateixa consulta 5 cops a cada lloc (GET /trips/bench).
 */
export function HorariSpeed({
  horari,
  from,
  to,
  day,
}: {
  horari: NonNullable<TripsResult['horari']>
  from: string
  to: string
  day?: string
}) {
  const bench = useMutation({ mutationFn: () => benchTrips(from, to, day) })
  const fromRedis = horari.source === 'redis'

  return (
    <div className="horari-speed">
      <p className="horari-speed__line">
        {fromRedis ? <Zap size={14} aria-hidden="true" /> : <Database size={14} aria-hidden="true" />}
        {fromRedis
          ? `Horari llegit de la memòria cau de Redis en ${ms(horari.ms)}`
          : `Horari llegit de PostgreSQL en ${ms(horari.ms)}; ara ja és a la memòria cau de Redis`}
        {!bench.data && (
          <button type="button" className="horari-speed__compare" onClick={() => bench.mutate()} disabled={bench.isPending}>
            {bench.isPending ? 'Comparant…' : 'Comparar'}
          </button>
        )}
      </p>
      {bench.data && (
        <p className="horari-speed__bench">
          Els {bench.data.trains} trens del dia, mediana de {bench.data.runs} vegades: PostgreSQL{' '}
          <strong>{ms(bench.data.postgres_ms)}</strong> · Redis <strong>{ms(bench.data.redis_ms)}</strong>
          {bench.data.redis_ms > 0 && (
            <> → Redis és {Math.round(bench.data.postgres_ms / bench.data.redis_ms)}× més ràpid</>
          )}
        </p>
      )}
      {bench.isError && <p className="horari-speed__bench">No s’ha pogut fer la comparació.</p>}
    </div>
  )
}

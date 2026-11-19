import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { getTrainRanking, getUserRanking, type LateTrain, type RankedUser } from '../api/usuaris'
import { PageHeader } from '../components/PageHeader'
import { useSession } from '../hooks/useSession'
import { formatReputation, initials } from '../lib/format'
import '../styles/usuaris.css'

const LEVEL_LABEL: Record<RankedUser['level'], string> = {
  nou: 'Viatger nou',
  poc_fiable: 'Poc fiable',
  mitja: 'Fiabilitat mitjana',
  fiable: 'Viatger fiable',
  molt_fiable: 'Molt fiable',
}

const DAYS = 30
const decimal1 = new Intl.NumberFormat('ca', { maximumFractionDigits: 1 })

type Tab = 'viatgers' | 'trens'

// Bloc 4 · Rànquings: viatgers més fiables (RF-29) i trens més impuntuals (RF-40)
export function RankingPage() {
  const [tab, setTab] = useState<Tab>('viatgers')

  return (
    <main className="page">
      <PageHeader title="Rànquings" subtitle="Qui informa millor i quins trens fallen més" />
      <div className="segmented" role="tablist" aria-label="Rànquing">
        <button type="button" role="tab" aria-selected={tab === 'viatgers'} onClick={() => setTab('viatgers')}>
          Viatgers
        </button>
        <button type="button" role="tab" aria-selected={tab === 'trens'} onClick={() => setTab('trens')}>
          Trens
        </button>
      </div>
      {tab === 'viatgers' ? <UsersRanking /> : <TrainsRanking />}
    </main>
  )
}

function UsersRanking() {
  const { user } = useSession()
  const { data, isPending, isError } = useQuery({
    queryKey: ['ranking-users', user?.id ?? null],
    queryFn: () => getUserRanking(10),
  })

  if (isPending) return <p className="subtitle">Carregant…</p>
  if (isError) return <p className="form-error">No s’ha pogut carregar el rànquing.</p>

  const meInTop = data.me !== null && data.top.some((u) => u.user_id === data.me?.user_id)
  return (
    <section className="stack" aria-label="Viatgers més fiables">
      <p className="subtitle">
        Ordenats per reputació, de {data.total} viatgers. La reputació puja quan Renfe o altres viatgers confirmen
        els teus reports.
      </p>
      <ol className="ranking card">
        {data.top.map((u) => (
          <UserRow key={u.user_id} user={u} me={u.user_id === data.me?.user_id} />
        ))}
        {data.me && !meInTop && (
          <>
            <li className="ranking__gap" aria-hidden="true">
              ···
            </li>
            <UserRow user={data.me} me />
          </>
        )}
      </ol>
      {!user && (
        <p className="subtitle">
          <Link to="/login">Entra</Link> per veure en quina posició estàs.
        </p>
      )}
    </section>
  )
}

function UserRow({ user, me }: { user: RankedUser; me: boolean }) {
  return (
    <li className={`ranking__row ${me ? 'ranking__row--me' : ''}`}>
      <span className="ranking__pos mono">{user.position}</span>
      <span className="avatar">{initials(user.username)}</span>
      <span className="ranking__main">
        <span className="ranking__name">
          {user.username}
          {me && <span className="ranking__you"> (tu)</span>}
        </span>
        <span className="ranking__meta">
          {LEVEL_LABEL[user.level]} · {user.evaluated} comprovats
        </span>
      </span>
      <span className="ranking__score mono">{formatReputation(user.reputation)}</span>
    </li>
  )
}

function TrainsRanking() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['ranking-trains', DAYS],
    queryFn: () => getTrainRanking(DAYS, 10),
  })

  if (isPending) return <p className="subtitle">Carregant…</p>
  if (isError) return <p className="form-error">No s’ha pogut carregar el rànquing.</p>

  return (
    <section className="stack" aria-label="Trens més impuntuals">
      <p className="subtitle">
        Els últims {data.days} dies, segons quants dies han arribat {data.late_threshold_min} min tard o més.
      </p>
      {data.trains.length === 0 ? (
        <div className="card">
          <p className="subtitle">Encara no hi ha prou històric de retards.</p>
        </div>
      ) : (
        <ol className="ranking card">
          {data.trains.map((t, i) => (
            <TrainRow key={t.trip_id} train={t} position={i + 1} />
          ))}
        </ol>
      )}
    </section>
  )
}

function TrainRow({ train, position }: { train: LateTrain; position: number }) {
  const name = [train.route, train.departure].filter(Boolean).join(' · ') || train.trip_id
  const path = train.origin && train.destination ? `${train.origin} → ${train.destination}` : null
  return (
    <li>
      <Link to={`/tren/${encodeURIComponent(train.trip_id)}`} className="ranking__row ranking__row--link">
        <span className="ranking__pos mono">{position}</span>
        <span className="ranking__main">
          <span className="ranking__name">{name}</span>
          {path && <span className="ranking__meta">{path}</span>}
          <span className="late-bar" aria-hidden="true">
            <span style={{ width: `${Math.round(train.late_ratio * 100)}%` }} />
          </span>
          <span className="ranking__meta">
            Retard mitjà +{decimal1.format(train.avg_delay_min)} min · màxim +{train.max_delay_min}
          </span>
        </span>
        <span className="ranking__score ranking__score--late">
          <span className="mono">{Math.round(train.late_ratio * 100)}%</span>
          <span className="ranking__unit">dies tard</span>
        </span>
        <ChevronRight size={16} aria-hidden="true" className="ranking__chevron" />
      </Link>
    </li>
  )
}

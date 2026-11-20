import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Cpu, ShieldBan, ShieldCheck, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate } from 'react-router'

import { ApiError } from '../api/client'
import { CATEGORY_LABELS, type Category } from '../api/reports'
import {
  getModerationReports,
  removeReport,
  searchUsers,
  setUserBlocked,
  type ModerationReport,
  type ModerationUser,
} from '../api/usuaris'
import { PageHeader } from '../components/PageHeader'
import { useSession } from '../hooks/useSession'
import { formatReputation } from '../lib/format'
import '../styles/reports.css'
import '../styles/usuaris.css'

const STATUS_LABEL: Record<ModerationReport['status'], string> = {
  per_confirmar: 'Per confirmar',
  fiable: 'Fiable',
  descartat: 'Descartat',
  eliminat: 'Eliminat',
}

const time = new Intl.DateTimeFormat('ca', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

type Tab = 'reports' | 'usuaris'

// Bloc 4 · Moderació (RF-41): només per a administradors
export function AdminPage() {
  const { user, isLoading } = useSession()
  const [tab, setTab] = useState<Tab>('reports')

  if (isLoading) return null
  if (user?.role !== 'admin') return <Navigate to="/perfil" replace />

  return (
    <main className="page">
      <PageHeader title="Moderació" subtitle="Eliminar reports i bloquejar usuaris" />
      <Link to="/admin/redis" className="button button-small admin-capo-link">
        <Cpu size={16} aria-hidden="true" /> Sota el capó: Redis en directe
      </Link>
      <div className="segmented" role="tablist" aria-label="Moderació">
        <button type="button" role="tab" aria-selected={tab === 'reports'} onClick={() => setTab('reports')}>
          Reports
        </button>
        <button type="button" role="tab" aria-selected={tab === 'usuaris'} onClick={() => setTab('usuaris')}>
          Usuaris
        </button>
      </div>
      {tab === 'reports' ? <ReportsModeration /> : <UsersModeration />}
    </main>
  )
}

function ReportsModeration() {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState<number | null>(null)
  const reports = useQuery({ queryKey: ['admin-reports'], queryFn: getModerationReports })
  const remove = useMutation({
    mutationFn: removeReport,
    onSuccess: () => {
      setConfirming(null)
      void queryClient.invalidateQueries({ queryKey: ['admin-reports'] })
      void queryClient.invalidateQueries({ queryKey: ['trip-reports'] })
    },
  })

  if (reports.isPending) return <p className="subtitle">Carregant…</p>
  if (reports.isError) return <p className="form-error">No s’han pogut carregar els reports.</p>
  if (reports.data.length === 0) return <p className="subtitle">No hi ha reports.</p>

  return (
    <section className="stack" aria-label="Reports">
      <p className="subtitle">Els 50 reports més nous. Els marcats en vermell tenen més vots en contra que a favor.</p>
      {remove.isError && <p className="form-error">{errorText(remove.error)}</p>}
      {reports.data.map((r) => (
        <article key={r.id} className={`card moderation-card ${r.denials > r.confirmations ? 'moderation-card--flag' : ''}`}>
          <div className="moderation-card__top">
            <span className="chip chip--category">{CATEGORY_LABELS[r.category as Category] ?? r.category}</span>
            {r.observed_delay_min !== null && <span className="chip mono">+{r.observed_delay_min} min</span>}
            <span className="chip">{STATUS_LABEL[r.status]}</span>
          </div>
          {r.comment && <p className="moderation-card__comment">{r.comment}</p>}
          <p className="subtitle">
            @{r.username} · {r.trip_id} · {time.format(new Date(r.created_at))}
          </p>
          <div className="moderation-card__footer">
            <span className="moderation-card__votes">
              <ThumbsUp size={14} aria-hidden="true" /> {r.confirmations}
              <ThumbsDown size={14} aria-hidden="true" /> {r.denials}
            </span>
            {confirming === r.id ? (
              <span className="moderation-card__actions">
                <button type="button" className="button button-small" onClick={() => setConfirming(null)}>
                  Cancel·lar
                </button>
                <button
                  type="button"
                  className="button button-small button-danger"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(r.id)}
                >
                  Sí, eliminar
                </button>
              </span>
            ) : (
              <button type="button" className="button button-small" onClick={() => setConfirming(r.id)}>
                <Trash2 size={14} aria-hidden="true" /> Eliminar
              </button>
            )}
          </div>
        </article>
      ))}
    </section>
  )
}

function UsersModeration() {
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const users = useQuery({ queryKey: ['admin-users', query], queryFn: () => searchUsers(query) })
  const block = useMutation({
    mutationFn: ({ id, blocked }: { id: number; blocked: boolean }) => setUserBlocked(id, blocked),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      void queryClient.invalidateQueries({ queryKey: ['ranking-users'] })
    },
  })

  return (
    <section className="stack" aria-label="Usuaris">
      <input
        className="input"
        type="search"
        placeholder="Busca per nom d’usuari"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Busca per nom d’usuari"
      />
      <p className="subtitle">Un usuari bloquejat no pot entrar ni fer reports, i surt del rànquing.</p>
      {block.isError && <p className="form-error">{errorText(block.error)}</p>}
      {users.isError && <p className="form-error">No s’han pogut carregar els usuaris.</p>}
      <ul className="ranking card">
        {users.data?.map((u) => (
          <UserModerationRow
            key={u.id}
            user={u}
            busy={block.isPending}
            onToggle={() => block.mutate({ id: u.id, blocked: !u.blocked })}
          />
        ))}
        {users.data?.length === 0 && <li className="subtitle">Cap usuari amb aquest nom.</li>}
      </ul>
    </section>
  )
}

function UserModerationRow({ user, busy, onToggle }: { user: ModerationUser; busy: boolean; onToggle: () => void }) {
  return (
    <li className={`ranking__row ${user.blocked ? 'ranking__row--blocked' : ''}`}>
      <span className="ranking__main">
        <span className="ranking__name">
          {user.username}
          {user.role === 'admin' && <span className="ranking__you"> · admin</span>}
          {user.blocked && <span className="ranking__blocked"> · bloquejat</span>}
        </span>
        <span className="ranking__meta">
          Reputació {formatReputation(user.reputation)} · {user.reports} reports · {user.hits}/{user.evaluated} encerts
        </span>
      </span>
      {user.role !== 'admin' && (
        <button
          type="button"
          className={`button button-small ${user.blocked ? '' : 'button-danger'}`}
          disabled={busy}
          onClick={onToggle}
        >
          {user.blocked ? (
            <>
              <ShieldCheck size={14} aria-hidden="true" /> Desbloquejar
            </>
          ) : (
            <>
              <ShieldBan size={14} aria-hidden="true" /> Bloquejar
            </>
          )}
        </button>
      )}
    </li>
  )
}

const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'No s’ha pogut fer. Torna-ho a provar.'

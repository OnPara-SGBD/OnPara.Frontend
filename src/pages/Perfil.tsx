import { ChevronRight, Cpu, LogOut, ShieldCheck, TrendingUp, Trophy } from 'lucide-react'
import { Link } from 'react-router'

import type { Movement, Profile } from '../api/usuaris'
import { useProfile, useSession } from '../hooks/useSession'
import { formatDay, formatDelta, formatReputation, initials, ordinal } from '../lib/format'
import '../styles/usuaris.css'

type Level = Profile['reputation']['level']

// Com es diu cada nivell a la pantalla (el calcula el backend a partir del número)
const LEVEL_LABEL: Record<Level, string> = {
  nou: 'Viatger nou',
  poc_fiable: 'Poc fiable',
  mitja: 'Fiabilitat mitjana',
  fiable: 'Viatger fiable',
  molt_fiable: 'Molt fiable',
}

// Pantalla 7 · Perfil i reputació (Bloc 4 · RF-23, RF-27, RF-28)
export function PerfilPage() {
  const { user, isLoading, signOut } = useSession()
  const profile = useProfile()

  if (isLoading) {
    return (
      <main className="page">
        <p className="subtitle">Carregant…</p>
      </main>
    )
  }

  if (!user) {
    return (
      <main className="page">
        <h1 className="title">Perfil</h1>
        <section className="card stack">
          <p className="card__lead">Entra per veure la teva reputació i fer reports.</p>
          <p className="subtitle">Els teus reports només compten si saben qui els ha fet.</p>
          <Link to="/login" className="button button-primary">
            Entrar o crear un compte
          </Link>
        </section>
      </main>
    )
  }

  const data = profile.data

  return (
    <main className="page">
      <header className="profile-head">
        <span className="avatar avatar--lg">{initials(user.username)}</span>
        <div className="profile-head__text">
          <p className="profile-head__name">{user.username}</p>
          <p className="subtitle">
            {data?.main_route
              ? `Viatja sobretot a la ${data.main_route}`
              : user.role === 'admin'
                ? 'Administrador'
                : 'Encara no ha guardat cap viatge'}
          </p>
        </div>
        <button type="button" className="icon-button" onClick={signOut} aria-label="Tancar la sessió">
          <LogOut size={18} aria-hidden="true" />
        </button>
      </header>

      {profile.isError && <p className="form-error">No s'ha pogut carregar el perfil. Torna-ho a provar d'aquí a una estona.</p>}

      {data && (
        <>
          <section className="card-dark reputation-card" aria-label="Reputació">
            <div className="reputation-card__top">
              <span className="reputation-card__label">Reputació</span>
              <span className={`level-badge level-badge--${data.reputation.level}`}>
                {LEVEL_LABEL[data.reputation.level]}
              </span>
            </div>
            <p className="reputation-card__value mono">{formatReputation(data.reputation.value)}</p>
            <div
              className="reputation-bar"
              role="meter"
              aria-label="Reputació de 0 a 1"
              aria-valuemin={0}
              aria-valuemax={1}
              aria-valuenow={data.reputation.value}
            >
              <span style={{ width: `${Math.round(data.reputation.value * 100)}%` }} />
            </div>
            <div className="reputation-scale" aria-hidden="true">
              <span>0 · poc fiable</span>
              <span>0,5 · nou</span>
              <span>1 · molt fiable</span>
            </div>
            <p className="reputation-card__formula">
              (<b>{data.reputation.hits}</b> encerts + 1) / (<b>{data.reputation.evaluated}</b> reports comprovats + 2)
            </p>
            {(data.rank || data.reputation.next_level) && (
              <ul className="reputation-facts">
                {data.rank && (
                  <li>
                    <Trophy size={16} aria-hidden="true" />
                    <Link to="/ranking" className="reputation-facts__link">
                      <b>{ordinal(data.rank.position)}</b> de {data.rank.total} viatgers al rànquing
                    </Link>
                  </li>
                )}
                {data.reputation.next_level && data.reputation.hits_to_next && (
                  <li>
                    <TrendingUp size={16} aria-hidden="true" />
                    <span>
                      <b>{data.reputation.hits_to_next}</b> encerts seguits més per ser{' '}
                      {LEVEL_LABEL[data.reputation.next_level].toLowerCase()}
                    </span>
                  </li>
                )}
              </ul>
            )}
          </section>

          <section className="stat-row" aria-label="Estadístiques">
            <Stat value={data.stats.reports} label="reports" />
            <Stat value={data.stats.hits} label="encerts" />
            <Stat value={data.stats.gps_verified} label="verificats GPS" />
          </section>

          <section>
            <h2 className="section-title">Darrers moviments</h2>
            {data.movements.length > 0 ? (
              <ul className="movements">
                {data.movements.map((m, i) => (
                  <MovementRow key={i} movement={m} />
                ))}
              </ul>
            ) : (
              <p className="subtitle">
                Quan Renfe o altres viatgers comprovin els teus reports, aquí veuràs com et canvia la reputació.
              </p>
            )}
          </section>
        </>
      )}

      <nav className="profile-links" aria-label="Més">
        <Link to="/ranking" className="button">
          <span className="profile-links__label">
            <Trophy size={18} aria-hidden="true" /> Rànquings de viatgers i trens
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
        {user.role === 'admin' && (
          <Link to="/admin" className="button">
            <span className="profile-links__label">
              <ShieldCheck size={18} aria-hidden="true" /> Moderació
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        )}
        {user.role === 'admin' && (
          <Link to="/admin/redis" className="button">
            <span className="profile-links__label">
              <Cpu size={18} aria-hidden="true" /> Sota el capó: Redis en directe
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        )}
      </nav>

      <button type="button" className="button" onClick={signOut}>
        Tancar la sessió
      </button>
    </main>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="stat">
      <p className="stat__value mono">{value}</p>
      <p className="stat__label">{label}</p>
    </div>
  )
}

function MovementRow({ movement }: { movement: Movement }) {
  const trip = [movement.route, movement.departure].filter(Boolean).join(' ')
  return (
    <li className="movement">
      <span className={`movement__delta mono ${movement.delta > 0 ? 'movement__delta--up' : 'movement__delta--down'}`}>
        {formatDelta(movement.delta)}
      </span>
      <div>
        <p className="movement__reason">{movement.reason}</p>
        <p className="movement__meta">{[trip, formatDay(movement.day)].filter(Boolean).join(' · ')}</p>
      </div>
    </li>
  )
}

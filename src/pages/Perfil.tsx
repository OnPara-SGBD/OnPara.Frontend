import { BadgeCheck, ChevronRight, Cpu, Flag, LogOut, MapPin, ShieldCheck, Target, TrendingUp, Trophy } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { canWatchRedis } from '../api/monitor'
import type { Movement, Profile } from '../api/usuaris'
import { useProfile, useSession } from '../hooks/useSession'
import { formatDay, formatDelta, formatReputation, initials, ordinal } from '../lib/format'
import '../styles/perfil.css'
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

/**
 * La reputació com un anell de 0 a 1, com el de l'activitat del rellotge: es llegeix d'un cop
 * d'ull i el número de dins és el valor exacte (mai només el color).
 */
function ReputationRing({ value }: { value: number }) {
  const radius = 52
  const circumference = 2 * Math.PI * radius
  return (
    <div className="rep-ring" role="meter" aria-label="Reputació de 0 a 1" aria-valuemin={0} aria-valuemax={1} aria-valuenow={value}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={radius} className="rep-ring__track" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          className="rep-ring__value"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value)}
        />
      </svg>
      <span className="rep-ring__number mono">{formatReputation(value)}</span>
      <span className="rep-ring__caption">reputació</span>
    </div>
  )
}

// Pantalla 7 · Perfil i reputació (Bloc 4 · RF-23, RF-27, RF-28)
export function PerfilPage() {
  const { user, isLoading, signOut } = useSession()
  const profile = useProfile()

  if (isLoading) {
    return (
      <main className="page page--wide">
        <div className="skeleton" style={{ height: 200 }} aria-label="Carregant" />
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
  const accuracy = data && data.reputation.evaluated > 0 ? Math.round((data.reputation.hits / data.reputation.evaluated) * 100) : null

  return (
    <main className="page page--wide">
      <section className="profile-hero" aria-label="El teu perfil">
        <div className="profile-hero__who">
          <span className="avatar profile-hero__avatar">{initials(user.username)}</span>
          <div>
            <h1 className="profile-hero__name">{user.username}</h1>
            <p className="profile-hero__meta">
              {user.role === 'admin'
                ? 'Administrador'
                : data?.main_route
                  ? `Viatja sobretot a la ${data.main_route}`
                  : 'Encara no ha guardat cap viatge'}
            </p>
            {data && (
              <span className={`level-badge level-badge--${data.reputation.level}`}>
                {data.reputation.level === 'fiable' || data.reputation.level === 'molt_fiable' ? (
                  <BadgeCheck size={14} aria-hidden="true" />
                ) : null}
                {LEVEL_LABEL[data.reputation.level]}
              </span>
            )}
          </div>
        </div>
        {data && <ReputationRing value={data.reputation.value} />}
      </section>

      {profile.isError && <p className="form-error">No s'ha pogut carregar el perfil. Torna-ho a provar d'aquí a una estona.</p>}
      {profile.isPending && <div className="skeleton" style={{ height: 240 }} aria-label="Carregant el perfil" />}

      {data && (
        <div className="two-cols">
          <div>
            <section className="stat-grid" aria-label="Les teves xifres">
              <Stat icon={<Flag size={18} />} value={data.stats.reports} label="Reports fets" />
              <Stat icon={<Target size={18} />} value={data.stats.hits} label="Encerts" />
              <Stat icon={<TrendingUp size={18} />} value={accuracy === null ? '—' : `${accuracy}%`} label="Percentatge d’encert" />
              <Stat icon={<MapPin size={18} />} value={data.stats.gps_verified} label="Des del tren (GPS)" />
            </section>

            <section className="card rep-explain" aria-labelledby="rep-title">
              <h2 id="rep-title" className="card-title">
                Com es calcula la reputació
              </h2>
              <p className="subtitle">
                Quan Renfe o altres viatgers confirmen un report teu, és un encert. Com més alta és, més pesen els teus
                reports per decidir si una incidència és fiable.
              </p>
              <p className="rep-explain__formula mono">
                (<b>{data.reputation.hits}</b> encerts + 1) ÷ (<b>{data.reputation.evaluated}</b> comprovats + 2) ={' '}
                <b>{formatReputation(data.reputation.value)}</b>
              </p>
              <div className="rep-scale" aria-hidden="true">
                <div className="rep-scale__bar">
                  <span style={{ left: `${Math.round(data.reputation.value * 100)}%` }} />
                </div>
                <div className="rep-scale__labels">
                  <span>0 · poc fiable</span>
                  <span>0,5 · nou</span>
                  <span>1 · molt fiable</span>
                </div>
              </div>
              {(data.rank || data.reputation.next_level) && (
                <ul className="rep-facts">
                  {data.rank && (
                    <li>
                      <Trophy size={16} aria-hidden="true" />
                      <Link to="/ranking">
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
          </div>

          <div className="two-cols__side">
            <section className="card" aria-labelledby="moves-title">
              <h2 id="moves-title" className="card-title">
                Darrers moviments
              </h2>
              {data.movements.length > 0 ? (
                <ul className="timeline">
                  {data.movements.map((m, i) => (
                    <MovementRow key={i} movement={m} />
                  ))}
                </ul>
              ) : (
                <p className="subtitle">
                  Quan Renfe o altres viatgers comprovin els teus reports, aquí veuràs per què et puja o et baixa la
                  reputació.
                </p>
              )}
            </section>

            <nav className="card menu-list" aria-label="Més">
              <Link to="/ranking" className="menu-list__item">
                <Trophy size={18} aria-hidden="true" /> Rànquings de viatgers i trens
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
              {user.role === 'admin' && (
                <Link to="/admin" className="menu-list__item">
                  <ShieldCheck size={18} aria-hidden="true" /> Moderació
                  <ChevronRight size={18} aria-hidden="true" />
                </Link>
              )}
              {canWatchRedis(user) && (
                <Link to="/admin/redis" className="menu-list__item">
                  <Cpu size={18} aria-hidden="true" /> Sota el capó: Redis en directe
                  <ChevronRight size={18} aria-hidden="true" />
                </Link>
              )}
              <button type="button" className="menu-list__item menu-list__item--danger" onClick={signOut}>
                <LogOut size={18} aria-hidden="true" /> Tancar la sessió
              </button>
            </nav>
          </div>
        </div>
      )}
    </main>
  )
}

function Stat({ icon, value, label }: { icon: ReactNode; value: number | string; label: string }) {
  return (
    <div className="stat-tile">
      <span className="stat-tile__icon" aria-hidden="true">
        {icon}
      </span>
      <span className="stat-tile__value mono">{value}</span>
      <span className="stat-tile__label">{label}</span>
    </div>
  )
}

function MovementRow({ movement }: { movement: Movement }) {
  const trip = [movement.route, movement.departure].filter(Boolean).join(' ')
  const up = movement.delta > 0
  return (
    <li className="timeline__item">
      <span className={`timeline__delta mono ${up ? 'timeline__delta--up' : 'timeline__delta--down'}`}>
        {formatDelta(movement.delta)}
      </span>
      <div>
        <p className="timeline__reason">{movement.reason}</p>
        <p className="timeline__meta">{[trip, formatDay(movement.day)].filter(Boolean).join(' · ')}</p>
      </div>
    </li>
  )
}

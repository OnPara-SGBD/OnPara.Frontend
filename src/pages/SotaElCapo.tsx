import {
  Activity,
  BadgeCheck,
  Bell,
  CalendarClock,
  ChartColumn,
  Clock,
  Eye,
  History,
  Hourglass,
  Inbox,
  Map as MapIcon,
  Megaphone,
  Pause,
  Play,
  Radio,
  Search,
  ShieldCheck,
  ThumbsUp,
  Ticket,
  TrainFront,
  Trash2,
  Trophy,
  UserRound,
  Wifi,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'

import { canWatchRedis, type CompareResult, type Kind, type Overview, type Story } from '../api/monitor'
import { PageHeader } from '../components/PageHeader'
import { useRedisMonitor, type FeedEvent } from '../hooks/useRedisMonitor'
import { useSession } from '../hooks/useSession'
import '../styles/capo.css'

// Bloc 4 · "Sota el capó": per projectar a la demo. Cada ordre que rep Redis s'encén al mapa
// (de qui l'envia a l'estructura que toca) i surt explicada a la llista. Per als administradors
// i el compte de demo, perquè a la presentació s'hi pugui entrar amb el botó de demo.

const KIND_LABEL: Record<Kind, string> = {
  stream: 'Stream',
  hash: 'Hash',
  zset: 'Sorted Set',
  set: 'Set',
  geo: 'GEO',
  ts: 'Time Series',
  pubsub: 'Pub/Sub',
  string: 'String',
  search: 'Search',
  list: 'List',
  other: 'Altres',
}

interface Tile {
  id: string
  kind: Kind
  bloc: number
  key: string
  title: string
  why: string
  commands: string
  stat: (o: Overview) => string
}

const num = new Intl.NumberFormat('ca')
const stream = (o: Overview, key: string) => o.streams.find((s) => s.key === key)
// Si un worker s'atura, el seu grup es queda enrere: "live: 240 per llegir". Quan torna, els recupera.
const streamStat = (o: Overview, key: string) => {
  const s = stream(o, key)
  if (!s) return '—'
  const behind = s.groups.filter((g) => (g.lag ?? 0) + g.pending > 0)
  const state = s.groups.length === 0
    ? 'cap grup encara'
    : behind.length === 0
      ? `${s.groups.length} grups al dia`
      : behind.map((g) => `${g.name}: ${num.format((g.lag ?? 0) + g.pending)} per llegir`).join(' · ')
  return `${num.format(s.length)} missatges · ${state}`
}
const minutes = (seconds: number | null | undefined) =>
  seconds == null ? '' : seconds <= 60 ? ' · el següent ja toca' : ` · el següent d'aquí a ${Math.round(seconds / 60)} min`

const TILES: Tile[] = [
  {
    id: 'stream:feed',
    kind: 'stream',
    bloc: 1,
    key: 'stream:feed',
    title: 'Dades de Renfe',
    why: 'Cua amb cada dada que arriba de Renfe. Cada worker (directe, avisos, històric) la llegeix al seu ritme amb el seu consumer group. Si un cau, quan torna continua on era: els missatges no es perden fins que fa XACK.',
    commands: 'XADD · XREADGROUP · XACK',
    stat: (o) => streamStat(o, 'stream:feed'),
  },
  {
    id: 'train',
    kind: 'hash',
    bloc: 1,
    key: 'train:{trip_id}',
    title: 'Tren en directe',
    why: "L'estat de cada tren (retard, parada, posició) en un Hash: es llegeix sencer amb una sola ordre. Caduca sol al cap de 2 hores: si Renfe deixa de parlar d'un tren, desapareix sense que ningú l'hagi d'esborrar.",
    commands: 'HSET · HGETALL · EXPIRE',
    stat: (o) =>
      o.trains.live > 0
        ? `${o.trains.live} trens · el primer caduca d'aquí a ${Math.round((o.trains.example_ttl ?? 0) / 60)} min`
        : 'Cap tren en directe ara',
  },
  {
    id: 'trains:geo',
    kind: 'geo',
    bloc: 1,
    key: 'trains:geo',
    title: 'On és cada tren',
    why: "La posició de cada tren. GEOSEARCH troba els trens que hi ha a menys de 200 m d'un viatger, per verificar que de debò hi ha pujat.",
    commands: 'GEOADD · GEOSEARCH',
    stat: (o) => `${o.trains.geo} trens al mapa`,
  },
  {
    id: 'seen',
    kind: 'set',
    bloc: 1,
    key: 'trains:seen · alerts:seen',
    title: 'Ja vistos',
    why: "Dos Sets per no repetir res. Els trens de l'última volta: amb SDIFF es veu quins han desaparegut del feed, és a dir, que han acabat. I els avisos de Renfe ja enviats: SADD respon 0 si ja hi era, i l'avís no s'envia dues vegades.",
    commands: 'SADD · SDIFF · RENAME',
    stat: (o) => (o.seen ? `${o.seen.trains} trens a l'última volta · ${o.seen.alerts} avisos vistos` : '—'),
  },
  {
    id: 'heartbeat',
    kind: 'string',
    bloc: 1,
    key: 'ingest:heartbeat',
    title: 'Recol·lector viu',
    why: "A cada volta, el recol·lector hi escriu l'hora amb SET … EX 90. Si deixa de funcionar, la clau caduca sola i l'app sap que les dades de Renfe ja no són fresques, sense cap procés que ho vigili.",
    commands: 'SET EX · GET',
    stat: (o) =>
      o.heartbeat === undefined
        ? '—'
        : o.heartbeat.ttl
          ? `Viu · la marca caduca d'aquí a ${o.heartbeat.ttl} s`
          : 'Sense senyal: el recol·lector no respon',
  },
  {
    id: 'search',
    kind: 'search',
    bloc: 2,
    key: 'idx:stations · station:{id}',
    title: 'Cerca d’estacions',
    why: "Índex de Redis Search sobre la fitxa (Hash) de cada estació: troba «Barna Sants» o «girona» encara que no s'escrigui exactament igual, i les estacions més properes a on ets. Respon a cada tecla.",
    commands: 'FT.SEARCH · FT.AGGREGATE · HSET',
    stat: (o) => (o.trips ? `${num.format(o.trips.stations)} estacions indexades` : '—'),
  },
  {
    id: 'searches',
    kind: 'zset',
    bloc: 2,
    key: 'stations:popular · user:{id}:searches',
    title: 'Cerques',
    why: "Dos Sorted Sets: el rànquing de les estacions més buscades (ZINCRBY suma un punt i l'ordre es manté sol) i els trajectes que ha buscat cada usuari, ordenats per hora.",
    commands: 'ZINCRBY · ZADD · ZREVRANGE',
    stat: (o) => (o.trips ? `${o.trips.popular} estacions al rànquing · ${o.trips.recent_searches} usuaris amb cerques` : '—'),
  },
  {
    id: 'cache',
    kind: 'string',
    bloc: 2,
    key: 'cache:trips:{…} · cache:map:lines',
    title: 'Memòria cau',
    why: "La resposta a «quins trens van de Girona a Sants avui» es guarda 6 hores (SET … EX): la propera persona la té a l'instant, sense preguntar a PostgreSQL. La clau porta la versió de l'horari: quan Renfe en publica un de nou, les respostes velles ja no es fan servir.",
    commands: 'GET · SET EX',
    stat: (o) => (o.trips ? `${o.trips.cached} cerques guardades${o.trips.version ? ` · horari ${o.trips.version.slice(0, 6)}` : ''}` : '—'),
  },
  {
    id: 'reminders:due',
    kind: 'zset',
    bloc: 2,
    key: 'reminders:due',
    title: 'Avisos programats',
    why: "Cada tren de la cartera programa un avís abans de sortir. La puntuació és l'hora en què s'ha d'enviar: el worker de recordatoris només agafa els que ja toquen (ZRANGEBYSCORE), com fa la cua de reputació.",
    commands: 'ZADD · ZRANGEBYSCORE · ZREM',
    stat: (o) => (o.trips ? (o.trips.reminders ? `${o.trips.reminders} avisos${minutes(o.trips.reminders_next_in_s)}` : 'Cap avís programat') : '—'),
  },
  {
    id: 'avisos',
    kind: 'list',
    bloc: 2,
    key: 'avisos:{user}',
    title: 'Bústia d’avisos',
    why: "Els últims avisos de cada usuari en una List: LPUSH posa el nou al davant i LTRIM en deixa només els últims. A més, s'envien a l'instant pel canal user:{id}:avisos, i la bústia caduca sola al cap de 2 dies.",
    commands: 'LPUSH · LTRIM · LRANGE',
    stat: (o) => (o.trips ? `${o.trips.inboxes} bústies` : '—'),
  },
  {
    id: 'marks',
    kind: 'string',
    bloc: 2,
    key: 'user:{id}:counted · habituals · scans',
    title: 'Marques que caduquen',
    why: "Petites marques amb SET NX EX: «aquesta cerca ja s'ha comptat», «avui ja s'han posat els trens habituals a la cartera», «bitllets escanejats aquesta hora». NX vol dir que només la posa el primer, i caduquen soles: no cal netejar res.",
    commands: 'SET NX EX · INCR',
    stat: (o) => (o.trips ? `${o.trips.marks} marques vives` : '—'),
  },
  {
    id: 'stream:reports',
    kind: 'stream',
    bloc: 3,
    key: 'stream:reports',
    title: 'Reports nous',
    why: "Cua dels reports nous. L'API hi escriu i respon a l'instant al mòbil; el worker de reputació el comprova després, pel seu compte.",
    commands: 'XADD · XREADGROUP · XACK',
    stat: (o) => streamStat(o, 'stream:reports'),
  },
  {
    id: 'incident',
    kind: 'hash',
    bloc: 3,
    key: 'incident:{id}',
    title: 'Report en directe',
    why: 'Cada report amb la categoria, els vots i l’estat. HINCRBY suma els vots de manera atòmica: si dos viatgers voten alhora, no se’n perd cap.',
    commands: 'HSET · HINCRBY · HGETALL',
    stat: (o) => `${o.reports.incidents} reports actius`,
  },
  {
    id: 'trip-reports',
    kind: 'zset',
    bloc: 3,
    key: 'trip:{id}:reports',
    title: 'Reports de cada tren',
    why: "Els reports de cada tren ordenats per hora (la puntuació és l'hora). Treure els més nous és immediat, i la llista caduca sola al cap de 6 hores.",
    commands: 'ZADD · ZRANGE',
    stat: (o) => `${o.reports.trip_lists} trens amb reports`,
  },
  {
    id: 'riders',
    kind: 'set',
    bloc: 3,
    key: 'trip:{id}:riders',
    title: 'Viatgers a bord',
    why: 'Els viatgers que han pujat al tren. Un Set no repeteix: si algú prem «He pujat» dues vegades, compta una.',
    commands: 'SADD · SCARD',
    stat: (o) => `${o.reports.riders} trens amb viatgers`,
  },
  {
    id: 'ratelimit',
    kind: 'string',
    bloc: 3,
    key: 'ratelimit:{user}',
    title: 'Antispam',
    why: 'Un comptador de reports per usuari (INCR) que caduca als 10 minuts (EXPIRE). Limitar el spam sense cap taula ni cap neteja.',
    commands: 'INCR · EXPIRE',
    stat: (o) => `${o.reports.ratelimits} comptadors vius`,
  },
  {
    id: 'rep:ranking',
    kind: 'zset',
    bloc: 4,
    key: 'rep:ranking',
    title: 'Rànquing de reputació',
    why: "La reputació de cada usuari en un Sorted Set. Redis el manté ordenat en tot moment: la posició d'algú (ZREVRANK) es troba directament, encara que hi hagi milions d'usuaris.",
    commands: 'ZADD · ZREVRANK · ZREVRANGE',
    stat: (o) =>
      o.ranking.top.length
        ? `${o.ranking.total} viatgers · 1r ${o.ranking.top[0].username} ${o.ranking.top[0].reputation.toFixed(2).replace('.', ',')}`
        : `${o.ranking.total} viatgers`,
  },
  {
    id: 'rep:pending',
    kind: 'zset',
    bloc: 4,
    key: 'rep:pending',
    title: 'Reports per comprovar',
    why: "Cua de reports ordenada per quan toca comprovar-los (la puntuació és l'hora). El worker només agafa els que ja han vençut.",
    commands: 'ZADD · ZRANGE BYSCORE · ZREM',
    stat: (o) =>
      o.pending.total
        ? `${o.pending.total} a la cua · el següent d'aquí a ${o.pending.next_in_s ?? 0} s`
        : 'Cua buida',
  },
  {
    id: 'ts',
    kind: 'ts',
    bloc: 4,
    key: 'ts:delay:{trip_id}',
    title: 'Històric de retards',
    why: 'El retard de cada tren al llarg del temps. Redis calcula el màxim o la mitjana per hores (TS.RANGE … AGGREGATION) i esborra sol les mostres de fa més de 90 dies.',
    commands: 'TS.ADD · TS.RANGE · TS.MRANGE',
    stat: (o) => `${num.format(o.series.samples)} mostres en ${o.series.count} trens`,
  },
  {
    id: 'pubsub',
    kind: 'pubsub',
    bloc: 3,
    key: 'trip:{id} · trains:all · user:{id}:avisos',
    title: 'Avisos en directe',
    why: "Quan passa alguna cosa, es publica al canal que toca (un tren, el mapa o un usuari) i Redis l'envia a l'instant a tots els mòbils que l'escolten (per WebSocket). Ningú ha de tornar a preguntar.",
    commands: 'PUBLISH · SUBSCRIBE',
    stat: (o) => `${o.pubsub.listeners} connexions escoltant`,
  },
]

const ACTORS = {
  left: [
    { id: 'mobils', name: 'Mòbils', detail: 'Reben els avisos per WebSocket', bloc: null },
    { id: 'api', name: 'API', detail: "Les crides de l'app", bloc: null },
    { id: 'ingest', name: 'Recol·lector', detail: 'Llegeix Renfe cada 30 s', bloc: 1 },
    { id: 'horari', name: "Càrrega de l'horari", detail: "L'horari oficial, cada dia", bloc: 2 },
  ],
  right: [
    { id: 'live', name: 'Worker en directe', detail: 'Estat i posició dels trens', bloc: 1 },
    { id: 'notifier', name: "Worker d'avisos", detail: 'Avisa dels canvis de retard', bloc: 3 },
    { id: 'history', name: "Worker d'històric", detail: 'Guarda els retards', bloc: 4 },
    { id: 'reputation', name: 'Worker de reputació', detail: 'Comprova els reports', bloc: 4 },
    { id: 'reminders', name: 'Worker de recordatoris', detail: 'Avisa abans que surti el tren', bloc: 2 },
    { id: 'habituals', name: 'Job dels habituals', detail: 'Omple la cartera cada dia', bloc: 2 },
  ],
}

export function SotaElCapoPage() {
  const { user, isLoading } = useSession()
  const [showQuiet, setShowQuiet] = useState(false)
  const [showCommands, setShowCommands] = useState(false)
  const now = useNow()
  const [selected, setSelected] = useState<Tile | null>(null)
  const board = useRef<HTMLDivElement>(null)
  const showQuietRef = useRef(showQuiet)

  useEffect(() => {
    showQuietRef.current = showQuiet
  }, [showQuiet])

  const animate = useCallback((batch: FeedEvent[]) => {
    const area = board.current
    if (!area) return
    const visible = batch.filter((e) => (showQuietRef.current || !e.quiet) && e.client !== 'redisinsight').slice(-10)
    const node = (id: string) => area.querySelector<HTMLElement>(`[data-node="${id}"]`) ?? undefined
    for (const event of visible) {
      const tile = event.family ? node(`tile:${event.family}`) : undefined
      const actor = node(`actor:${event.client}`)
      flash(tile)
      flash(actor)
      const label = tile?.querySelector('.capo-tile__last')
      if (label) label.textContent = `Última: ${event.command}`
      if (tile && actor) packet(area, event.write ? actor : tile, event.write ? tile : actor, event.kind)
      if (event.command === 'PUBLISH' && tile) {
        const phones = node('actor:mobils')
        flash(phones)
        if (phones) packet(area, tile, phones, 'pubsub')
      }
    }
  }, [])

  const monitor = useRedisMonitor(animate)

  if (isLoading) return null
  if (!canWatchRedis(user)) return <Navigate to="/perfil" replace />

  const stories = monitor.stories.filter((story) => showQuiet || !story.quiet)
  const running = new Set(Object.keys(monitor.services))

  return (
    <main className="capo">
      <div className="capo__head">
        <PageHeader title="Sota el capó" subtitle="Què fa Redis mentre feu servir l'app, en directe" />
        <div className="capo__status">
          <span className={`capo-dot capo-dot--${monitor.status === 'connectat' ? 'on' : 'off'}`} />
          {monitor.status === 'connectat'
            ? `${monitor.overview?.redis.ops_per_sec ?? 0} ordres/s`
            : monitor.status === 'sense permís'
              ? 'Només per a administradors i el compte de demo'
              : 'Connectant…'}
        </div>
      </div>

      <div className="capo__layout">
        <section className="capo-board" ref={board} aria-label="Mapa de Redis">
          <div className="capo-col">
            <h2 className="capo-col__title">Qui hi parla</h2>
            {ACTORS.left.map((a) => (
              <Actor key={a.id} {...a} on={a.id === 'mobils' || running.has(a.id)} />
            ))}
          </div>

          <div className="capo-redis">
            <h2 className="capo-col__title">Redis {monitor.overview && <span>{monitor.overview.redis.version}</span>}</h2>
            <div className="capo-tiles">
              {TILES.map((tile) => (
                <button
                  type="button"
                  key={tile.id}
                  data-node={`tile:${tile.id}`}
                  className={`capo-tile capo-k-${tile.kind}`}
                  onClick={() => setSelected(tile)}
                >
                  <span className="capo-tile__top">
                    <span className="capo-chip">{KIND_LABEL[tile.kind]}</span>
                    <span className="capo-bloc">B{tile.bloc}</span>
                  </span>
                  <span className="capo-tile__title">{tile.title}</span>
                  <code className="capo-tile__key">{tile.key}</code>
                  <span className="capo-tile__stat">{monitor.overview ? tile.stat(monitor.overview) : '…'}</span>
                  <span className="capo-tile__last" aria-hidden="true" />
                </button>
              ))}
            </div>
            {monitor.overview && (
              <p className="capo-redis__foot">
                {num.format(monitor.overview.redis.keys)} claus · {monitor.overview.redis.memory} de memòria ·{' '}
                {monitor.overview.redis.clients} connexions
              </p>
            )}
          </div>

          <div className="capo-col">
            <h2 className="capo-col__title">Workers</h2>
            {ACTORS.right.map((a) => (
              <Actor key={a.id} {...a} on={running.has(a.id)} />
            ))}
          </div>
        </section>

        <section className="capo-feed" aria-label="Què està passant">
          <div className="capo-feed__head">
            <div className="capo-feed__heading">
              <h2 className="capo-feed__title">Què està passant</h2>
              <p className="capo-feed__hint">
                Cada targeta és una cosa que ha passat: algú que fa servir l'app, o les dades de Renfe que arriben cada
                30 s. A sota, els passos que fa Redis per fer-ho possible.
              </p>
            </div>
            <button
              type="button"
              className="capo-icon"
              onClick={() => monitor.setPaused(!monitor.paused)}
              aria-label={monitor.paused ? 'Continua' : 'Pausa'}
            >
              {monitor.paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
            <button type="button" className="capo-icon" onClick={monitor.clear} aria-label="Buida la llista">
              <Trash2 size={16} />
            </button>
          </div>
          <div className="capo-feed__options">
            <label className="capo-toggle">
              <input type="checkbox" checked={showCommands} onChange={(e) => setShowCommands(e.target.checked)} />
              Mostra les ordres de Redis
            </label>
            <label className="capo-toggle">
              <input type="checkbox" checked={showQuiet} onChange={(e) => setShowQuiet(e.target.checked)} />
              Mostra quan els workers miren si tenen feina
            </label>
          </div>
          {stories.length === 0 ? (
            <p className="capo-empty">
              Fes servir l'app en un altre mòbil o pestanya (busca un trajecte, obre un tren, fes un report, vota...) i
              aquí veuràs què passa. Cada 30 s també hi surten les dades noves de Renfe.
            </p>
          ) : (
            <ol className="capo-feed__list">
              {stories.map((story) => (
                <StoryCard key={story.id} story={story} now={now} showCommands={showCommands} />
              ))}
            </ol>
          )}
        </section>
      </div>

      <WhyRedis monitor={monitor} />

      {selected && (
        <div className="capo-detail" role="dialog" aria-label={selected.title} onClick={() => setSelected(null)}>
          <div className={`capo-detail__card capo-k-${selected.kind}`} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="capo-icon capo-detail__close" onClick={() => setSelected(null)} aria-label="Tanca">
              <X size={18} />
            </button>
            <span className="capo-tile__top">
              <span className="capo-chip">{KIND_LABEL[selected.kind]}</span>
              <span className="capo-bloc">Bloc {selected.bloc}</span>
            </span>
            <h3 className="capo-detail__title">{selected.title}</h3>
            <code className="capo-tile__key">{selected.key}</code>
            <p className="capo-detail__why">{selected.why}</p>
            <p className="capo-detail__cmds">
              Ordres: <code>{selected.commands}</code>
            </p>
            {monitor.overview && <p className="capo-detail__stat">Ara: {selected.stat(monitor.overview)}</p>}
          </div>
        </div>
      )}
    </main>
  )
}

function Actor(props: { id: string; name: string; detail: string; bloc: number | null; on: boolean }) {
  return (
    <div data-node={`actor:${props.id}`} className={`capo-actor ${props.on ? '' : 'capo-actor--off'}`}>
      <span className="capo-actor__name">
        {props.name}
        {props.bloc && <span className="capo-bloc">B{props.bloc}</span>}
      </span>
      <span className="capo-actor__detail">{props.on ? props.detail : 'Encara no està engegat'}</span>
    </div>
  )
}

// --- Una acció de l'app i els seus passos -----------------------------------------

const STORY_ICON: Record<string, LucideIcon> = {
  report: Megaphone,
  vote: ThumbsUp,
  check: BadgeCheck,
  pending: Hourglass,
  board: TrainFront,
  history: History,
  data: Radio,
  view: Eye,
  ranking: Trophy,
  profile: UserRound,
  chart: ChartColumn,
  connect: Wifi,
  moderation: ShieldCheck,
  wait: Clock,
  map: MapIcon,
  search: Search,
  ticket: Ticket,
  bell: Bell,
  inbox: Inbox,
  schedule: CalendarClock,
  other: Activity,
}

function StoryCard({ story, now, showCommands }: { story: Story; now: number; showCommands: boolean }) {
  const Icon = STORY_ICON[story.icon] ?? Activity
  const main = story.steps.find((s) => s.kind !== 'other')?.kind ?? 'other'
  return (
    <li className={`capo-story capo-k-${main} ${story.quiet ? 'capo-story--quiet' : ''}`}>
      <div className="capo-story__head">
        <span className="capo-story__icon" aria-hidden="true">
          <Icon size={18} />
        </span>
        <div>
          <p className="capo-story__title">{story.title}</p>
          <p className="capo-story__meta">
            {story.who} · {ago(now, story.t)}
          </p>
        </div>
      </div>
      <ol className="capo-steps">
        {story.steps.map((step, i) => (
          <li key={i} className={`capo-step capo-k-${step.kind}`}>
            <span className="capo-step__n">{i + 1}</span>
            <div className="capo-step__body">
              <p className="capo-step__text">
                {step.text}
                {step.count > 1 && <span className="capo-step__times"> ×{step.count}</span>}
              </p>
              {showCommands && (
                <code className="capo-step__cmds">
                  {step.commands.map((c, j) => (
                    <span key={j}>{c}</span>
                  ))}
                </code>
              )}
            </div>
            <span className="capo-chip">{KIND_LABEL[step.kind]}</span>
          </li>
        ))}
      </ol>
      <p className="capo-story__foot">
        {story.count === 1 ? '1 ordre' : `${story.count} ordres`} a Redis en{' '}
        {story.ms < 1 ? 'menys d’1 ms' : `${story.ms.toFixed(1).replace('.', ',')} ms`}
      </p>
    </li>
  )
}

// --- Per què Redis ---------------------------------------------------------------

const SIZES = [10_000, 100_000, 300_000]

function WhyRedis({ monitor }: { monitor: ReturnType<typeof useRedisMonitor> }) {
  const result = monitor.comparison
  return (
    <section className="capo-why" aria-label="Per què Redis">
      <div className="capo-why__intro">
        <h2 className="capo-why__title">Per què Redis i no només PostgreSQL?</h2>
        <p>
          La mateixa pregunta del rànquing, a les dues bases de dades, amb els mateixos usuaris inventats i un índex a
          PostgreSQL. Cada consulta es fa 200 vegades i es mostra el temps típic.
        </p>
        <div className="capo-why__buttons">
          {SIZES.map((size) => (
            <button
              key={size}
              type="button"
              className="button button-small"
              disabled={monitor.comparing !== null || monitor.status !== 'connectat'}
              onClick={() => monitor.compare(size)}
            >
              {monitor.comparing === size ? 'Mesurant…' : `${num.format(size)} usuaris`}
            </button>
          ))}
        </div>
        {monitor.compareFailed && <p className="form-error">No s’ha pogut fer la comparació.</p>}
      </div>

      {result && <CompareTable result={result} />}

      <div className="capo-why__list">
        <h3>El que Redis dona fet i PostgreSQL no porta de sèrie</h3>
        <ul>
          <Fact title="Dades que caduquen soles">
            L’estat dels trens, l’antispam i els reports desapareixen sols (EXPIRE). A PostgreSQL caldria una tasca que
            anés esborrant.
          </Fact>
          <Fact title="Cues amb consumer groups">
            Cada worker llegeix els Streams al seu ritme i, si cau, no perd res. A PostgreSQL s’hauria de fer a mà amb
            una taula de cua.
          </Fact>
          <Fact title="Rànquings sempre ordenats">
            El Sorted Set sap la posició de cadascú sense comptar: és la diferència que veus a la taula.
          </Fact>
          <Fact title="Sèries temporals">
            Agregació per hores i esborrat automàtic de les dades velles. A PostgreSQL caldria una extensió (TimescaleDB).
          </Fact>
          <Fact title="Tot en memòria">
            Respostes en dècimes de mil·lisegon, que és el que permet que la pantalla del tren s’actualitzi en directe.
          </Fact>
        </ul>
        <p className="capo-why__note">
          PostgreSQL continua sent la font de veritat: usuaris, horaris i l’historial de reputació s’hi guarden per
          sempre. Redis és la capa ràpida i en directe.
        </p>
      </div>
    </section>
  )
}

function CompareTable({ result }: { result: CompareResult }) {
  return (
    <div className="capo-compare">
      <p className="capo-compare__size">Amb {num.format(result.size)} usuaris al rànquing</p>
      {result.queries.map((q) => {
        const max = Math.max(q.redis.ms, q.postgres.ms)
        const faster = q.redis.ms < q.postgres.ms ? 'redis' : 'postgres'
        const ratio = Math.max(q.redis.ms, q.postgres.ms) / Math.max(Math.min(q.redis.ms, q.postgres.ms), 0.001)
        return (
          <div key={q.question} className="capo-compare__q">
            <p className="capo-compare__question">
              {q.question}
              <span>
                {ratio < 1.5
                  ? 'pràcticament igual'
                  : `${faster === 'redis' ? 'Redis' : 'PostgreSQL'} ${ratio.toFixed(ratio < 10 ? 1 : 0).replace('.', ',')} vegades més ràpid`}
              </span>
            </p>
            <Bar who="Redis" kind="redis" ms={q.redis.ms} max={max} command={q.redis.command} />
            <Bar who="PostgreSQL" kind="pg" ms={q.postgres.ms} max={max} command={q.postgres.command} />
          </div>
        )
      })}
      <p className="capo-why__note">
        Amb índex, PostgreSQL també treu de pressa els 10 primers. La diferència és la posició: PostgreSQL ha de comptar
        tots els usuaris que hi ha per davant, i com més n’hi ha, més triga. El Sorted Set de Redis la troba directament.
      </p>
    </div>
  )
}

function Bar({ who, kind, ms, max, command }: { who: string; kind: string; ms: number; max: number; command: string }) {
  return (
    <div className={`capo-bar capo-bar--${kind}`}>
      <span className="capo-bar__who">{who}</span>
      <span className="capo-bar__track">
        <span style={{ width: `${Math.max(2, (ms / max) * 100)}%` }} />
      </span>
      <span className="capo-bar__ms">{ms.toFixed(ms < 1 ? 2 : 1).replace('.', ',')} ms</span>
      <code className="capo-bar__cmd">{command}</code>
    </div>
  )
}

function Fact({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li>
      <b>{title}.</b> {children}
    </li>
  )
}

// --- Petites ajudes ------------------------------------------------------------------

/** "ara mateix", "fa 12 s", "fa 3 min" */
function ago(now: number, t: number) {
  const seconds = Math.max(0, Math.round(now / 1000 - t))
  if (seconds < 5) return 'ara mateix'
  if (seconds < 60) return `fa ${seconds} s`
  return `fa ${Math.floor(seconds / 60)} min`
}

/** L'hora actual, que s'actualitza cada segon (per als "fa 12 s"). */
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

function flash(el: HTMLElement | undefined) {
  if (!el) return
  el.classList.remove('is-hot')
  void el.offsetWidth // reinicia l'animació
  el.classList.add('is-hot')
}

/** Un punt que viatja de `from` a `to` dins del mapa. */
function packet(area: HTMLElement, from: HTMLElement, to: HTMLElement, kind: string) {
  if (area.querySelectorAll('.capo-packet').length > 24) return
  const box = area.getBoundingClientRect()
  const a = from.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  const x1 = a.left + a.width / 2 - box.left
  const y1 = a.top + a.height / 2 - box.top
  const x2 = b.left + b.width / 2 - box.left
  const y2 = b.top + b.height / 2 - box.top
  const mid = (x1 + x2) / 2
  const dot = document.createElement('span')
  dot.className = `capo-packet capo-k-${kind}`
  dot.style.offsetPath = `path('M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}')`
  dot.addEventListener('animationend', () => dot.remove())
  area.appendChild(dot)
}

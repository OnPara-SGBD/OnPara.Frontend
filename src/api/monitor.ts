// Bloc 4 · "Sota el capó": missatges del WebSocket /ws/redis (vegeu api/app/routers/monitor.py).

export type Kind = 'stream' | 'hash' | 'zset' | 'set' | 'geo' | 'ts' | 'pubsub' | 'string' | 'search' | 'list' | 'other'

/** Qui pot obrir la pantalla: els administradors i el compte de demo (el mateix que comprova l'API). */
export function canWatchRedis(user: { role: string; username: string } | null | undefined): boolean {
  return user?.role === 'admin' || user?.username === 'demo'
}

/** Una ordre que ha rebut Redis, ja explicada. */
export interface RedisEvent {
  t: number // hora (segons Unix)
  client: string // api, ingest, history, reputation, redisinsight, altres
  command: string
  key: string | null
  args: string
  family: string | null // la rajola de la pantalla
  kind: Kind
  bloc: number | null
  text: string
  write: boolean
  quiet: boolean // esperes periòdiques dels workers
}

export interface StreamInfo {
  key: string
  length: number
  groups: { name: string; consumers: number; pending: number; lag: number | null }[]
}

export interface Overview {
  redis: { version: string; keys: number; memory: string; ops_per_sec: number; clients: number }
  streams: StreamInfo[]
  ranking: { total: number; top: { username: string; reputation: number }[] }
  pending: { total: number; next_in_s: number | null }
  trains: { live: number; geo: number; example: string | null; example_ttl: number | null }
  reports: { incidents: number; trip_lists: number; riders: number; ratelimits: number }
  series: { count: number; samples: number }
  pubsub: { channels: number; listeners: number }
  seen?: { trains: number; alerts: number }
  heartbeat?: { ttl: number | null }
  trips?: {
    stations: number
    popular: number
    recent_searches: number
    cached: number
    version: string | null
    reminders: number
    reminders_next_in_s: number | null
    inboxes: number
    marks: number
  }
}

export interface CompareResult {
  size: number
  rounds: number
  queries: {
    question: string
    redis: { command: string; ms: number }
    postgres: { command: string; ms: number }
  }[]
}

/** Un pas d'una acció, explicat sense paraules tècniques. */
export interface StoryStep {
  text: string
  kind: Kind
  family: string | null
  count: number
  commands: string[] // les ordres de Redis de veritat
}

/** Una cosa que ha passat a l'app, amb les ordres de Redis agrupades. */
export interface Story {
  id: string
  t: number
  icon: string
  who: string
  client: string
  title: string
  steps: StoryStep[]
  ms: number
  count: number
  quiet: boolean
}

export type MonitorMessage =
  | { type: 'hello'; services: Record<string, string> }
  | { type: 'events'; events: RedisEvent[]; dropped: number }
  | { type: 'stories'; stories: Story[] }
  | ({ type: 'overview' } & Overview)
  | { type: 'compare_started'; size: number }
  | ({ type: 'compare' } & CompareResult)
  | { type: 'compare_error' }

// Bloc 2 · Avisos abans de sortir (RF-07): "El teu tren surt d'aquí 15 min · porta +7 min".
//
//   const { latest, dismiss } = useAvisos()
//
// Llegeix els últims de GET /avisos i obre el WebSocket /ws/avisos: el worker de l'API els
// publica a Redis (Pub/Sub user:{id}:avisos) i arriben aquí al moment. Si l'usuari ha donat
// permís, també surten com a notificació del navegador.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { getToken } from '../api/client'
import { avisosSocketUrl, getAvisos, type Avis } from '../api/trajectes'
import { useSession } from './useSession'

// Els avisos que l'usuari ha tancat, cadascun pel seu id. Tancar-ne un mostra el següent i el tancat
// ja no torna. (Abans es recordava només l'últim tancat i, amb dos avisos, en tancar l'un tornava l'altre.)
const SEEN_KEY = 'onpara.avis.tancats'
const SEEN_KEEP = 50 // només cal recordar els últims: els avisos de fa més de 3 hores ja no surten
const FRESH_MS = 3 * 3600 * 1000 // un avís de fa més de 3 hores ja no es mostra

function readDismissed(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]')
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

function notify(avis: Avis) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  try {
    new Notification(avis.title, { body: avis.body, tag: avis.id })
  } catch {
    // alguns mòbils només deixen notificar des del service worker: l'avís ja surt a la pantalla
  }
}

/** Demana permís per a les notificacions del navegador (quan l'usuari crea un habitual). */
export function askNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    void Notification.requestPermission()
  }
}

export function useAvisos() {
  const { isLoggedIn } = useSession()
  const queryClient = useQueryClient()
  const [dismissed, setDismissed] = useState(readDismissed)

  const { data: avisos = [] } = useQuery({ queryKey: ['avisos'], queryFn: getAvisos, enabled: isLoggedIn })

  useEffect(() => {
    const token = getToken()
    if (!isLoggedIn || !token) return
    let socket: WebSocket | null = null
    let retry: number | undefined
    let closed = false

    const connect = () => {
      socket = new WebSocket(avisosSocketUrl(token))
      socket.onmessage = (event) => {
        const avis = JSON.parse(String(event.data)) as Avis
        queryClient.setQueryData<Avis[]>(['avisos'], (old = []) => [avis, ...old.filter((a) => a.id !== avis.id)])
        // L'avís pot canviar el tren d'avui (retard, cancel·lació): es torna a llegir la cartera
        void queryClient.invalidateQueries({ queryKey: ['tickets'] })
        notify(avis)
      }
      socket.onclose = () => {
        if (!closed) retry = window.setTimeout(connect, 5000) // es torna a connectar si cau
      }
    }
    connect()
    return () => {
      closed = true
      window.clearTimeout(retry)
      socket?.close()
    }
  }, [isLoggedIn, queryClient])

  // L'hora d'ara, refrescada cada minut, perquè els avisos vells deixin de sortir sols
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  // L'avís més nou que encara no s'ha tancat (arriben del més nou al més antic); en tancar-lo, surt el següent
  const pending = avisos.filter((a) => !dismissed.includes(a.id) && now - Date.parse(a.created_at) < FRESH_MS)
  const latest = pending[0] ?? null
  const dismiss = (avis: Avis) => {
    const next = [avis.id, ...dismissed.filter((id) => id !== avis.id)].slice(0, SEEN_KEEP)
    setDismissed(next)
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(next))
    } catch {
      // sense localStorage: només s'amaga fins que es torni a carregar la pàgina
    }
  }
  return { latest, pendingCount: pending.length, avisos, dismiss }
}

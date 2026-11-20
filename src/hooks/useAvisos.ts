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

const SEEN_KEY = 'onpara.avis.vist'
const FRESH_MS = 3 * 3600 * 1000 // un avís de fa més de 3 hores ja no es mostra

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY)
  } catch {
    return null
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
  const [seen, setSeen] = useState(readSeen)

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

  const latest = avisos.find((a) => a.id !== seen && now - Date.parse(a.created_at) < FRESH_MS) ?? null
  const dismiss = (avis: Avis) => {
    setSeen(avis.id)
    try {
      localStorage.setItem(SEEN_KEY, avis.id)
    } catch {
      // sense localStorage: només s'amaga fins que es torni a carregar la pàgina
    }
  }
  return { latest, avisos, dismiss }
}

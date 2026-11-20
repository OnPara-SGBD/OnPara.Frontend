import { useEffect, useRef, useState } from 'react'

// Tipus mínims de Google Identity Services (https://accounts.google.com/gsi/client)
interface GoogleIdApi {
  initialize(options: {
    client_id: string
    callback: (response: { credential: string }) => void
    ux_mode?: 'popup' | 'redirect'
    context?: 'signin' | 'signup' | 'use'
  }): void
  renderButton(
    parent: HTMLElement,
    options: { type?: string; theme?: string; size?: string; text?: string; shape?: string; locale?: string; width?: number },
  ): void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdApi } }
  }
}

const GSI_URL = 'https://accounts.google.com/gsi/client'
let gsiScript: Promise<GoogleIdApi> | null = null

function loadGoogle(): Promise<GoogleIdApi> {
  if (window.google) return Promise.resolve(window.google.accounts.id)
  gsiScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GSI_URL
    script.async = true
    script.onload = () => (window.google ? resolve(window.google.accounts.id) : reject(new Error('gsi')))
    script.onerror = () => {
      gsiScript = null
      reject(new Error('gsi'))
    }
    document.head.appendChild(script)
  })
  return gsiScript
}

/**
 * Bloc 4 · Botó "Continua amb Google". Quan l'usuari tria el compte, Google dona un
 * ID token (`credential`) que l'API comprova a POST /auth/google.
 */
export function GoogleButton({ clientId, onCredential }: { clientId: string; onCredential: (credential: string) => void }) {
  const container = useRef<HTMLDivElement>(null)
  const callback = useRef(onCredential)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    callback.current = onCredential
  }, [onCredential])

  useEffect(() => {
    const state = { cancelled: false }
    loadGoogle()
      .then((google) => {
        const parent = container.current
        if (state.cancelled || !parent) return
        google.initialize({
          client_id: clientId,
          callback: (response) => callback.current(response.credential),
          ux_mode: 'popup',
          context: 'signin',
        })
        google.renderButton(parent, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          locale: 'ca',
          width: Math.max(200, Math.min(parent.offsetWidth, 400)),
        })
      })
      .catch(() => {
        if (!state.cancelled) setFailed(true)
      })
    return () => {
      state.cancelled = true
    }
  }, [clientId])

  if (failed) return <p className="subtitle">Ara mateix no es pot entrar amb Google. Fes servir el teu usuari.</p>
  return <div ref={container} className="google-button" />
}

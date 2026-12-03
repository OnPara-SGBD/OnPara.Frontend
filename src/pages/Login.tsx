import { useQuery } from '@tanstack/react-query'
import { TrainFront } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'

import { ApiError } from '../api/client'
import { demoLogin, getAuthProviders, googleLogin, login, register, type Session } from '../api/usuaris'
import { GoogleButton } from '../components/GoogleButton'
import { TrainIntro } from '../components/TrainIntro'
import { useSession } from '../hooks/useSession'
import { shouldPlayIntro } from '../lib/intro'
import '../styles/login.css'

type Mode = 'entrar' | 'crear'
type GoogleStep = { credential: string; alias: string }

const USERNAME = /^[A-Za-z0-9_.-]{3,30}$/
const BAD_USERNAME = "El nom d'usuari ha de tenir entre 3 i 30 lletres o números, sense espais ni accents."

const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : "No s'ha pogut connectar amb el servidor."

// Bloc 4 · Pantalla d'entrada (RF-01, RF-02). Sense sessió, totes les pantalles porten aquí.
// Cada vegada que s'hi arriba (obrir o recarregar la web, sortir del compte) hi arriba el tren (TrainIntro).
export function LoginPage() {
  const location = useLocation()
  const { user, signIn } = useSession()
  const [fromIntro] = useState(shouldPlayIntro)
  const [introVisible, setIntroVisible] = useState(fromIntro)

  const providers = useQuery({ queryKey: ['auth-providers'], queryFn: getAuthProviders, staleTime: Infinity })

  const [mode, setMode] = useState<Mode>('entrar')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [googleStep, setGoogleStep] = useState<GoogleStep | null>(null)

  const isNew = mode === 'crear'
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  // Qualsevol manera d'entrar acaba aquí: desar la sessió fa que es redirigeixi sol
  async function run(action: () => Promise<Session | null>) {
    setError(null)
    setSending(true)
    try {
      const session = await action()
      if (session) signIn(session)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSending(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const name = username.trim()
    if (isNew && !USERNAME.test(name)) return setError(BAD_USERNAME)
    if (isNew && password.length < 8) return setError('La contrasenya ha de tenir com a mínim 8 caràcters.')
    void run(() => (isNew ? register : login)({ username: name, password }))
  }

  // Google crida aquesta funció quan l'usuari ha triat el compte
  function onGoogleCredential(credential: string) {
    void run(async () => {
      const result = await googleLogin(credential)
      if (result.needs_username) {
        // Primera vegada amb Google: ha de triar l'àlies públic
        setGoogleStep({ credential, alias: result.suggestion ?? '' })
        return null
      }
      return result.session ?? null
    })
  }

  function onConfirmAlias(event: FormEvent) {
    event.preventDefault()
    if (!googleStep) return
    const alias = googleStep.alias.trim()
    if (!USERNAME.test(alias)) return setError(BAD_USERNAME)
    void run(async () => (await googleLogin(googleStep.credential, alias)).session ?? null)
  }

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
  }

  if (user) return <Navigate to={from} replace />

  const googleClientId = providers.data?.google_client_id ?? null
  const showDemo = providers.data?.demo ?? false

  return (
    <>
      {introVisible && <TrainIntro onDone={() => setIntroVisible(false)} />}

      <main className={`login ${fromIntro ? 'login--from-intro' : ''}`}>
        <header className="login__brand">
          <span className="login__logo" aria-hidden="true">
            <TrainFront size={28} strokeWidth={2.2} />
          </span>
          <h1 className="login__title">OnPara</h1>
          <p className="login__tagline">Rodalies en directe, explicat pels mateixos viatgers.</p>
        </header>

        <section className="card login__card">
          {googleStep ? (
            <form className="form" onSubmit={onConfirmAlias} noValidate>
              <div>
                <h2 className="login__step-title">Tria el teu nom d'usuari</h2>
                <p className="subtitle">
                  És el que veuran els altres viatgers als teus reports. No es mostra el teu nom ni el correu.
                </p>
              </div>
              <label className="field" htmlFor="alias">
                <span className="field__label">Nom d'usuari</span>
                <input
                  id="alias"
                  className="input"
                  autoCapitalize="none"
                  value={googleStep.alias}
                  onChange={(e) => setGoogleStep({ ...googleStep, alias: e.target.value })}
                />
              </label>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="button button-primary" disabled={sending}>
                {sending ? 'Un moment…' : 'Continua'}
              </button>
              <button type="button" className="login__link" onClick={() => setGoogleStep(null)}>
                Torna enrere
              </button>
            </form>
          ) : (
            <>
              <div className="segmented" role="tablist" aria-label="Entrar o crear un compte">
                <button type="button" role="tab" aria-selected={!isNew} onClick={() => switchMode('entrar')}>
                  Entra
                </button>
                <button type="button" role="tab" aria-selected={isNew} onClick={() => switchMode('crear')}>
                  Crea un compte
                </button>
              </div>

              <form className="form" onSubmit={onSubmit} noValidate>
                <label className="field" htmlFor="username">
                  <span className="field__label">Nom d'usuari</span>
                  <input
                    id="username"
                    className="input"
                    autoComplete="username"
                    autoCapitalize="none"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                  {isNew && (
                    <span className="field__hint">És el nom que veuran els altres viatgers als teus reports.</span>
                  )}
                </label>

                <label className="field" htmlFor="password">
                  <span className="field__label">Contrasenya</span>
                  <input
                    id="password"
                    className="input"
                    type="password"
                    autoComplete={isNew ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  {isNew && <span className="field__hint">Com a mínim 8 caràcters.</span>}
                </label>

                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}

                <button type="submit" className="button button-primary" disabled={sending}>
                  {sending ? 'Un moment…' : isNew ? 'Crea el compte' : 'Entra'}
                </button>
              </form>

              {(googleClientId || showDemo) && (
                <div className="login__divider" role="separator">
                  <span>o bé</span>
                </div>
              )}
              {googleClientId && <GoogleButton clientId={googleClientId} onCredential={onGoogleCredential} />}
              {showDemo && (
                <button type="button" className="button login__demo" disabled={sending} onClick={() => void run(demoLogin)}>
                  Prova-la amb el compte de demo
                </button>
              )}
            </>
          )}
        </section>
      </main>
    </>
  )
}

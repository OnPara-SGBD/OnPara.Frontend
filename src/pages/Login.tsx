import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'

import { ApiError } from '../api/client'
import { login, register } from '../api/usuaris'
import { PageHeader } from '../components/PageHeader'
import { useSession } from '../hooks/useSession'

type Mode = 'entrar' | 'crear'

// Pantalla de login i registre (Bloc 4 · RF-01, RF-02)
export function LoginPage() {
  const navigate = useNavigate()
  const { signIn } = useSession()
  const [mode, setMode] = useState<Mode>('entrar')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const isNew = mode === 'crear'

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const name = username.trim()
    if (isNew && !/^[A-Za-z0-9_.-]{3,30}$/.test(name)) {
      setError("El nom d'usuari ha de tenir entre 3 i 30 lletres o números, sense espais ni accents.")
      return
    }
    if (isNew && password.length < 8) {
      setError('La contrasenya ha de tenir com a mínim 8 caràcters.')
      return
    }
    setSending(true)
    try {
      const session = await (isNew ? register : login)({ username: name, password })
      signIn(session)
      navigate('/perfil', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No s'ha pogut connectar amb el servidor.")
    } finally {
      setSending(false)
    }
  }

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
  }

  return (
    <main className="page">
      <PageHeader title={isNew ? 'Crear un compte' : 'Entrar'} />

      <div className="segmented" role="tablist" aria-label="Entrar o crear un compte">
        <button type="button" role="tab" aria-selected={!isNew} onClick={() => switchMode('entrar')}>
          Entrar
        </button>
        <button type="button" role="tab" aria-selected={isNew} onClick={() => switchMode('crear')}>
          Crear compte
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
          {isNew && <span className="field__hint">És el nom que veuran els altres viatgers als teus reports.</span>}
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
          {sending ? 'Un moment…' : isNew ? 'Crear el compte' : 'Entrar'}
        </button>
      </form>
    </main>
  )
}

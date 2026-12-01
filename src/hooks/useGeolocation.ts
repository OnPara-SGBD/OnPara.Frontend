// Demana la posicio GPS nomes quan l'usuari ho activa explicitament

import { useCallback, useState } from 'react'

export type Coords = {
  lat: number
  lon: number
}

export type GeoStatus = 'idle' | 'locating' | 'ready' | 'error'

function geoErrorMessage(code: number): string {
  if (code === 1) return "Has denegat el permís d'ubicació al navegador."
  if (code === 2) return "No s'ha pogut obtenir la ubicació actual."
  if (code === 3) return "S'ha esgotat el temps esperant el GPS."
  return "No s'ha pogut accedir al GPS."
}

export function useGeolocation() {
  const [status, setStatus] = useState<GeoStatus>('idle')
  const [error, setError] = useState<string | null>(null)

  const locate = useCallback((): Promise<Coords | null> => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('error')
      setError('Aquest navegador no suporta geolocalització.')
      return Promise.resolve(null)
    }

    setStatus('locating')
    setError(null)

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setStatus('ready')
          resolve({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          })
        },
        (err) => {
          setStatus('error')
          setError(geoErrorMessage(err.code))
          resolve(null)
        },
        {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 15_000,
        },
      )
    })
  }, [])

  return {
    status,
    isLocating: status === 'locating',
    error,
    locate,
  }
}

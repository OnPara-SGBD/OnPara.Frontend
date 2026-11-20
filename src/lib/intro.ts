// Bloc 4 · Si s'ha de mostrar l'animació d'entrada (components/TrainIntro.tsx):
// una vegada per sessió del navegador, i mai amb "reduir el moviment" activat.

const SEEN_KEY = 'onpara.intro'

export function shouldPlayIntro(): boolean {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false
  } catch {
    // sense sessionStorage (navegació privada estricta): es mostra igualment
  }
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function markIntroSeen(): void {
  try {
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    // no passa res si no es pot recordar
  }
}

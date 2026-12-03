// Bloc 4 · Si s'ha de mostrar l'animació d'entrada (components/TrainIntro.tsx):
// cada vegada que s'arriba a la pantalla d'entrar (en obrir o recarregar la web i en
// sortir del compte), però mai amb "reduir el moviment" activat al sistema.

export function shouldPlayIntro(): boolean {
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return true
  }
}

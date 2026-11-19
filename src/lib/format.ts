// Formats en català que fan servir diverses pantalles.

const decimal2 = new Intl.NumberFormat('ca', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 0.82 -> "0,82" */
export const formatReputation = (value: number) => decimal2.format(value)

/** +1 / −1 (amb el signe menys tipogràfic, com al disseny) */
export const formatDelta = (delta: number) => (delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`)

/** "avui", "ahir", "dimarts" (si és d'aquesta setmana) o "12 de nov." */
export function formatDay(isoDate: string, today = new Date()): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const day = new Date(y, m - 1, d)
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const diff = Math.round((start.getTime() - day.getTime()) / 86_400_000)
  if (diff === 0) return 'avui'
  if (diff === 1) return 'ahir'
  if (diff > 1 && diff < 7) return new Intl.DateTimeFormat('ca', { weekday: 'long' }).format(day)
  return new Intl.DateTimeFormat('ca', { day: 'numeric', month: 'short' }).format(day)
}

/** "jordi.m" -> "JM", "oriol" -> "O" */
export function initials(username: string): string {
  const parts = username.split(/[._-]+/).filter(Boolean)
  return (parts.length >= 2 ? parts[0][0] + parts[1][0] : username[0] ?? '?').toUpperCase()
}

/** 1 -> "1r", 2 -> "2n", 3 -> "3r", 4 -> "4t", 5 -> "5è" */
export function ordinal(n: number): string {
  const suffix: Record<number, string> = { 1: 'r', 2: 'n', 3: 'r', 4: 't' }
  return `${n}${suffix[n] ?? 'è'}`
}

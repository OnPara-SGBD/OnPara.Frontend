import { WEEKDAYS } from '../lib/trajectes'

const REMIND_OPTIONS = [0, 5, 10, 15, 30]

/** Bloc 2 · Els dies de la setmana d'un habitual (RF-07): botons Dl Dt Dc Dj Dv Ds Dg. */
export function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  const toggle = (day: number) =>
    onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort())
  return (
    <div className="weekday-chips" role="group" aria-label="Dies de la setmana">
      {WEEKDAYS.map((label, day) => (
        <button
          key={label}
          type="button"
          className={`weekday-chip ${value.includes(day) ? 'weekday-chip--on' : ''}`}
          aria-pressed={value.includes(day)}
          onClick={() => toggle(day)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** Bloc 2 · Quants minuts abans de sortir s'avisa (0: no avisar). */
export function RemindSelect({ value, onChange }: { value: number; onChange: (minutes: number) => void }) {
  return (
    <label className="field">
      <span className="field__label">Avisa’m abans de sortir</span>
      <select className="input" value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {REMIND_OPTIONS.map((minutes) => (
          <option key={minutes} value={minutes}>
            {minutes === 0 ? 'No m’avisis' : `${minutes} min abans`}
          </option>
        ))}
      </select>
    </label>
  )
}

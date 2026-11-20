import { useCallback, useEffect, useId, useRef, useState } from 'react'

import { markIntroSeen } from '../lib/intro'
import '../styles/intro.css'

// Bloc 4 · Entrada a l'app: un tren arriba des del fons de la via, omple la pantalla
// i s'obre com unes portes per ensenyar la pantalla d'entrar.
//
// Tot és CSS (transform i opacity) perquè vagi fluid al mòbil. Es veu una vegada per
// sessió del navegador, i mai si el sistema té activat "reduir el moviment".

const TOTAL_MS = 3500 // ha de coincidir amb intro.css (arribada 2,5 s + portes 0,7 s + marge)
const LEAVE_MS = 260

export function TrainIntro({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false)
  const done = useRef(onDone)
  const [size] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))

  useEffect(() => {
    done.current = onDone
  }, [onDone])

  const skip = useCallback(() => {
    setLeaving(true)
    window.setTimeout(() => done.current(), LEAVE_MS)
  }, [])

  useEffect(() => {
    markIntroSeen()
    const timer = window.setTimeout(() => done.current(), TOTAL_MS)
    const onKey = (event: KeyboardEvent) => {
      if (['Escape', 'Enter', ' '].includes(event.key)) skip()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [skip])

  return (
    <div className={`intro ${leaving ? 'intro--leaving' : ''}`} onClick={skip}>
      <div className="intro__scene" aria-hidden="true">
        <Track w={size.w} h={size.h} />
        <div className="intro__glare" />
      </div>
      <div className="intro__train" aria-hidden="true">
        <div className="intro__rumble">
          <div className="intro__half intro__half--left">
            <TrainFront />
          </div>
          <div className="intro__half intro__half--right">
            <TrainFront />
          </div>
        </div>
      </div>
      <div className="intro__flash" aria-hidden="true" />
      <button
        type="button"
        className="intro__skip"
        onClick={(event) => {
          event.stopPropagation()
          skip()
        }}
      >
        Salta
      </button>
    </div>
  )
}

// --- La via en perspectiva -------------------------------------------------------
//
// Punt de fuga a l'horitzó (40 % de l'alçada). Un objecte a distància z es veu a escala
// 1/z: el seu peu és a y = horitzó + 63 % · h / z, la mateixa corba que fa el tren a intro.css.

const HORIZON = 0.4
const GROUND = 0.63
const GAUGE = 0.745 // amplada de la via a escala 1, en alçades de pantalla

function Track({ w, h }: { w: number; h: number }) {
  const vx = w / 2
  const vy = h * HORIZON
  const at = (scale: number) => ({ y: vy + GROUND * h * scale, gauge: GAUGE * h * scale })

  // Fins a on arriba la via per sota de la pantalla (escala 1,6)
  const near = at(1.6)
  const rail = (side: -1 | 1) => {
    const x = vx + (side * near.gauge) / 2
    const width = near.gauge * 0.03
    return `${vx},${vy} ${x - width},${near.y} ${x + width},${near.y}`
  }
  const bed = (spread: number) =>
    `${vx},${vy} ${vx - near.gauge * spread},${near.y} ${vx + near.gauge * spread},${near.y}`

  const depths = Array.from({ length: 60 }, (_, i) => 0.62 + i * 0.36) // distàncies de les travesses
  const poles = [1.1, 1.9, 3.1, 5, 8, 13, 21]

  return (
    <svg className="intro__track" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id="intro-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b0c10" />
          <stop offset={HORIZON * 0.75} stopColor="#16171c" />
          <stop offset={HORIZON} stopColor="#3a2216" />
          <stop offset={HORIZON + 0.01} stopColor="#141416" />
          <stop offset="1" stopColor="#0d0e10" />
        </linearGradient>
        <radialGradient id="intro-city" cx="0.5" cy={HORIZON} r="0.5" gradientTransform="scale(1 0.35)">
          <stop offset="0" stopColor="#c2410c" stopOpacity="0.55" />
          <stop offset="1" stopColor="#c2410c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="intro-rail" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6c7079" stopOpacity="0.2" />
          <stop offset="1" stopColor="#b9bec7" />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill="url(#intro-sky)" />
      <ellipse cx={vx} cy={vy} rx={w * 0.7} ry={h * 0.16} fill="url(#intro-city)" />
      <polygon points={bed(1.05)} fill="#1c1a19" />
      {depths.map((z) => {
        const { y, gauge } = at(1 / z)
        const thick = Math.max(0.6, 0.03 * h * (1 / z))
        return (
          <rect
            key={z}
            x={vx - gauge * 0.66}
            y={y - thick}
            width={gauge * 1.32}
            height={thick}
            rx={thick / 3}
            fill="#3a322b"
            opacity={Math.min(1, 1.6 / z + 0.15)}
          />
        )
      })}
      <polygon points={rail(-1)} fill="url(#intro-rail)" />
      <polygon points={rail(1)} fill="url(#intro-rail)" />
      {poles.map((z) =>
        ([-1, 1] as const).map((side) => {
          const { y, gauge } = at(1 / z)
          const x = vx + side * gauge * 1.05
          const height = h * 0.95 * (1 / z)
          const width = Math.max(1, h * 0.012 * (1 / z))
          return (
            <g key={`${z}${side}`} fill="#262930" opacity={Math.min(1, 2.2 / z)}>
              <rect x={x - width / 2} y={y - height} width={width} height={height} />
              <rect
                x={side < 0 ? x : x - gauge * 0.45}
                y={y - height}
                width={gauge * 0.45}
                height={width * 0.7}
              />
            </g>
          )
        }),
      )}
    </svg>
  )
}

// --- El tren, de cara ------------------------------------------------------------

function TrainFront() {
  const id = useId().replace(/:/g, '')
  const g = (name: string) => `${name}-${id}`
  return (
    <svg className="intro__svg" viewBox="0 0 240 260" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={g('body')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f7f5f0" />
          <stop offset="0.65" stopColor="#e6e2da" />
          <stop offset="1" stopColor="#cbc5bb" />
        </linearGradient>
        <linearGradient id={g('side')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.22" />
          <stop offset="0.12" stopColor="#000" stopOpacity="0" />
          <stop offset="0.88" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id={g('glass')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#323a4a" />
          <stop offset="0.55" stopColor="#11141a" />
          <stop offset="1" stopColor="#1e232c" />
        </linearGradient>
        <linearGradient id={g('shine')} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0.18" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={g('lamp')}>
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#fff1c9" />
          <stop offset="1" stopColor="#ffd98a" />
        </radialGradient>
        <radialGradient id={g('glow')}>
          <stop offset="0" stopColor="#fff4d6" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#ffd38f" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffb766" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Llum dels fars a la via */}
      <ellipse cx="120" cy="252" rx="118" ry="10" fill={`url(#${g('glow')})`} opacity="0.55" />

      {/* Carrosseria */}
      <path d="M18 246 L28 64 Q31 22 70 15 L170 15 Q209 22 212 64 L222 246 Z" fill={`url(#${g('body')})`} />
      <path d="M18 246 L28 64 Q31 22 70 15 L170 15 Q209 22 212 64 L222 246 Z" fill={`url(#${g('side')})`} />
      <path d="M28 64 Q31 22 70 15 L170 15 Q209 22 212 64" fill="none" stroke="#b7b0a5" strokeWidth="1.6" />

      {/* Rètol de destinació */}
      <rect x="80" y="22" width="80" height="18" rx="3" fill="#0c0d10" />
      <text
        x="120"
        y="35"
        textAnchor="middle"
        fontFamily="'IBM Plex Mono', monospace"
        fontSize="10.5"
        fontWeight="600"
        letterSpacing="1.2"
        fill="#ff9a5c"
      >
        OnPara
      </text>
      <circle cx="44" cy="36" r="2.6" fill="#ffe2a3" />
      <circle cx="196" cy="36" r="2.6" fill="#ffe2a3" />

      {/* Parabrisa */}
      <path
        d="M40 55 Q42 47 52 47 L188 47 Q198 47 200 55 L206 135 Q206 142 199 142 L41 142 Q34 142 34 135 Z"
        fill={`url(#${g('glass')})`}
      />
      <path
        d="M40 55 Q42 47 52 47 L188 47 Q198 47 200 55 L206 135 Q206 142 199 142 L41 142 Q34 142 34 135 Z"
        fill={`url(#${g('shine')})`}
      />
      <path d="M80 140 L101 106" stroke="#08090b" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M160 140 L139 106" stroke="#08090b" strokeWidth="2.4" strokeLinecap="round" />

      {/* Franja taronja en V */}
      <path d="M24 150 L216 150 L217 167 L134 167 L120 181 L106 167 L23 167 Z" fill="#c2410c" />
      <path d="M23 167 L106 167 L120 181 L134 167 L217 167" fill="none" stroke="#9a3412" strokeWidth="1.2" />

      {/* Fars */}
      <rect x="34" y="176" width="48" height="19" rx="9.5" fill="#1b1d22" />
      <rect x="158" y="176" width="48" height="19" rx="9.5" fill="#1b1d22" />
      <circle cx="48" cy="185.5" r="6.2" fill={`url(#${g('lamp')})`} />
      <circle cx="66" cy="185.5" r="6.2" fill={`url(#${g('lamp')})`} />
      <circle cx="174" cy="185.5" r="6.2" fill={`url(#${g('lamp')})`} />
      <circle cx="192" cy="185.5" r="6.2" fill={`url(#${g('lamp')})`} />

      {/* Faldó, enganxall i llevapedres */}
      <path d="M21 201 L219 201 L222 246 L18 246 Z" fill="#2a2d33" />
      <path d="M21 201 L219 201" stroke="#3d414a" strokeWidth="2" />
      <rect x="102" y="209" width="36" height="27" rx="4" fill="#15171b" />
      <rect x="111" y="217" width="18" height="11" rx="2" fill="#3a3e46" />
      <path d="M26 240 L214 240" stroke="#40444d" strokeWidth="3" strokeLinecap="round" />

      {/* Resplendor dels fars (s'encén en arribar) */}
      <g className="intro__lamps">
        <circle cx="57" cy="185.5" r="42" fill={`url(#${g('glow')})`} />
        <circle cx="183" cy="185.5" r="42" fill={`url(#${g('glow')})`} />
      </g>
    </svg>
  )
}

// Muskelkarte von vorn und hinten. Markiert, wo eine Übung dehnt, kräftigt oder mobilisiert.

import { useId, useState } from 'react'
import { BACK, BACK_REST, FRONT, FRONT_REST } from './bodyPaths'

export type Region =
  | 'neck'
  | 'shoulder'
  | 'rotator-cuff'
  | 'chest'
  | 'biceps'
  | 'triceps'
  | 'forearm-flex'
  | 'forearm-ext'
  | 'fingers'
  | 'abs'
  | 'obliques'
  | 'upper-back'
  | 'lats'
  | 'lower-back'
  | 'hip-flexor'
  | 'adductor'
  | 'glutes'
  | 'quad'
  | 'hamstring'
  | 'knee'
  | 'calf'
  | 'shin'
  | 'ankle'

export const REGION_LABEL: Record<Region, string> = {
  neck: 'Nacken',
  shoulder: 'Schultern',
  'rotator-cuff': 'Rotatorenmanschette',
  chest: 'Brust',
  biceps: 'Bizeps',
  triceps: 'Trizeps',
  'forearm-flex': 'Unterarm-Beuger',
  'forearm-ext': 'Unterarm-Strecker',
  fingers: 'Finger & Sehnen',
  abs: 'Bauch',
  obliques: 'seitliche Bauchmuskeln',
  'upper-back': 'oberer Rücken / Brustwirbelsäule',
  lats: 'breiter Rückenmuskel (Lat)',
  'lower-back': 'unterer Rücken',
  'hip-flexor': 'Hüftbeuger',
  adductor: 'Adduktoren (Innenseite Oberschenkel)',
  glutes: 'Gesäss',
  quad: 'Oberschenkel vorne',
  hamstring: 'Oberschenkel hinten',
  knee: 'Kniegelenk',
  calf: 'Waden',
  shin: 'Schienbeinmuskel',
  ankle: 'Sprunggelenk',
}

export type Mode = 'stretch' | 'strength' | 'mobile'
export const MODE_LABEL: Record<Mode, string> = { stretch: 'dehnt', strength: 'kräftigt', mobile: 'mobilisiert' }

const MODES: Mode[] = ['stretch', 'strength', 'mobile']

export type Targets = Partial<Record<Mode, Region[]>>

// Schliesst kleine Lücken zwischen den Muskeln (Körpermitte, Knie), in denen sonst der helle Rand durchscheint.
const FRONT_GAPS = 'M362,300V630M284,1000V1110M441,1000V1110'
const BACK_GAPS = 'M1083,285V740'

export interface BodyMapProps {
  targets?: Targets
  /** Eigene Füllfarbe je Muskel (z.B. aus Belastungswerten), hat Vorrang vor targets. */
  fill?: (r: Region) => string | undefined
  /** Hervorgehobener Bereich, die anderen werden abgeblendet. */
  sel?: Region
  /** Antippen oder mit der Maus darüberfahren. */
  onPick?: (r: Region, via: 'tap' | 'hover') => void
  /** Breite in px, sonst so breit wie der Behälter. */
  size?: number
  label?: string
}

/** Eine Körperseite: Silhouette, neutrale Teile, dann die Muskeln. */
function Figure({ map, rest, gaps, uid, targets, fill, sel, onPick }: BodyMapProps & { map: Partial<Record<Region, string[]>>; rest: string[]; gaps: string; uid: string }) {
  const muscles = (Object.keys(map) as Region[]).map((r) => {
    const color = fill?.(r)
    const mode = color ? undefined : MODES.find((m) => targets?.[m]?.includes(r))
    return { r, d: map[r]!.join(''), color, mode, on: !!(color || mode) }
  })
  // Die Silhouette entsteht aus den Muskeln selbst: breite runde Kontur, zuerst heller Rand, dann Körperfarbe.
  const outline = rest.join('') + muscles.map((m) => m.d).join('')
  const state = (r: Region) => (sel === r ? 'sel' : sel ? 'dim' : '')
  // Markierte Muskeln zuletzt, damit ihr Rand nicht verdeckt wird.
  const ordered = [...muscles].sort((a, b) => +a.on - +b.on)
  return (
    <g>
      <path d={outline} className="bm-rim" />
      <path d={outline} className="bm-skin" />
      <path d={gaps} className="bm-gaps" />
      <path d={rest.join('')} className="bm-rest" />
      {muscles.map((m) => m.on && <path key={m.r} d={m.d} className={`bm-glow ${m.mode ?? ''} ${state(m.r)}`} style={m.color ? { fill: m.color } : undefined} filter={`url(#${uid}glow)`} />)}
      {ordered.map((m) => (
        <path
          key={m.r}
          d={m.d}
          data-region={m.r}
          className={`bm-m ${m.on ? `on ${m.mode ?? ''} ${state(m.r)}` : ''} ${onPick ? 'tap' : ''}`}
          fill={m.color ?? `url(#${uid}${m.mode ?? 'base'})`}
          onClick={onPick && (() => onPick(m.r, 'tap'))}
          onPointerEnter={onPick && ((e) => e.pointerType === 'mouse' && onPick(m.r, 'hover'))}
        />
      ))}
    </g>
  )
}

const GRADIENTS: [string, string, string][] = [
  ['base', 'var(--rim)', 'var(--muscle)'],
  ['stretch', '#fde047', '#eab308'],
  ['strength', '#fb7185', '#dc2626'],
  ['mobile', '#7dd3fc', '#0284c7'],
]

/** Muskelkarte vorne/hinten, nur die Zeichnung. */
export function BodyMap({ size, label = 'Muskelkarte von vorn und hinten', ...fig }: BodyMapProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg className="bodymap" viewBox="36 76 1330 1340" style={size ? { width: size } : undefined} role="img" aria-label={label}>
      <defs>
        {GRADIENTS.map(([k, a, b]) => (
          <linearGradient key={k} id={uid + k} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={a} />
            <stop offset="1" stopColor={b} />
          </linearGradient>
        ))}
        <filter id={`${uid}glow`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
      </defs>
      <Figure map={FRONT} rest={FRONT_REST} gaps={FRONT_GAPS} {...fig} uid={uid} />
      <g transform="translate(-45,0)">
        <Figure map={BACK} rest={BACK_REST} gaps={BACK_GAPS} {...fig} uid={uid} />
      </g>
      <text x={362} y={1405} textAnchor="middle" className="bm-cap">
        vorne
      </text>
      <text x={1039} y={1405} textAnchor="middle" className="bm-cap">
        hinten
      </text>
    </svg>
  )
}

export interface MapGroup {
  key: string // CSS-Klasse m-… für die Farbe der Legende
  label: string
  regions: Region[]
}
/** Muskelkarte mit Legende. Antippen (Muskel oder Name) hebt einen Bereich hervor. */
export function LegendMap({ groups, ...map }: { groups: MapGroup[] } & Pick<BodyMapProps, 'targets' | 'fill' | 'label'>) {
  const [sel, setSel] = useState<Region>()
  const toggle = (r: Region) => setSel((s) => (s === r ? undefined : r))
  const shown = groups.filter((g) => g.regions.length)
  return (
    <div className="ex-map">
      <BodyMap {...map} sel={sel} onPick={(r, via) => via === 'tap' && shown.some((g) => g.regions.includes(r)) && toggle(r)} />
      <div className="ex-legend">
        {shown.map((g) => (
          <div key={g.key} className={`ex-leg m-${g.key}`}>
            <b>{g.label}</b>
            <div className="ex-chips">
              {g.regions.map((r) => (
                <button key={r} className={`ex-chip ${sel === r ? 'on' : ''}`} aria-pressed={sel === r} onClick={() => toggle(r)}>
                  <i />
                  {REGION_LABEL[r]}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Muskelkarte einer Übung. */
export const ExerciseMap = ({ targets }: { targets: Targets }) => (
  <LegendMap targets={targets} groups={MODES.map((m) => ({ key: m, label: MODE_LABEL[m], regions: targets[m] ?? [] }))} />
)

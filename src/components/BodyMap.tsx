// Körperkarte von vorn und hinten. Markiert, wo eine Übung dehnt, kräftigt oder mobilisiert.

export type Region =
  | 'neck'
  | 'shoulder'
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

type Shape = { e: [number, number, number, number] } | { d: string }
// Vorderansicht um x = 32, Rückansicht um x = 96. Paare links/rechts.
const pair = (cx: number, x: number, y: number, rx: number, ry: number): Shape[] => [{ e: [cx - x, y, rx, ry] }, { e: [cx + x, y, rx, ry] }]
const F = 32
const B = 96

const FRONT: Partial<Record<Region, Shape[]>> = {
  neck: [{ e: [F, 17, 3, 2.5] }],
  shoulder: pair(F, 11.5, 23, 4, 4),
  chest: pair(F, 5, 27, 5, 4),
  biceps: pair(F, 14, 33, 2.6, 5.5),
  'forearm-flex': pair(F, 16, 46, 2.4, 6),
  fingers: pair(F, 17.5, 57, 2.2, 3.2),
  abs: [{ d: `M${F - 4},32 h8 v16 q-4,3 -8,0 z` }],
  obliques: pair(F, 7, 40, 2.3, 6),
  'hip-flexor': pair(F, 5, 53, 3, 3.5),
  adductor: pair(F, 2.6, 61, 1.6, 6),
  quad: pair(F, 6, 64, 3.4, 9),
  knee: pair(F, 6, 76, 2.8, 2.8),
  shin: pair(F, 6.5, 86, 1.8, 7),
  ankle: pair(F, 6.5, 96, 2.2, 1.8),
}

const BACK: Partial<Record<Region, Shape[]>> = {
  neck: [{ d: `M${B - 3},15 L${B + 3},15 L${B + 9},21 L${B - 9},21 z` }],
  shoulder: pair(B, 11.5, 23, 4, 4),
  'upper-back': [{ d: `M${B - 7},22 L${B + 7},22 L${B + 4},32 L${B - 4},32 z` }],
  lats: pair(B, 6.5, 36, 3.5, 7),
  triceps: pair(B, 14, 33, 2.6, 5.5),
  'forearm-ext': pair(B, 16, 46, 2.4, 6),
  fingers: pair(B, 17.5, 57, 2.2, 3.2),
  'lower-back': [{ e: [B, 44, 4.5, 4] }],
  glutes: pair(B, 4.5, 54, 4.5, 4.5),
  hamstring: pair(B, 6, 66, 3.4, 8.5),
  knee: pair(B, 6, 76, 2.6, 2),
  calf: pair(B, 6.5, 85, 2.8, 6.5),
  ankle: pair(B, 6.5, 96, 2.2, 1.8),
}

/** Umriss eines Körpers (Kopf, Rumpf, Arme, Beine) um cx. */
function Body({ cx }: { cx: number }) {
  const l = (x1: number, y1: number, x2: number, y2: number, w: number) => (
    <line x1={cx + x1} y1={y1} x2={cx + x2} y2={y2} strokeWidth={w} className="bm-body" />
  )
  return (
    <g>
      <circle cx={cx} cy={9} r={6} className="bm-head" />
      {l(0, 14, 0, 19, 5)}
      <path d={`M${cx - 12},20 Q${cx},17 ${cx + 12},20 L${cx + 9},47 Q${cx},50 ${cx - 9},47 z`} className="bm-trunk" />
      {[-1, 1].map((s) => (
        <g key={s}>
          {l(s * 13, 22, s * 15, 39, 5.5)}
          {l(s * 15, 39, s * 17, 53, 4.5)}
          {l(s * 17, 53, s * 17.5, 59, 4)}
          {l(s * 5.5, 48, s * 6, 75, 7.5)}
          {l(s * 6, 75, s * 6.5, 94, 5.5)}
          {l(s * 6.5, 94, s * 8, 98, 3.5)}
        </g>
      ))}
    </g>
  )
}

function Shapes({ map, cls }: { map: Partial<Record<Region, Shape[]>>; cls: (r: Region) => string }) {
  return (
    <>
      {(Object.keys(map) as Region[]).map((r) =>
        map[r]!.map((s, i) =>
          'e' in s ? (
            <ellipse key={r + i} cx={s.e[0]} cy={s.e[1]} rx={s.e[2]} ry={s.e[3]} className={cls(r)} />
          ) : (
            <path key={r + i} d={s.d} className={cls(r)} />
          ),
        ),
      )}
    </>
  )
}

export type Targets = Partial<Record<Mode, Region[]>>

/** Körperkarte vorne/hinten mit markierten Bereichen. */
export function BodyMap({ targets, size = 260 }: { targets: Targets; size?: number }) {
  const modeOf = (r: Region): Mode | undefined => (['stretch', 'strength', 'mobile'] as Mode[]).find((m) => targets[m]?.includes(r))
  const cls = (r: Region) => {
    const m = modeOf(r)
    return m ? `bm-m on ${m}` : 'bm-m'
  }
  return (
    <svg className="bodymap" viewBox="0 0 128 104" width={size} height={(size * 104) / 128} role="img" aria-label="Körperkarte">
      <Body cx={F} />
      <Body cx={B} />
      <Shapes map={FRONT} cls={cls} />
      <Shapes map={BACK} cls={cls} />
      <text x={F} y={103.5} textAnchor="middle" className="bm-cap">
        vorne
      </text>
      <text x={B} y={103.5} textAnchor="middle" className="bm-cap">
        hinten
      </text>
    </svg>
  )
}

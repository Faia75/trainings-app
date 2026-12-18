// Skizze eines Crimpblocks mit markiertem Griff + kleine Handhaltung (Half Crimp, Open Hand, Pinch, Loch).
import { deviceById, holdOf, type GripDevice, type Hold } from '../lib/devices'
import type { Grip } from '../lib/types'

const WOOD = '#e8d2ac'
const WOOD_EDGE = '#b08a5a'
const HOLE = '#6b4a2b'
const ACCENT = '#f59e0b'
const M = 10 // Rand für Pinch-Klammern

function HoldShape({ h, active }: { h: Hold; active: boolean }) {
  const s = h.shape
  const fill = active ? ACCENT : h.lip ? 'none' : HOLE
  if (s.t === 'rect' && h.lip) return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={Math.min(s.w, s.h) / 4} fill={fill} />
  if (s.t === 'rect') return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={Math.min(s.w, s.h) / 2} fill={fill} />
  if (s.t === 'circle') return <circle cx={s.cx} cy={s.cy} r={s.r} fill={fill} />
  return null
}

function PinchMark({ h, d }: { h: Hold; d: GripDevice }) {
  const s = h.shape
  const st = { stroke: ACCENT, strokeWidth: 3.5, fill: 'none', strokeLinecap: 'round' as const }
  if (s.t === 'edge') {
    const o = 6
    if (s.side === 'bottom') return <path d={`M0,${d.h + o - 5} v5 h${d.w} v-5`} {...st} />
    if (s.side === 'top') return <path d={`M0,${-o + 5} v-5 h${d.w} v5`} {...st} />
    if (s.side === 'left') return <path d={`M${-o + 5},0 h-5 v${d.h} h5`} {...st} />
    return <path d={`M${d.w + o - 5},0 h5 v${d.h} h-5`} {...st} />
  }
  if (s.t === 'span')
    return (
      <g>
        <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} {...st} strokeDasharray="4 3" />
        <circle cx={s.x1} cy={s.y1} r={3.5} fill={ACCENT} />
        <circle cx={s.x2} cy={s.y2} r={3.5} fill={ACCENT} />
      </g>
    )
  return null
}

/** Kurzes Etikett für den aktiven Griff. */
const shortLabel = (h: Hold) =>
  h.kind === 'pinch' ? 'Zange' : h.kind === 'pocket' ? `${h.fingers ?? ''}F${h.sizeMm ? ` ${h.sizeMm}` : ''}` : h.sizeMm ? `${h.sizeMm} mm` : h.name

function Badge({ x, y, text }: { x: number; y: number; text: string }) {
  const w = text.length * 5.6 + 8
  return (
    <g>
      <rect x={x - w / 2} y={y - 7} width={w} height={14} rx={7} fill="#fff" stroke={ACCENT} strokeWidth={1.5} />
      <text x={x} y={y + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill="#111">
        {text}
      </text>
    </g>
  )
}

/** Hervorhebung des aktiven Griffs: Umriss, Etikett, bei Muldenrändern ein Pfeil, wohin die Finger greifen; bei Zangen D (Daumen) und F (Finger). */
function ActiveMark({ h, d }: { h: Hold; d: GripDevice }) {
  const s = h.shape
  const arrow = { stroke: '#fff', strokeWidth: 2.2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  if (s.t === 'rect') {
    const cx = s.x + s.w / 2
    const cy = s.y + s.h / 2
    const outline = <rect x={s.x - 1.5} y={s.y - 1.5} width={s.w + 3} height={s.h + 3} rx={Math.min(s.w, s.h) / 4 + 1.5} fill="none" stroke="#fff" strokeWidth={1.5} />
    if (h.lip) {
      // Pfeil vom Rand in die Mulde (Richtung Mitte)
      const horiz = s.w < s.h // schmaler senkrechter Rand (kurze Seite)
      const dir = horiz ? (cx < d.w / 2 ? 1 : -1) : cy < d.h / 2 ? 1 : -1
      const x1 = horiz ? cx : cx
      const y1 = horiz ? cy : cy
      const x2 = horiz ? cx + dir * 22 : cx
      const y2 = horiz ? cy : cy + dir * 18
      const head = horiz ? `M${x2 - dir * 5},${y2 - 4} L${x2},${y2} L${x2 - dir * 5},${y2 + 4}` : `M${x2 - 4},${y2 - dir * 5} L${x2},${y2} L${x2 + 4},${y2 - dir * 5}`
      return (
        <g>
          {outline}
          <line x1={x1} y1={y1} x2={x2} y2={y2} {...arrow} />
          <path d={head} {...arrow} />
          <Badge x={horiz ? x2 + dir * 24 : cx + 26} y={horiz ? cy : y2} text={shortLabel(h)} />
        </g>
      )
    }
    return (
      <g>
        {outline}
        <Badge x={cx} y={cy} text={shortLabel(h)} />
      </g>
    )
  }
  if (s.t === 'circle')
    return (
      <g>
        <circle cx={s.cx} cy={s.cy} r={s.r + 1.5} fill="none" stroke="#fff" strokeWidth={1.5} />
        <Badge x={s.cx} y={s.cy} text={shortLabel(h)} />
      </g>
    )
  const letter = (x: number, y: number, t: string) => (
    <g>
      <circle cx={x} cy={y} r={6} fill="#fff" stroke={ACCENT} strokeWidth={1.5} />
      <text x={x} y={y + 3.3} textAnchor="middle" fontSize={9} fontWeight={700} fill="#111">
        {t}
      </text>
    </g>
  )
  if (s.t === 'span') return <g>{letter(s.x1, s.y1, 'D')}{letter(s.x2, s.y2, 'F')}</g>
  if (s.t === 'edge') {
    const lbl = shortLabel(h)
    if (s.side === 'bottom') return <Badge x={d.w / 2} y={d.h - 10} text={lbl} />
    if (s.side === 'top') return <Badge x={d.w / 2} y={10} text={lbl} />
    return <Badge x={s.side === 'left' ? 16 : d.w - 16} y={d.h / 2} text={lbl} />
  }
  return null
}

/** Vorderansicht des Geräts, aktiver Griff orange. */
export function DeviceSketch({ device, hold, height = 150, override }: { device?: string; hold?: string; height?: number; override?: GripDevice }) {
  const d = override ?? deviceById(device)
  if (!d) return null
  const faces = d.faces?.length ? d.faces : [{ name: '' }]
  const activeFace = d.faces?.length ? d.holds.find((h) => h.id === hold)?.face ?? 0 : undefined
  const GAP = 14
  const LABEL = d.faces?.length ? 14 : 0
  const W = faces.length * d.w + (faces.length - 1) * GAP
  const vb = `${-M} ${-M} ${W + 2 * M} ${d.h + 2 * M + LABEL}`
  return (
    <svg viewBox={vb} height={height} style={{ width: 'auto', display: 'block', maxWidth: '100%' }} role="img" aria-label={d.name}>
      {faces.map((f, i) => {
        const holds = d.holds.filter((h) => (h.face ?? 0) === i)
        return (
          <g key={i} transform={`translate(${i * (d.w + GAP)},0)`} opacity={activeFace !== undefined && activeFace !== i ? 0.35 : 1}>
            <rect x={0} y={0} width={d.w} height={d.h} rx={12} fill={WOOD} stroke={WOOD_EDGE} strokeWidth={2} />
            {'recess' in f && f.recess && <rect x={f.recess.x} y={f.recess.y} width={f.recess.w} height={f.recess.h} rx={6} fill={HOLE} />}
            {holds.map((h) => (
              <HoldShape key={h.id} h={h} active={h.id === hold} />
            ))}
            {d.dot && <circle cx={d.w / 2} cy={d.h / 2} r={4.5} fill="#2440c8" />}
            {holds
              .filter((h) => (h.shape.t === 'edge' || h.shape.t === 'span') && h.id === hold)
              .map((h) => (
                <PinchMark key={h.id} h={h} d={d} />
              ))}
            {holds
              .filter((h) => h.id === hold)
              .map((h) => (
                <ActiveMark key={h.id} h={h} d={d} />
              ))}
            {f.name && (
              <text x={d.w / 2} y={d.h + M + 8} textAnchor="middle" fontSize={9} fill="#cbd5e1">
                {f.name}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

/** Kleine Seitenansicht der Handhaltung. */
export function HandSketch({ grip, kind, height = 70 }: { grip?: Grip; kind?: Hold['kind']; height?: number }) {
  const finger = { stroke: '#f3d6b5', strokeWidth: 7, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  const thumb = { ...finger, stroke: '#e9bf92' }
  const block = <rect x={30} y={40} width={40} height={30} rx={4} fill={WOOD} stroke={WOOD_EDGE} strokeWidth={2} />
  let body: React.ReactNode
  let label = grip ?? ''
  if (grip === 'pinch' || kind === 'pinch') {
    label = 'Pinch'
    body = (
      <>
        <rect x={38} y={30} width={24} height={44} rx={4} fill={WOOD} stroke={WOOD_EDGE} strokeWidth={2} />
        <path d="M50,8 C30,10 26,22 30,48" {...thumb} />
        <path d="M50,8 C72,10 76,24 70,50" {...finger} />
      </>
    )
  } else if (grip === 'half crimp' || grip === 'full crimp') {
    label = grip === 'full crimp' ? 'Full Crimp' : 'Half Crimp (90°)'
    body = (
      <>
        {block}
        <path d="M20,6 L42,24 L42,40 L54,40" {...finger} />
      </>
    )
  } else if (grip === 'pocket' || kind === 'pocket') {
    label = 'Loch'
    body = (
      <>
        {block}
        <rect x={46} y={40} width={14} height={18} rx={4} fill={HOLE} />
        <path d="M22,8 C40,18 50,26 52,50" {...finger} />
      </>
    )
  } else {
    label = 'Open Hand'
    body = (
      <>
        {block}
        <path d="M16,10 C40,18 58,26 60,42" {...finger} />
      </>
    )
  }
  return (
    <svg viewBox="0 0 100 92" height={height} style={{ width: 'auto', display: 'block' }} role="img" aria-label={label}>
      {body}
      <text x={50} y={88} textAnchor="middle" fontSize={11} fill="#cbd5e1">
        {label}
      </text>
    </svg>
  )
}

/** Gerät + Handhaltung nebeneinander, mit Griffname. */
export function GripSketch({ device, hold, grip, height = 140 }: { device?: string; hold?: string; grip?: Grip; height?: number }) {
  const h = holdOf(device, hold)
  if (!h) return null
  return (
    <div className="grip-sketch">
      <DeviceSketch device={device} hold={hold} height={height} />
      <div className="grip-sketch-side">
        <HandSketch grip={grip ?? h.grip} kind={h.kind} height={height * 0.55} />
        <b>{h.name}</b>
        {h.hint && <small>{h.hint}</small>}
      </div>
    </div>
  )
}

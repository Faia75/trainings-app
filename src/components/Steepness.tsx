import type { Steepness } from '../lib/types'

// Skizze der Wandneigung: Boden, Fels (schraffiert) und Kletterer davor.
const WALL: Record<Steepness, [number, number, number, number]> = {
  // Fuss x, Fuss y, Kopf x, Kopf y
  slab: [22, 46, 44, 6],
  vertical: [36, 46, 36, 6],
  slight: [42, 46, 31, 6],
  overhang: [56, 46, 22, 8],
}

export function SteepSketch({ k, size = 44, color = 'currentColor' }: { k: Steepness; size?: number; color?: string }) {
  const [x1, y1, x2, y2] = WALL[k]
  const id = `h-${k}`
  // Kletterer parallel zur Wand, etwas davor
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  const nx = -dy / len // Normale Richtung Kletterer (links)
  const ny = dx / len
  const off = -11
  const at = (t: number, o = off) => [x1 + dx * t + nx * o, y1 + dy * t + ny * o]
  const [hipX, hipY] = at(0.3)
  const [shX, shY] = at(0.6)
  const [hdX, hdY] = at(0.7, -14)
  const [handX, handY] = at(0.84, -1.5) // Hand an der Wand
  const [footX, footY] = at(0.12, -1.5) // Fuss an der Wand
  return (
    <svg width={size * (70 / 52)} height={size} viewBox="0 0 70 52" aria-hidden>
      <defs>
        <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke={color} strokeOpacity=".35" strokeWidth="1.5" />
        </pattern>
      </defs>
      <polygon points={`${x1},${y1} ${x2},${y2} 68,${y2} 68,${y1}`} fill={`url(#${id})`} />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth="3" strokeLinecap="round" />
      <line x1="2" y1="47" x2="68" y2="47" stroke={color} strokeOpacity=".6" strokeWidth="2" />
      <g stroke={color} strokeWidth="2.4" strokeLinecap="round" fill="none">
        <line x1={hipX} y1={hipY} x2={shX} y2={shY} />
        <line x1={shX} y1={shY} x2={handX} y2={handY} />
        <line x1={hipX} y1={hipY} x2={footX} y2={footY} />
      </g>
      <circle cx={hdX} cy={hdY} r="3.4" fill={color} />
    </svg>
  )
}

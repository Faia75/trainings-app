// Animierte Strichmännchen-Skizzen: zwischen der Grundpose (Sketch.tsx) und weiteren Posen hin und her.
// Jede Pose überschreibt nur, was sich bewegt. Zahlen in Pfaden (Requisiten) werden mit interpoliert.

import { useEffect, useRef, useState } from 'react'
import { POSES, Sketch, fingerCurl, glideHand, ringSqueeze, wireRing, type P, type Pose } from './Sketch'

type Frame = Partial<Pose>
interface Anim {
  frames: Frame[] // zusätzliche Posen nach der Grundpose
  loop?: boolean // im Kreis (Armkreisen) statt hin und zurück
  move?: number // Sekunden pro Bewegung
  hold?: number // Sekunden halten in der Grundpose (Dehnposition)
  holdOther?: number // Sekunden halten in den anderen Posen
}

const mx = (pts: [P, P]): [P, P] => pts.map(([x, y]) => [100 - x, y]) as [P, P]

export const ANIMS: Record<string, Anim> = {
  // ---------- Mobilität ----------
  'arm-circles': {
    loop: true,
    move: 0.55,
    hold: 0,
    holdOther: 0,
    frames: [
      { a1: [[61, 15], [72, 12]], a2: mx([[61, 15], [72, 12]]) },
      { a1: [[58, 19], [64, 19]], a2: mx([[58, 19], [64, 19]]) },
      { a1: [[55, 14], [57, 10]], a2: mx([[55, 14], [57, 10]]) },
    ],
  },
  'shoulder-cars': {
    loop: true,
    move: 0.9,
    hold: 0.1,
    holdOther: 0.1,
    frames: [{ a1: [[41, 13], [31, 10]] }, { a1: [[49, 29], [49, 39]] }, { a1: [[60, 16], [70, 14]] }],
  },
  dislocates: { frames: [{ a1: [[62, 27], [72, 36]], a2: mx([[62, 27], [72, 36]]), props: [{ k: 'line', d: 'M28,36 L72,36', accent: true }] }] },
  'cat-cow': { hold: 0.8, holdOther: 0.8, move: 1.6, frames: [{ t: [51, 54], h: [77, 37] }] },
  'thread-needle': { hold: 1, frames: [{ h: [64, 53], n: [57, 50], a1: [[58, 40], [60, 29]] }] },
  'open-book': { hold: 1, frames: [{ a2: [[27, 51], [28, 61]] }] },
  'worlds-greatest': { hold: 0.8, frames: [{ h: [67, 35], n: [60, 39], a1: [[62, 46], [57, 52]] }] },
  'ninety-ninety': {
    move: 1.4,
    hold: 0.8,
    holdOther: 0.8,
    frames: [{ l1: [[32, 58], [44, 63]], l2: [[70, 60], [82, 52]], props: [{ k: 'line', d: 'M32,58 L44,63', accent: true }] }],
  },
  'deep-squat': {
    hold: 1.2,
    frames: [{ h: [52, 10], n: [51, 18], p: [48, 38], a1: [[57, 25], [65, 22]], a2: [[56, 26], [64, 23]], l1: [[52, 51], [55, 64]], l2: [[51, 51], [54, 64]] }],
  },
  // Vorübungen Frosch & Pancake
  'adductor-rock': { move: 1.4, frames: [{ h: [50, 24], n: [50, 32], p: [50, 52], a1: [[56, 23], [58, 14]], a2: [[44, 23], [42, 14]], l1: [[70, 50], [90, 46]], l2: [[39, 54], [38, 62]] }] },
  cossack: {
    move: 1.3,
    frames: [
      {
        h: [50, 10], n: [50, 18], p: [50, 38],
        a1: [[56, 28], [54, 38]], a2: [[44, 28], [46, 38]],
        l1: [[64, 51], [80, 64]], l2: [[36, 51], [21, 64]],
        props: [{ k: 'line', d: 'M80,64 L81,63', accent: true }],
      },
    ],
  },
  'frog-rock': { move: 1.4, hold: 1.2, frames: [{ h: [50, 20], n: [50, 29], p: [50, 51], a1: [[57, 22], [58, 13]], a2: [[43, 22], [42, 13]] }] },
  butterfly: { hold: 1.2, frames: [{ l1: [[66, 45], [53, 61]], l2: [[34, 45], [47, 61]] }] },
  'half-frog': { hold: 1.2, frames: [{ l1: [[66, 50], [67, 63]] }] },
  'standing-pancake': {
    hold: 1.2,
    frames: [{ h: [50, 4], n: [50, 12], p: [50, 30], a1: [[56, 20], [55, 30]], a2: [[44, 20], [45, 30]] }],
  },
  'straddle-fold-flat': { hold: 1.8, frames: [{ h: [50, 6], n: [49, 13], a1: [[52, 22], [46, 30]], a2: [[50, 22], [44, 30]] }] },
  'wall-frog': { hold: 1.6, frames: [{ l1: [[60, 32], [64, 12]], l2: [[40, 32], [36, 12]] }] },
  'wall-straddle': { hold: 1.6, frames: [{ l1: [[52, 23], [53, 2]], l2: [[48, 23], [47, 2]] }] },
  // ---------- Dehnen (Grundpose = gedehnt, wird länger gehalten) ----------
  'childs-lat': {
    hold: 1.8,
    frames: [{ h: [72, 42], n: [64, 44], p: [36, 45], t: [50, 44], a1: [[64, 54], [64, 64]], a2: [[66, 54], [66, 64]], l1: [[36, 64], [20, 64]], l2: [[38, 64], [22, 64]] }],
  },
  'doorway-pec': { hold: 1.8, frames: [{ h: [52, 11], n: [50, 19], p: [48, 39] }] },
  'forearm-flex': { hold: 1.8, frames: [{ h: [58, 19], n: [56, 26], p: [52, 43], a1: [[59, 45], [62, 63]], a2: [[61, 45], [64, 64]] }] },
  'forearm-ext': { hold: 1.8, frames: [{ h: [58, 19], n: [56, 26], p: [52, 43], a1: [[59, 45], [62, 62]], a2: [[61, 45], [64, 63]] }] },
  'hip-flexor': { hold: 1.8, frames: [{ h: [42, 18], n: [42, 25], p: [40, 44], a1: [[43, 14], [44, 4]], a2: [[47, 35], [41, 43]] }] },
  frog: { hold: 1.8, frames: [{ h: [50, 6], n: [50, 15], p: [50, 36], a1: [[58, 19], [58, 7]], a2: [[42, 19], [42, 7]] }] },
  pigeon: { hold: 1.8, frames: [{ h: [62, 50], n: [58, 54], p: [47, 55], a1: [[66, 60], [74, 63]], a2: [[64, 61], [72, 64]] }] },
  pancake: { hold: 1.8, frames: [{ h: [50, 24], n: [50, 32], a1: [[57, 44], [60, 58]], a2: [[43, 44], [40, 58]] }] },
  hamstring: { hold: 1.8, frames: [{ h: [48, 12], n: [47, 19], a1: [[52, 30], [47, 38]], a2: [[50, 30], [46, 38]] }] },
  'quad-stretch': { hold: 1.8, frames: [{ a1: [[47, 29], [47, 39]], l2: [[49, 51.5], [48, 64]] }] },
  calf: { hold: 1.8, frames: [{ h: [61, 15], n: [57, 21], p: [46, 39], a1: [[66, 23], [77, 22]], a2: [[65, 25], [76, 24]] }] },
  cobra: {
    hold: 1.8,
    frames: [{ h: [74, 57], n: [66, 60], p: [42, 62], t: [54, 61], a1: [[60, 55], [65, 63]], a2: [[62, 55], [67, 64]] }],
  },
  // ---------- Kraft ----------
  // Grundpose = oben (Kinn über der Stange), Bewegung bis in den gestreckten Hang.
  'weighted-pullup': {
    move: 1.1,
    hold: 0.5,
    holdOther: 0.5,
    frames: [
      {
        h: [50, 16], n: [50, 24], p: [50, 45],
        a1: [[56, 14], [61, 4]], a2: [[44, 14], [39, 4]],
        l1: [[53, 57], [49, 66]], l2: [[47, 57], [51, 66]],
        props: [{ k: 'bar', y: 4 }, { k: 'line', d: 'M50,45 L50,51' }, { k: 'rect', x: 45, y: 51, w: 10, h: 6 }],
      },
    ],
  },
  bench: { frames: [{ a1: [[55, 44], [61, 35]], a2: [[56, 45], [62, 36]], props: [{ k: 'rect', x: 30, y: 44, w: 44, h: 4, legs: true }, { k: 'plate', x: 61, y: 34 }] }] },
  deadlift: {
    move: 1.1,
    frames: [
      {
        h: [51, 9], n: [50, 17], p: [48, 37],
        a1: [[50, 27], [50, 37]], a2: [[49, 27], [49, 37]],
        l1: [[49, 50.5], [46, 64]], l2: [[48, 51], [45, 64]],
        props: [{ k: 'plate', x: 50, y: 38, r: 9 }],
      },
    ],
  },
  squat: {
    move: 1.1,
    frames: [
      {
        h: [51, 9], n: [48, 16], p: [46, 37],
        a1: [[42, 22], [47, 15]], a2: [[43, 23], [48, 16]],
        l1: [[48, 51], [50, 64]], l2: [[47, 51], [49, 64]],
        props: [{ k: 'plate', x: 47, y: 15, r: 7 }],
      },
    ],
  },
  'belt-squat': {
    move: 1.1,
    frames: [
      {
        h: [52, 10], n: [50, 17], p: [45, 35],
        a1: [[55, 25], [62, 26]], a2: [[54, 26], [61, 27]],
        l1: [[50, 46], [52, 56]], l2: [[49, 47], [51, 56]],
        props: [{ k: 'rect', x: 44, y: 56, w: 18, h: 8 }, { k: 'line', d: 'M45,35 L45,45', accent: true }, { k: 'rect', x: 38, y: 45, w: 14, h: 6 }],
      },
    ],
  },
  'db-row': { frames: [{ a1: [[57, 38], [57, 48]], props: [{ k: 'rect', x: 18, y: 45, w: 46, h: 4, legs: true }, { k: 'db', x: 57, y: 50, v: true }] }] },
  'side-er': { move: 1.2, frames: [{ a1: [[40, 52], [48, 58]], props: [{ k: 'db', x: 49, y: 59 }] }] },
  ohp: { frames: [{ a1: [[62, 24], [60, 14]], a2: [[38, 24], [40, 14]], props: [{ k: 'db', x: 60, y: 13 }, { k: 'db', x: 40, y: 13 }] }] },
  dips: {
    frames: [{ h: [53, 1], n: [52, 8], p: [50, 28], a1: [[54, 24], [55, 40]], a2: [[53, 24], [54, 40]], l1: [[47, 40], [37, 43]], l2: [[48, 41], [38, 45]] }],
  },
  pushup: {
    frames: [{ h: [78, 54], n: [70, 57], p: [44, 59], a1: [[63, 56], [70, 64]], a2: [[65, 57], [72, 64]], l1: [[31, 61], [17, 63]], l2: [[31, 62], [17, 64]] }],
  },
  bss: {
    move: 1.1,
    frames: [
      {
        h: [47, 25], n: [47, 32], p: [45, 52],
        a1: [[48, 42], [48, 52]], a2: [[46, 42], [46, 52]],
        l1: [[60, 52], [60, 64]], l2: [[36, 62], [24, 47]],
        props: [{ k: 'rect', x: 12, y: 48, w: 20, h: 4, legs: true }, { k: 'db', x: 48, y: 54, v: true }],
      },
    ],
  },
  'reverse-wrist': { frames: [{ a1: [[52, 30], [62, 25]], a2: [[50, 30], [60, 26]], props: [{ k: 'db', x: 64, y: 23, v: true }] }] },
  'step-down': {
    move: 1.4,
    frames: [{ h: [44, 0], n: [44, 7], p: [45, 27], a1: [[52, 12], [60, 13]], a2: [[51, 13], [59, 14]], l1: [[45, 39], [44, 50]], l2: [[50, 38], [55, 48]] }],
  },
  'reverse-nordic': {
    move: 1.6,
    frames: [{ h: [52, 17], n: [52, 25], p: [52, 45], a1: [[58, 30], [53, 34]], a2: [[57, 31], [52, 35]] }],
  },
  'ankle-band-mob': { hold: 1, frames: [{ h: [48, 8], n: [46, 16], p: [42, 36], a1: [[52, 25], [57, 42]], a2: [[50, 26], [55, 43]], l1: [[58, 47], [56, 64]] }] },
  'tib-raise': {
    move: 0.6,
    frames: [{ props: [{ k: 'rect', x: 30, y: -2, w: 4, h: 66 }, { k: 'line', d: 'M55,63 L62,63', accent: true }] }],
  },
  // ---------- Rumpf ----------
  jackknife: {
    move: 0.8,
    frames: [{ h: [14, 60], n: [21, 61], p: [47, 61], a1: [[12, 59], [4, 58]], a2: [[12, 60], [4, 59]], l1: [[62, 62], [78, 62]], l2: [[62, 63], [78, 63]] }],
  },
  'side-plank': { hold: 1.8, frames: [{ p: [44, 57], l1: [[30, 60], [16, 62]], l2: [[30, 61], [16, 63]] }] },
  'l-sit': { hold: 1.8, frames: [{ l1: [[51, 55], [51, 66]], l2: [[49, 55], [49, 66]] }] },
  'toes-to-bar': { move: 0.9, frames: [{ h: [50, 16], p: [50, 44], l1: [[51, 55], [51, 66]], l2: [[49, 55], [49, 66]] }] },
  swimmer: { loop: true, move: 0.35, hold: 0, holdOther: 0, frames: [{ a1: [[77, 61], [88, 63]], a2: [[77, 54], [88, 50]], l1: [[31, 62], [19, 63]], l2: [[31, 58], [19, 54]] }] },
  'mountain-climber': { loop: true, move: 0.3, hold: 0, holdOther: 0, frames: [{ l1: [[32, 57], [18, 63]], l2: [[60, 56], [52, 62]] }] },
  plank: { hold: 1.8, frames: [{ p: [46, 60], l1: [[32, 64], [18, 62]], l2: [[32, 64], [18, 63]] }] },
  'l-sit-floor': { hold: 1.4, frames: [{ l1: [[58, 42], [64, 50]], l2: [[58, 43], [64, 51]] }] },
  'reverse-crunch': { move: 1.1, frames: [{ p: [46, 61], l1: [[36, 48], [24, 61]], l2: [[37, 49], [25, 62]] }] },
  'row-crunch': { move: 0.8, frames: [{ h: [35, 32], n: [39, 40], l1: [[53, 42], [59, 52]], l2: [[54, 43], [60, 53]], a1: [[49, 40], [58, 38]], a2: [[48, 41], [57, 39]] }] },
}

export const hasAnim = (id: string) => id === 'tendon-glides' || id === 'finger-curls-single' || id === 'grip-ring' || id === 'wire-ring-roll' || id in ANIMS

// ---------- Interpolation ----------

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const NUM = /-?\d+(\.\d+)?/g

function lerp(a: unknown, b: unknown, t: number): unknown {
  if (b === undefined) return a
  if (a === undefined) return t < 0.5 ? undefined : b
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t
  if (typeof a === 'string' && typeof b === 'string') {
    const nb = b.match(NUM) ?? []
    const na = a.match(NUM) ?? []
    if (na.length !== nb.length) return t < 0.5 ? a : b
    let i = 0
    return a.replace(NUM, (m) => String(+(+m + (+nb[i++] - +m) * t).toFixed(2)))
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => lerp(x, b[i], t))
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const o: Record<string, unknown> = {}
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = lerp((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], t)
    return o
  }
  return t < 0.5 ? a : b
}

/** Zeitplan einer Animation: Liste von (Pose, Haltezeit), Bewegungszeit dazwischen. */
function timeline(id: string) {
  const a = ANIMS[id]
  const base = POSES[id]
  const poses: Pose[] = [base, ...a.frames.map((f) => ({ ...base, ...f }))]
  const holds = [a.hold ?? 0.5, ...a.frames.map(() => a.holdOther ?? 0.4)]
  // Hin und zurück: 0,1,…,n,…,1 (als Kreis gelesen)
  const order = a.loop ? poses.map((_, i) => i) : [...poses.map((_, i) => i), ...poses.map((_, i) => i).slice(1, -1).reverse()]
  const move = a.move ?? 1
  const total = order.reduce((s, i) => s + holds[i] + move, 0)
  return { poses, holds, order, move, total }
}

function poseAt(id: string, sec: number): Pose {
  const { poses, holds, order, move, total } = timeline(id)
  let t = sec % total
  for (let k = 0; k < order.length; k++) {
    const i = order[k]
    if (t < holds[i]) return poses[i]
    t -= holds[i]
    if (t < move) return lerp(poses[i], poses[order[(k + 1) % order.length]], ease(t / move)) as Pose
    t -= move
  }
  return poses[0]
}

/** Strichmännchen in Bewegung. Antippen hält an bzw. spielt weiter. */
export function AnimatedSketch({ id, mirror, size = 260, speed = 1 }: { id: string; mirror?: boolean; size?: number; speed?: number }) {
  const [sec, setSec] = useState(0)
  const [playing, setPlaying] = useState(true)
  const last = useRef<number | null>(null)
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const tick = (now: number) => {
      if (last.current != null) setSec((s) => s + ((now - last.current!) / 1000) * speed)
      last.current = now
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      last.current = null
    }
  }, [playing, speed])

  let content
  if (id === 'tendon-glides') {
    const kinds = ['flat', 'hook', 'fist', 'hook'] as const
    content = <Sketch id={id} size={size} className="anim">{glideHand(50, kinds[Math.floor(sec / 1.1) % kinds.length])}</Sketch>
  } else if (id === 'finger-curls-single') {
    const c = (sec % 1.6) / 1.6
    content = <Sketch id={id} size={size} className="anim">{fingerCurl(c < 0.5 ? c * 2 : 2 - c * 2)}</Sketch>
  } else if (id === 'grip-ring') {
    const c = (sec % 1.1) / 1.1
    content = <Sketch id={id} size={size} className="anim">{ringSqueeze(c < 0.5 ? c * 2 : 2 - c * 2)}</Sketch>
  } else if (id === 'wire-ring-roll') {
    const c = (sec % 1.4) / 1.4
    content = <Sketch id={id} size={size} className="anim">{wireRing(c < 0.5 ? c * 2 : 2 - c * 2)}</Sketch>
  } else if (ANIMS[id]) content = <Sketch id={id} mirror={mirror} size={size} className="anim" pose={poseAt(id, sec)} hideHints />
  else content = <Sketch id={id} mirror={mirror} size={size} className="anim" />

  return (
    <button className="anim-wrap" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Animation anhalten' : 'Animation abspielen'}>
      {content}
      <span className="anim-state">{playing ? '❚❚' : '▶'}</span>
    </button>
  )
}

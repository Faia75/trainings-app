import type { FingerBlock } from './types'

// Bewährte Protokolle als Startpunkt. Ziellasten trägst du nach dem ersten Max-Test ein.
export const FINGER_TEMPLATES: { name: string; blocks: FingerBlock[] }[] = [
  {
    name: 'Aufwärmen Finger (progressiv)',
    blocks: [
      { name: 'Aufwärmen 20 mm', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'both', hangSec: 7, restSec: 30, reps: 6, sets: 1, setRestSec: 0, notes: 'Last pro Wdh. steigern: 30 → 80 % Max' },
    ],
  },
  {
    name: 'Max-Test 20 mm (einarmig)',
    blocks: [
      { name: 'Peak-Force-Test', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'alternate', hangSec: 5, restSec: 120, reps: 6, sets: 1, setRestSec: 0, test: 'mvc', notes: '3× pro Hand, maximal ziehen, bester Wert zählt' },
    ],
  },
  {
    name: 'CF-Test 7/3 (einarmig)',
    blocks: [
      { name: 'CF-Test links', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'left', hangSec: 7, restSec: 3, reps: 24, sets: 1, setRestSec: 0, test: 'cf', notes: '24× 7 s voll ziehen / 3 s Pause. CF = Ø der letzten 6 Wdh.' },
      { name: 'CF-Test rechts', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'right', hangSec: 7, restSec: 3, reps: 24, sets: 1, setRestSec: 0, test: 'cf', blockRestSec: 1200, notes: '24× 7 s voll ziehen / 3 s Pause' },
    ],
  },
  {
    name: 'Max Hangs 10 s (Lopez)',
    blocks: [
      { name: 'Max Hangs 20 mm', mode: 'hang', grip: 'half crimp', edgeMm: 20, hand: 'both', hangSec: 10, restSec: 180, reps: 1, sets: 5, setRestSec: 0, notes: 'Zusatzlast so, dass ~3 s Reserve bleiben' },
    ],
  },
  {
    name: 'No-Hang Lifts einarmig',
    blocks: [
      { name: 'No-Hang 20 mm', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'alternate', hangSec: 10, restSec: 60, reps: 6, sets: 3, setRestSec: 180, targetKg: undefined, notes: 'Ziel ~85 % des Max-Tests pro Hand' },
    ],
  },
  {
    name: 'Repeaters 7/3',
    blocks: [
      { name: 'Repeaters 20 mm', mode: 'hang', grip: 'half crimp', edgeMm: 20, hand: 'both', hangSec: 7, restSec: 3, reps: 6, sets: 4, setRestSec: 180, notes: '~60–70 % Max' },
    ],
  },
  {
    name: 'Open Hand + Half Crimp Kombi',
    blocks: [
      { name: 'Half Crimp 20 mm', mode: 'hang', grip: 'half crimp', edgeMm: 20, hand: 'both', hangSec: 10, restSec: 150, reps: 1, sets: 3, setRestSec: 0 },
      { name: 'Open Hand 20 mm', mode: 'hang', grip: 'open hand', edgeMm: 20, hand: 'both', hangSec: 10, restSec: 150, reps: 1, sets: 3, setRestSec: 0 },
    ],
  },
]

/** Vorlagen fürs Hangboard (ohne Tindeq, Last über Zusatzgewicht). */
export const HANG_TEMPLATES: { name: string; blocks: FingerBlock[] }[] = [
  {
    name: 'Aufwärmen Hangboard',
    blocks: [
      { name: 'Aufwärmen 25 mm, Füsse am Boden', mode: 'hang', grip: 'half crimp', edgeMm: 25, hand: 'both', hangSec: 10, restSec: 20, reps: 6, sets: 1, setRestSec: 0, notes: 'Erst mit Füssen entlastet, dann voll hängen' },
      { name: 'Aufwärmen 20 mm', mode: 'hang', grip: 'half crimp', edgeMm: 20, hand: 'both', hangSec: 7, restSec: 30, reps: 4, sets: 1, setRestSec: 0, notes: 'Körpergewicht, locker' },
    ],
  },
  ...FINGER_TEMPLATES.filter((t) => t.blocks.every((b) => b.mode === 'hang')),
  {
    name: 'Min-Edge Hangs 10 s',
    blocks: [
      { name: 'Min-Edge', mode: 'hang', grip: 'half crimp', edgeMm: 12, hand: 'both', hangSec: 10, restSec: 180, reps: 1, sets: 5, setRestSec: 0, notes: 'Körpergewicht, kleinste Leiste mit ~3 s Reserve' },
    ],
  },
]

/** Vorlagen für den Crimpblock: einarmig, links und rechts getrennt; Gewicht am Block oder Tindeq. */
export const CRIMP_TEMPLATES: { name: string; blocks: FingerBlock[] }[] = [
  {
    name: 'Aufwärmen Crimpblock',
    blocks: [
      { name: 'Aufwärmen 20 mm', mode: 'lift', grip: 'half crimp', edgeMm: 20, hand: 'each', hangSec: 7, restSec: 30, reps: 4, sets: 1, setRestSec: 0, switchSec: 5, notes: 'Gewicht pro Wdh. steigern, locker bleiben' },
    ],
  },
  {
    name: 'Max Lifts 10 s (einarmig)',
    blocks: [
      { name: 'Max Lifts 20 mm', mode: 'lift', grip: 'half crimp', edgeMm: 20, hand: 'each', hangSec: 10, restSec: 120, reps: 1, sets: 5, setRestSec: 0, switchSec: 10, notes: 'Gewicht so, dass ~2–3 s Reserve bleiben. Schulter aktiv, kein Schwung.' },
    ],
  },
  {
    name: 'Repeater Lifts 7/3 (einarmig)',
    blocks: [
      { name: 'Repeaters 20 mm', mode: 'lift', grip: 'half crimp', edgeMm: 20, hand: 'eachSet', hangSec: 7, restSec: 3, reps: 6, sets: 3, setRestSec: 120, switchSec: 20, notes: '~60–70 % des Max-Lifts' },
    ],
  },
  {
    name: 'Open Hand + Half Crimp Lifts',
    blocks: [
      { name: 'Half Crimp 20 mm', mode: 'lift', grip: 'half crimp', edgeMm: 20, hand: 'each', hangSec: 10, restSec: 90, reps: 1, sets: 3, setRestSec: 0, switchSec: 10 },
      { name: 'Open Hand 20 mm', mode: 'lift', grip: 'open hand', edgeMm: 20, hand: 'each', hangSec: 10, restSec: 90, reps: 1, sets: 3, setRestSec: 0, switchSec: 10 },
    ],
  },
  {
    name: 'Tindeq No-Hang einarmig',
    blocks: [
      { name: 'No-Hang 20 mm (Tindeq)', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'each', hangSec: 10, restSec: 60, reps: 3, sets: 3, setRestSec: 180, switchSec: 10, notes: 'Ziel ~85 % des Max-Tests pro Hand, Live-Kraftkurve' },
    ],
  },
  {
    name: 'Tindeq Max-Test einarmig',
    blocks: [
      { name: 'Peak-Force-Test 20 mm', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'each', hangSec: 5, restSec: 120, reps: 3, sets: 1, setRestSec: 0, switchSec: 20, notes: 'Maximal ziehen, bester Wert pro Hand zählt' },
    ],
  },
]

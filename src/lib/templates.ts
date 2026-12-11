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
      { name: 'Peak-Force-Test', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'alternate', hangSec: 5, restSec: 120, reps: 6, sets: 1, setRestSec: 0, notes: '3× pro Hand, maximal ziehen, bester Wert zählt' },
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

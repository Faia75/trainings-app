import type { AppConfig, FingerBlock, Session } from '../src/lib/types'

// Erfundene Beispieldaten
export const cfg: AppConfig = { hrEasyMax: 150, finger: { mvcL: 40, mvcR: 44 } }
export const block = (o: Partial<FingerBlock> = {}): FingerBlock => ({
  name: 'Max Pulls', mode: 'pull', grip: 'half crimp', edgeMm: 20, hand: 'alternate', hangSec: 10, restSec: 60, reps: 6, sets: 1, setRestSec: 0, pct: 80, pctOf: 'mvc', kgL: 32, kgR: 32, ...o,
})
export const session = (o: Partial<Session> = {}): Session => ({ id: 'a', date: '2026-03-10', section: 'climbing', type: 'finger', status: 'planned', title: 'Finger', durationMin: 60, intensity: 'hard', finger: { blocks: [block()] }, ...o })
export const run = (o: Partial<Session> = {}): Session => ({ id: 'r', date: '2026-03-10', section: 'endurance', type: 'run', status: 'planned', title: 'Lauf', durationMin: 60, ...o })

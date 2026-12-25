import { expect, test } from 'vitest'
import { ANIMS, poseAt, timeline } from '../src/components/SketchAnim'
import { POSES, SKETCH_IDS, type P } from '../src/components/Sketch'
import { DEFAULT_ROUTINES, EXERCISES, exDef, matchExercise, routineSec } from '../src/lib/exercises'
import { EX_INFO } from '../src/lib/exerciseInfo'

const id = (name: string) => matchExercise(name)?.id

test('Übungsname findet die richtige Übung, auch wenn ein kürzerer Name darin steckt', () => {
  expect(id('Wand-Frosch')).toBe('wall-frog')
  expect(id('Halber Frosch')).toBe('half-frog')
  expect(id('Frosch-Schaukeln')).toBe('frog-rock')
  expect(id('Wadenheben')).toBe('calf-raise')
  expect(id('Wadenheben sitzend (Soleus)')).toBe('soleus-raise')
  expect(id('Rumänisches Kreuzheben')).toBe('rdl')
  expect(id('Bulgarian Split Squat')).toBe('bss')
  expect(id('Tibialis Raises an der Wand')).toBe('tib-raise')
  expect(id('Blackroll Oberschenkel')).toBe('blackroll-quad')
  expect(id('Blackroll Rücken')).toBeUndefined()
  expect(id('Einarmiges Latziehen am Kabel links')).toBe('lat-pulldown-1arm')
  expect(id('Lat Pulldown')).toBe('lat-pulldown-1arm')
  expect(id('Kindhaltung mit Lat-Dehnung')).toBe('childs-lat')
  expect(id('Klimmzüge mit Zusatzgewicht')).toBe('weighted-pullup')
})

test('jede Übung findet über ihren eigenen Namen sich selbst', () => {
  for (const e of EXERCISES) expect(matchExercise(e.name)?.name, e.name).toBe(e.name)
})

test('zusammengelegte Übung bleibt über die alte id erreichbar', () => {
  expect(exDef('standing-pancake')?.id).toBe('straddle-fold-flat')
})

test('jede Übung hat Anleitung, Skizze und Animation', () => {
  for (const e of EXERCISES) {
    const sketch = e.sketch ?? e.id
    expect(EX_INFO[e.id] ?? EX_INFO[sketch], `Anleitung ${e.id}`).toBeTruthy()
    expect(SKETCH_IDS, `Skizze ${e.id}`).toContain(sketch)
  }
  for (const k of Object.keys(POSES)) expect(ANIMS[k], `Animation ${k}`).toBeTruthy()
})

test('Routinen verweisen auf vorhandene Übungen und dauern so lange, wie ihr Name sagt', () => {
  for (const r of DEFAULT_ROUTINES) {
    for (const i of r.items) expect(exDef(i.ex), `${r.id}: ${i.ex}`).toBeTruthy()
    const min = r.name.match(/\((\d+) min\)/)?.[1]
    if (!min) continue
    const sec = routineSec(r)
    expect(Math.abs(sec / 60 - Number(min)), `${r.name}: ${(sec / 60).toFixed(1)} min`).toBeLessThanOrEqual(1)
  }
})

test('Seitenansichten: Hände, Knie und Füsse gehen in der Bewegung nicht unter den Boden', () => {
  for (const k of Object.keys(ANIMS)) {
    if (!POSES[k] || ANIMS[k].flat) continue
    const { poses, total } = timeline(k)
    const floor = Math.max(65, ...poses.flatMap((p) => [p.a1, p.a2, p.l1, p.l2].flat().map((x: P) => x[1])))
    for (let i = 0; i <= 40; i++) {
      const p = poseAt(k, (total * i) / 40)
      for (const [, y] of [p.a1, p.a2, p.l1, p.l2].flat()) expect(y, `${k} bei ${i}/40`).toBeLessThanOrEqual(floor + 1.5)
    }
  }
})

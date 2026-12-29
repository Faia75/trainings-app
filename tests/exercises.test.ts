import { expect, test } from 'vitest'
import { ANIMS, poseAt, timeline } from '../src/components/SketchAnim'
import { POSES, SKETCH_IDS, type P } from '../src/components/Sketch'
import { CORE_ROUTINES, DEFAULT_ROUTINES, EXERCISES, exDef, matchExercise, routineSec, routineSteps } from '../src/lib/exercises'
import { EX_INFO } from '../src/lib/exerciseInfo'

const id = (name: string) => matchExercise(name)?.id

test('Übungsname findet die richtige Übung, auch wenn ein kürzerer Name darin steckt', () => {
  expect(id('Wand-Frosch')).toBe('wall-frog')
  expect(id('Halber Frosch')).toBe('half-frog')
  expect(id('Frosch-Schaukeln')).toBe('frog-rock')
  expect(id('Einbeinstand, je Seite')).toBe('single-leg-stand')
  expect(id('Single Leg Balance')).toBe('single-leg-stand')
  expect(id('Einbeiniges Wadenheben')).toBe('calf-raise')
  expect(id('Wadenheben')).toBe('calf-raise')
  expect(id('Wadenheben sitzend (Soleus)')).toBe('soleus-raise')
  expect(id('Single-Leg Calf Raises')).toBe('calf-raise')
  expect(id('Soleus Raises')).toBe('soleus-raise')
  expect(id('Wall Sit')).toBe('wall-sit')
  expect(id('Wall Sit Extension')).toBe('wall-sit-extension')
  expect(id('Sissy Squat')).toBe('assisted-sissy-squat')
  expect(id('Bear Squat')).toBe('single-leg-bear-squat')
  expect(id('Kurze Ausfallschritte')).toBe('short-step-lunge')
  expect(id('Kniebeuge')).toBe('squat')
  expect(id('Rumänisches Kreuzheben')).toBe('rdl')
  expect(id('Schulterdrücken')).toBe('ohp')
  expect(id('Schulterdrücken mit Kurzhanteln im Sitzen')).toBe('ohp')
  expect(id('Schulterdrücken mit Langhantel im Sitzen')).toBe('ohp')
  expect(id('Overhead Press')).toBe('ohp')
  expect(id('Bulgarian Split Squat')).toBe('bss')
  expect(id('Tibialis Raises an der Wand')).toBe('tib-raise')
  expect(id('Blackroll Oberschenkel')).toBe('blackroll-quad')
  expect(id('Blackroll Rücken')).toBeUndefined()
  expect(id('Single Leg RDL')).toBe('single-leg-rdl')
  expect(id('Kreuzheben')).toBe('deadlift')
  expect(id('Einarmiges Schulterdrücken mit Kurzhantel')).toBe('db-press-single')
  expect(id('Medizinballstoss 2 kg')).toBe('med-ball-throw')
  expect(id('Unterarmstütz, Füsse im Sekundentakt abwechselnd anheben')).toBe('plank-march')
  expect(id('Explosive Liegestütze, Hände auf der Bank')).toBe('explosive-pushup')
  expect(id('Plyo Push-up')).toBe('explosive-pushup')
  expect(id('Liegestütze')).toBe('pushup')
  expect(id('Unterarmstütz')).toBe('plank')
  expect(id('Pancake mit Rucksack')).toBe('pancake-gm')
  expect(id('Pancake')).toBe('pancake')
  expect(id('Hüftkreise')).toBe('hip-circles')
  expect(id('Innenrotation im Sitzen')).toBe('hip-ir')
  expect(id('Schulter-Aussenrotation')).toBe('side-er')
  expect(id('Fuss seitlich an der Wand hochheben')).toBe('wall-foot-raise')
  expect(id('Beinrückseite im Türrahmen')).toBe('doorway-hamstring')
  expect(id('Beinrückseite')).toBe('hamstring')
  expect(id('Hüftbeuger an der Tischkante')).toBe('hip-flexor-edge')
  expect(id('Lat-Dehnung, Ellbogen auf dem Stuhl')).toBe('chair-lat')
  expect(id('Kindhaltung mit Lat-Dehnung')).toBe('childs-lat')
  expect(id('Knee to Wall')).toBe('knee-to-wall')
  expect(id('BWS auf der Blackroll strecken')).toBe('roller-extension')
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

test('Wechselzeiten: Mobilität und Dehnen «Weiter» vor der nächsten Übung und 10 s je Seite, Finger-Aufwärmen und Rumpf bleiben kurz', () => {
  const secs = (r: (typeof DEFAULT_ROUTINES)[number], kind: string) => [...new Set(routineSteps(r).filter((s) => s.kind === kind).map((s) => s.sec))]
  for (const r of DEFAULT_ROUTINES) {
    const finger = r.id === 'warmup-finger'
    expect(secs(r, 'rest'), r.id).toEqual(finger ? [5] : [])
    expect(secs(r, 'wait'), r.id).toEqual(finger ? [] : [25])
    for (const s of secs(r, 'side')) expect(s, r.id).toBe(finger ? 5 : 10)
  }
  for (const r of CORE_ROUTINES) expect(secs(r, 'rest'), r.id).toEqual([15])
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

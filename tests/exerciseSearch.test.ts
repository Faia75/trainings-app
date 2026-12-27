import { expect, test } from 'vitest'
import { EXERCISES } from '../src/lib/exercises'
import { searchExercises } from '../src/lib/exerciseSearch'

const ids = (q: string) => searchExercises(q).map((e) => e.id)

test('leere Suche zeigt alle Übungen', () => {
  expect(ids('  ')).toHaveLength(EXERCISES.length)
})

test('jede Übung ist über ihren Namen auffindbar', () => {
  for (const e of EXERCISES) expect(ids(e.name), e.name).toContain(e.id)
})

test('Umlaute, Umschrift und Bindestriche spielen keine Rolle', () => {
  expect(ids('Hüfte')).toEqual(ids('huefte'))
  expect(ids('hufte')).toEqual(ids('Hüfte'))
  expect(ids('stepdown')).toContain('step-down')
  expect(ids('step down')).toContain('step-down')
})

test('findet Muskeln, Bereiche und andere Schreibweisen', () => {
  expect(ids('Waden')).toContain('calf-raise')
  expect(ids('Rumpf')).toContain('plank')
  expect(ids('Deadlift')).toContain('deadlift')
})

test('alle Wörter müssen passen, Treffer im Namen stehen zuerst', () => {
  expect(ids('kreuzheben einbeinig')).toEqual(['single-leg-rdl'])
  expect(searchExercises('frosch')[0].name).toMatch(/frosch/i)
  expect(ids('xyzxyz')).toEqual([])
})

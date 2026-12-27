// Suche in der Übungsbibliothek: Name, Bereich, Muskeln und Kurzhinweis, tolerant bei Umlauten und Bindestrichen.

import { REGION_LABEL } from '../components/BodyMap'
import { EX_INFO } from './exerciseInfo'
import { EXERCISES, EX_CAT_LABEL, matchExercise, type ExDef } from './exercises'

/** «Hüfte», «Huefte» und «hufte» werden gleich, Bindestriche und Satzzeichen zu Leerzeichen. */
const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/([aou])e/g, '$1')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Kurze Wörter nur am Wortanfang («arm» nicht in «warm»), ab 4 Zeichen auch mitten im Wort («hantel» in «Kurzhantel»). */
const has = (text: string, word: string) => ` ${text}`.includes(word.length < 4 ? ` ${word}` : word)

const INDEX = EXERCISES.map((e) => {
  const name = fold(e.name)
  const regions = Object.values(EX_INFO[e.id]?.t ?? {}).flat()
  return {
    e,
    name,
    joined: name.replaceAll(' ', ''), // «stepdown» findet «Step-down»
    about: fold([EX_CAT_LABEL[e.cat], ...regions.map((r) => REGION_LABEL[r])].join(' ')),
    cue: fold(e.cue),
  }
})

/** Alle Suchwörter müssen vorkommen. Treffer im Namen zuerst, dann Bereich und Muskeln, dann Hinweis. */
export function searchExercises(query: string): ExDef[] {
  const words = fold(query).split(' ').filter(Boolean)
  if (!words.length) return EXERCISES
  const rank = (x: (typeof INDEX)[number]) => {
    const each = words.map((w) => (x.name.includes(w) || x.joined.includes(w) ? 0 : has(x.about, w) ? 1 : has(x.cue, w) ? 2 : 3))
    return Math.max(...each)
  }
  const hits = INDEX.map((x) => ({ e: x.e, r: rank(x) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r)
    .map((x) => x.e)
  if (hits.length) return hits
  const alias = matchExercise(query.trim()) // andere Schreibweisen, z.B. «Deadlift»
  return alias ? [alias] : []
}

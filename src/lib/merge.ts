// Drei-Wege-Zusammenführung für config.json: nur eigene Änderungen (base -> mine) auf den aktuellen Stand (theirs) legen.
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Gleichheit unabhängig von der Reihenfolge der Schlüssel; undefined zählt wie "fehlt". */
export const same = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (isObj(a) && isObj(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]))
  return false
}

const hasIds = (l: unknown[]) => l.every((x) => isObj(x) && typeof x.id === 'string')

export function merge3(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(mine, base)) return theirs
  if (same(theirs, base) || same(mine, theirs)) return mine
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {}
    const out: Record<string, unknown> = {}
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = merge3(b[k], mine[k], theirs[k])
      if (v !== undefined) out[k] = v
    }
    return out
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : []
    // Listen mit id (Routinen, Ziele, Blöcke …): Eintrag für Eintrag
    if (hasIds([...b, ...mine, ...theirs])) {
      type E = { id: string }
      const find = (l: unknown[], id: string) => (l as E[]).find((x) => x.id === id)
      const ids = [...new Set([...(mine as E[]), ...(theirs as E[])].map((x) => x.id))]
      return ids.map((id) => merge3(find(b, id), find(mine, id), find(theirs, id))).filter((x) => x !== undefined)
    }
    // Listen aus Objekten ohne id (Testverlauf): Hinzugefügtes und Entferntes übernehmen
    if ([...b, ...mine, ...theirs].every(isObj)) {
      const has = (l: unknown[], x: unknown) => l.some((y) => same(x, y))
      return [...theirs.filter((x) => has(mine, x) || !has(b, x)), ...mine.filter((x) => !has(b, x) && !has(theirs, x))]
    }
  }
  return mine
}

export type Path = (string | number)[]
/** Beide Seiten haben dasselbe Feld verschieden geändert: mine gilt vorerst, other ist der Wert des anderen Geräts. */
export type OnClash = (path: Path, mine: unknown, other: unknown) => void

/**
 * Zusammenführung für eine Einheit oder einen Tages-Check: Feld für Feld, nur eigene Änderungen (base -> mine) überschreiben.
 * Listen gleicher Länge (Übungen, Sätze) gehen Eintrag für Eintrag, sonst gilt die eigene Liste als Ganzes.
 */
export function mergeEdit(base: unknown, mine: unknown, theirs: unknown, clash?: OnClash, path: Path = []): unknown {
  if (same(mine, base)) return theirs
  if (same(theirs, base) || same(mine, theirs)) return mine
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {}
    const out: Record<string, unknown> = {}
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = mergeEdit(b[k], mine[k], theirs[k], clash, [...path, k])
      if (v !== undefined) out[k] = v
    }
    return out
  }
  if ([base, mine, theirs].every((l) => Array.isArray(l) && l.length === (mine as unknown[]).length && l.every(isObj)))
    return (mine as unknown[]).map((m, i) => mergeEdit((base as unknown[])[i], m, (theirs as unknown[])[i], clash, [...path, i]))
  clash?.(path, mine, theirs)
  return mine
}

export const getAt = (o: unknown, path: Path): unknown => path.reduce<unknown>((v, k) => (v as Record<string | number, unknown> | undefined)?.[k], o)
export function setAt<T>(o: T, [k, ...rest]: Path, value: unknown): T {
  const copy = (Array.isArray(o) ? [...o] : { ...o }) as Record<string | number, unknown>
  const v = rest.length ? setAt(copy[k] ?? {}, rest, value) : value
  if (v === undefined && !Array.isArray(o)) delete copy[k]
  else copy[k] = v
  return copy as T
}

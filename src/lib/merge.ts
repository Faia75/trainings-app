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

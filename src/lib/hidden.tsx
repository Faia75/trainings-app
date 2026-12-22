// Ein-/ausgeblendete Kategorien je Bereich (Kalender und Übersichten teilen sich die Auswahl).
import { safeSet } from './idb'
import { useEffect, useState } from 'react'

const KEY = 'ta-cal-hidden'
const EVT = 'ta-hidden'

const read = (): Record<string, string[]> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}

/** Ausgeblendete Kategorien (Typ bzw. Gruppe) für einen Bereich, z.B. "climbing" oder "all". */
export function useHidden(section: string): [Set<string>, (key: string) => void] {
  const [all, setAll] = useState(read)
  useEffect(() => {
    const on = () => setAll(read())
    window.addEventListener(EVT, on)
    return () => window.removeEventListener(EVT, on)
  }, [])
  const hidden = new Set(all[section] ?? [])
  const toggle = (k: string) => {
    const next = new Set(hidden)
    if (next.has(k)) next.delete(k)
    else next.add(k)
    safeSet(KEY, JSON.stringify({ ...read(), [section]: [...next] }))
    window.dispatchEvent(new Event(EVT))
  }
  return [hidden, toggle]
}

export interface ToggleItem {
  key: string
  label: string
  color: string
  has: boolean // kommt im Zeitraum vor (sonst abgeschwächt)
}

/** Checkbox-Liste wie in einem Kalender: Kategorie antippen = ein-/ausblenden. */
export function CategoryToggles({ items, hidden, onToggle }: { items: ToggleItem[]; hidden: Set<string>; onToggle: (k: string) => void }) {
  return (
    <div className="cal-toggles">
      {items.map((c) => (
        <label key={c.key} className={`cal-toggle ${c.has || hidden.has(c.key) ? '' : 'empty'}`} style={{ '--c': c.color } as React.CSSProperties}>
          <input type="checkbox" checked={!hidden.has(c.key)} onChange={() => onToggle(c.key)} />
          <i aria-hidden="true">✓</i>
          {c.label}
        </label>
      ))}
    </div>
  )
}

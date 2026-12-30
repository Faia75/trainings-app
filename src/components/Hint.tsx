import { useEffect, useState } from 'react'
import { safeSet } from '../lib/idb'

/** Erklärung, die nach dem ersten Lesen eingeklappt bleibt. id: gleicher Text, gleiche id. */
export function Hint({ id, text }: { id: string; text: string }) {
  const key = `ta-hint-${id}`
  const [open, setOpen] = useState(() => !localStorage.getItem(key))
  useEffect(() => {
    const t = setTimeout(() => safeSet(key, '1'), 4000) // lang genug zum Lesen
    return () => clearTimeout(t)
  }, [key])
  return open ? (
    <p className="hint">{text}</p>
  ) : (
    <button type="button" className="hint-more" onClick={() => setOpen(true)}>
      ⓘ Was zählt?
    </button>
  )
}

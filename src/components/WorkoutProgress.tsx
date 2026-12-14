/**
 * Fortschritt eines durchgeplanten Workouts: Übung x/y, Satz, wie viele noch anstehen,
 * darunter eine Leiste mit allen Übungen (erledigt / aktuell / offen).
 */
export type ProgressItem = { label: string; done: number; total: number }

export function WorkoutProgress({ items, current, unit = 'Satz', dark }: { items: ProgressItem[]; current: number; unit?: string; dark?: boolean }) {
  if (!items.length) return null
  const cur = items[Math.min(current, items.length - 1)]
  const finished = current >= items.length
  const left = items.slice(current + 1).length
  const setsLeft = items.reduce((a, it) => a + Math.max(0, it.total - it.done), 0)
  return (
    <div className={`wo-prog ${dark ? 'dark' : ''}`}>
      <div className="wo-prog-head">
        {finished ? (
          <b>Alle {items.length} Übungen erledigt ✓</b>
        ) : (
          <>
            <b>
              Übung {current + 1}/{items.length}
              {cur.total > 1 ? ` · ${unit} ${Math.min(cur.done + 1, cur.total)}/${cur.total}` : ''}
            </b>
            <span>
              {left ? `noch ${left} ${left === 1 ? 'Übung' : 'Übungen'}` : 'letzte Übung'}
              {setsLeft > 1 && items.some((it) => it.total > 1) ? ` · ${setsLeft} ${unit === 'Satz' ? 'Sätze' : unit} offen` : ''}
            </span>
          </>
        )}
      </div>
      <div className="wo-prog-bar">
        {items.map((it, i) => (
          <span key={i} className={i < current || it.done >= it.total ? 'done' : i === current ? 'cur' : ''} title={it.label}>
            <i style={{ width: `${(Math.min(it.done, it.total) / Math.max(1, it.total)) * 100}%` }} />
          </span>
        ))}
      </div>
    </div>
  )
}

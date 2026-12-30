import { useMemo, useRef, useState } from 'react'
import { CORE_ROUTINES, DEFAULT_ROUTINES, EXERCISES, EX_CAT_LABEL, MOB_REST_SEC, exDef, routineSec, sideSecOf, sketchOf, waitsForTap, type ExCat, type ExDef, type TimedRoutine } from '../lib/exercises'
import { searchExercises } from '../lib/exerciseSearch'
import { Sketch } from '../components/Sketch'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import { fmtSec } from './RoutineTimer'

function ExerciseTile({ e, onOpen }: { e: ExDef; onOpen: () => void }) {
  return (
    <button className="ex-tile" onClick={onOpen}>
      <Sketch {...sketchOf(e)} size={120} />
      <b>{e.name}</b>
      <span>{e.cue}</span>
      <span className="ex-more">ⓘ Details & Animation</span>
    </button>
  )
}

/** Übungsbibliothek: alle Übungen mit Skizze und Hinweis, durchsuchbar. */
export function ExerciseGallery({ initial = '' }: { initial?: string }) {
  const [q, setQ] = useState(initial)
  const input = useRef<HTMLInputElement>(null)
  const cats = [...new Set(EXERCISES.map((e) => e.cat))]
  const searching = !!q.trim()
  const hits = useMemo(() => searchExercises(q), [q])
  const search = (v: string) => {
    setQ(v)
    window.scrollTo(0, 0) // beste Treffer stehen oben
  }
  const open = (id: string) => {
    // Suche in der Adresse merken, damit «Zurück» wieder die Treffer zeigt
    history.replaceState(history.state, '', searching ? `#/uebungen?q=${encodeURIComponent(q.trim())}` : '#/uebungen')
    go(`uebungen/${id}`, { keepScroll: true })
  }
  const grid = (list: ExDef[]) => (
    <div className="ex-grid">
      {list.map((e) => (
        <ExerciseTile key={e.id} e={e} onOpen={() => open(e.id)} />
      ))}
    </div>
  )
  return (
    <div className="page">
      <h2>Übungen</h2>
      <p className="muted">Übung antippen: Zielbereich, Animation und worauf du achten solltest.</p>
      <form
        className="ex-search"
        role="search"
        onSubmit={(ev) => {
          ev.preventDefault()
          input.current?.blur() // «Suchen» auf der Tastatur klappt sie ein
        }}
      >
        <input
          ref={input}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Übungen durchsuchen"
          placeholder="Übung oder Muskel suchen"
          value={q}
          onChange={(ev) => search(ev.target.value)}
        />
        {q && (
          <button
            type="button"
            aria-label="Suche löschen"
            onClick={() => {
              search('')
              input.current?.focus()
            }}
          >
            ✕
          </button>
        )}
      </form>
      {searching ? (
        <section>
          <h3 role="status">{hits.length === 1 ? '1 Treffer' : `${hits.length} Treffer`}</h3>
          {hits.length ? grid(hits) : <p className="muted">Keine Übung zu «{q.trim()}» gefunden. Versuche einen Muskel wie «Waden» oder einen Bereich wie «Rumpf».</p>}
        </section>
      ) : (
        cats.map((c) => (
          <section key={c}>
            <h3>{EX_CAT_LABEL[c]}</h3>
            {grid(EXERCISES.filter((e) => e.cat === c))}
          </section>
        ))
      )}
    </div>
  )
}

/** Kleine Skizzenreihe als Vorschau einer Routine. */
export function SketchStrip({ r, max = 7 }: { r: TimedRoutine; max?: number }) {
  const ids = [...new Set(r.items.map((x) => x.ex))]
  return (
    <span className="sketch-strip">
      {ids.slice(0, max).map((id) => {
        const d = exDef(id)
        return d ? <Sketch key={id} {...sketchOf(d)} size={44} /> : null
      })}
      {ids.length > max && <span className="more">+{ids.length - max}</span>}
    </span>
  )
}

function RoutineCard({ r, own }: { r: TimedRoutine; own?: boolean }) {
  return (
    <button className="card routine-card" onClick={() => go(`routine/${r.id}`)}>
      <span className="routine-head">
        <b>{r.name}</b>
        <span className="muted">
          {fmtSec(routineSec(r))} · {r.items.length} Übungen{own ? ' · eigene' : ''}
        </span>
      </span>
      <SketchStrip r={r} />
    </button>
  )
}

/** Bereich Mobilität & Dehnen (kind mobility) bzw. Rumpf (kind core). */
export function RoutineView({ kind, edit }: { kind: 'mobility' | 'core'; edit?: string }) {
  const { config } = useStore()
  const own = config.mobilityRoutines ?? []
  if (kind === 'mobility' && edit) {
    const base = edit === 'neu' ? undefined : own.find((r) => r.id === edit) ?? DEFAULT_ROUTINES.find((r) => r.id === edit)
    return <RoutineBuilder key={edit} routine={base} isOwn={!!own.find((r) => r.id === edit)} />
  }
  if (kind === 'core')
    return (
      <div className="page tracker">
        <h2>💪 Rumpf</h2>
        <p className="muted">Zehn Übungen nacheinander mit Timer. Der Timer zeigt jede Übung als Skizze und die Pause bis zur nächsten.</p>
        {CORE_ROUTINES.map((r) => (
          <RoutineCard key={r.id} r={r} />
        ))}
      </div>
    )
  return (
    <div className="page tracker">
      <h2>🧘 Mobilität & Dehnen</h2>
      <button className="card free-card" onClick={() => go('mobil')}>
        <span className="free-icon">✍️</span>
        <span>
          <b>Frei trainieren</b>
          <span className="sub">Übungen spontan wählen, Zeit je Übung, Countdown je Seite</span>
        </span>
        <span className="chev">›</span>
      </button>
      <div className="trk-label">Gespeicherte Routinen</div>
      {DEFAULT_ROUTINES.map((r) => (
        <RoutineCard key={r.id} r={r} />
      ))}
      {own.map((r) => (
        <RoutineCard key={r.id} r={r} own />
      ))}
      <button className="btn" onClick={() => go('mobility/neu')}>
        ＋ Eigene Routine
      </button>
      <p className="hint">Routine antippen: mit Timer durchgehen oder ohne Timer als erledigt eintragen.</p>
    </div>
  )
}

/** Eigene Mobilitäts-/Dehnroutine zusammenstellen (gespeichert in config.json mobilityRoutines). */
function RoutineBuilder({ routine, isOwn }: { routine?: TimedRoutine; isOwn: boolean }) {
  const { config, saveConfig } = useStore()
  const [r, setR] = useState<TimedRoutine>(() =>
    routine
      ? { ...routine, id: isOwn ? routine.id : newId(), name: isOwn ? routine.name : `${routine.name} (angepasst)`, items: routine.items.map((x) => ({ ...x })) }
      : { id: newId(), name: 'Meine Routine', kind: 'mobility', restSec: MOB_REST_SEC, items: [] },
  )
  const [cat, setCat] = useState<ExCat>('mobility')
  const [busy, setBusy] = useState(false)
  const own = config.mobilityRoutines ?? []
  const set = (items: TimedRoutine['items']) => setR({ ...r, items })
  const move = (i: number, d: number) => {
    const items = [...r.items]
    const [x] = items.splice(i, 1)
    items.splice(Math.max(0, Math.min(items.length, i + d)), 0, x)
    set(items)
  }
  const save = async () => {
    setBusy(true)
    const list = own.some((x) => x.id === r.id) ? own.map((x) => (x.id === r.id ? r : x)) : [...own, r]
    await saveConfig({ ...config, mobilityRoutines: list })
    go('mobility')
  }
  const del = async () => {
    setBusy(true)
    await saveConfig({ ...config, mobilityRoutines: own.filter((x) => x.id !== r.id) })
    go('mobility')
  }
  return (
    <div className="page tracker">
      <h2>{isOwn ? 'Routine bearbeiten' : 'Eigene Routine'}</h2>
      <label>
        Name
        <input value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} />
      </label>
      <div className="seg">
        {(['mobility', 'stretch'] as const).map((k) => (
          <button key={k} className={r.kind === k ? 'on' : ''} onClick={() => setR({ ...r, kind: k })}>
            {EX_CAT_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="trk-label">
        Ablauf · {fmtSec(routineSec(r))} · Wechsel: {waitsForTap(r) ? 'Übung mit «Weiter»' : `Übung ${r.restSec} s`}, Seite {sideSecOf(r)} s
      </div>
      {r.items.length === 0 && <p className="muted">Unten Übungen antippen, um sie hinzuzufügen.</p>}
      {r.items.map((x, i) => {
        const d = exDef(x.ex)
        if (!d) return null
        return (
          <div key={i} className="card builder-row">
            <Sketch {...sketchOf(d)} size={56} />
            <span className="builder-name">
              <b>{d.name}</b>
              <span className="muted">{d.perSide ? 'je Seite' : ''}</span>
            </span>
            <span className="builder-sec">
              <button onClick={() => set(r.items.map((y, j) => (j === i ? { ...y, sec: Math.max(10, y.sec - 15) } : y)))}>−</button>
              <b>{x.sec}s</b>
              <button onClick={() => set(r.items.map((y, j) => (j === i ? { ...y, sec: y.sec + 15 } : y)))}>+</button>
            </span>
            <span className="builder-move">
              <button onClick={() => move(i, -1)} aria-label="nach oben">
                ↑
              </button>
              <button onClick={() => move(i, 1)} aria-label="nach unten">
                ↓
              </button>
              <button onClick={() => set(r.items.filter((_, j) => j !== i))} aria-label="entfernen">
                ✕
              </button>
            </span>
          </div>
        )
      })}
      <div className="trk-label">Übung hinzufügen</div>
      <div className="trk-chips">
        {(['mobility', 'stretch', 'core', 'knee', 'ankle'] as ExCat[]).map((c) => (
          <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
            {EX_CAT_LABEL[c]}
          </button>
        ))}
      </div>
      <div className="ex-grid small">
        {EXERCISES.filter((e) => e.cat === cat).map((e) => (
          <button key={e.id} className="ex-tile" onClick={() => set([...r.items, { ex: e.id, sec: e.sec ?? 45 }])}>
            <Sketch {...sketchOf(e)} size={80} />
            <b>{e.name}</b>
          </button>
        ))}
      </div>
      <button className="trk-save" disabled={busy || !r.items.length || !r.name.trim()} onClick={save}>
        {busy ? 'Speichere …' : '✓ Routine speichern'}
      </button>
      {isOwn && (
        <button className="btn danger" disabled={busy} onClick={del}>
          Routine löschen
        </button>
      )}
    </div>
  )
}

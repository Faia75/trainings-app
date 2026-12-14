import { useEffect, useMemo, useState } from 'react'
import { useStore, newId } from '../lib/store'
import { go } from '../lib/router'
import { addDays, dayLabel, fmtDuration, shortDate, today, weekStart, WEEKDAYS } from '../lib/dates'
import { GROUPS, groupColor, groupOf, sessionColor, typeInfo } from '../lib/categories'
import { acwr } from '../lib/stats'
import type { Goal, PlanBlock, Section, Session } from '../lib/types'

type Filter = 'all' | Section
const FILTER_KEY = 'ta-plan-filter'
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Alle' },
  { key: 'climbing', label: 'Klettern' },
  { key: 'endurance', label: 'Ausdauer' },
  { key: 'health', label: 'Mobilität' },
]

export const blockWeeks = (b: PlanBlock) => (b.deloadWeek ?? 3) + 1
export const blockEnd = (b: PlanBlock) => addDays(b.start, blockWeeks(b) * 7 - 1)
type WeekKind = 'build' | 'peak' | 'deload' | 'plain'
const weekKind = (b: PlanBlock, w: number): WeekKind => (w === (b.deloadWeek ?? 3) ? 'deload' : w === (b.deloadWeek ?? 3) - 1 ? 'peak' : 'build')
const WEEK_LABEL = { build: 'Aufbau', peak: 'Peak', deload: 'Deload', plain: 'Mobilität & Reha' } as const
/** Mobilität & Reha: immer 4 gleiche Wochen, ohne Deload. */
const HEALTH_WEEKS = 4

const h = (min: number) => (min / 60).toFixed(1)

/** Eine Zeile mit den wichtigsten Details einer Einheit (für die Alle-Ansicht). */
export function sessionDetails(s: Session): string[] {
  const out: string[] = []
  for (const b of s.finger?.blocks ?? []) {
    const parts = [`${b.sets > 1 ? `${b.sets}× ` : ''}${b.reps}×${b.hangSec} s`]
    if (b.edgeMm) parts.push(`${b.edgeMm} mm`)
    if (b.grip && b.grip !== 'other') parts.push(b.grip)
    if (b.addedKg) parts.push(`${b.addedKg > 0 ? '+' : ''}${b.addedKg} kg`)
    if (b.targetKg) parts.push(`Ziel ${b.targetKg} kg`)
    if (b.restSec) parts.push(`${b.restSec} s Pause`)
    out.push(`${b.name}: ${parts.join(' · ')}`)
  }
  if (s.board) out.push(`${s.board.name}${s.board.angle ? ` ${s.board.angle}°` : ''}`)
  if (s.campus?.routine) out.push(`Campus: ${s.campus.routine}`)
  if (s.problems?.length) out.push(`${s.problems.length} Boulder · ${s.problems.filter((p) => p.sent).length} Tops`)
  const e = s.endurance
  if (e) {
    const p = [e.distanceKm && `${e.distanceKm.toFixed(1)} km`, e.elevationM && `${Math.round(e.elevationM)} hm`, e.avgHr && `Ø ${Math.round(e.avgHr)} bpm`, e.avgWatts && `Ø ${Math.round(e.avgWatts)} W`].filter(Boolean)
    if (p.length) out.push(p.join(' · '))
  }
  if (s.exercises?.length)
    out.push(s.exercises.map((x) => `${x.name}${x.sets ? ` ${x.sets}×${x.reps ?? ''}` : ''}${x.durationSec ? ` ${x.durationSec}s` : ''}${x.load ? ` (${x.load})` : ''}`).join(' · '))
  const meta = [fmtDuration(s.durationMin), s.intensity && { easy: 'locker', moderate: 'mittel', hard: 'hart' }[s.intensity], s.rpe && `RPE ${s.rpe}`].filter(Boolean)
  if (meta.length) out.push(meta.join(' · '))
  if (s.notes) out.push(s.notes.split('\n')[0])
  return out
}

interface Item {
  s: Session // geplante Einheit, oder ungeplant erledigte
  done?: Session // passende erledigte Einheit
  state: 'done' | 'planned' | 'missed' | 'extra'
}

/** Geplante Einheiten mit Erledigtem abgleichen: gleicher Tag + gleiche Kategorie. */
function matchItems(block: PlanBlock, list: Session[]): Item[] {
  const t = today()
  const plan = list.filter((s) => s.planId === block.id || (s.status !== 'done' && !s.planId))
  const done = list.filter((s) => s.status === 'done' && s.planId !== block.id)
  const used = new Set<string>()
  const items: Item[] = plan.map((p) => {
    if (p.status === 'done') return { s: p, done: p, state: 'done' }
    const d = done.find((x) => !used.has(x.id) && x.date === p.date && x.type === p.type) ?? done.find((x) => !used.has(x.id) && x.date === p.date && groupOf(x) === groupOf(p))
    if (d) {
      used.add(d.id)
      return { s: p, done: d, state: 'done' }
    }
    return { s: p, state: p.status === 'skipped' || p.date < t ? 'missed' : 'planned' }
  })
  for (const d of done) if (!used.has(d.id)) items.push({ s: d, done: d, state: 'extra' })
  return items.sort((a, b) => (a.s.date + (a.s.time ?? '')).localeCompare(b.s.date + (b.s.time ?? '')))
}

const plannedMin = (it: Item) => (it.state === 'extra' ? 0 : (it.s.durationMin ?? 0))
const doneMin = (it: Item) => it.done?.durationMin ?? 0

export function PlanView({ edit }: { edit?: string }) {
  const { config, sessions, ensureRange, saveConfig, saveMany } = useStore()
  const blocks = useMemo(() => [...(config.planBlocks ?? [])].sort((a, b) => a.start.localeCompare(b.start)), [config.planBlocks])
  const t = today()
  const defaultIdx = useMemo(() => {
    const i = blocks.findIndex((b) => b.start <= t && t <= blockEnd(b))
    if (i >= 0) return i
    const next = blocks.findIndex((b) => b.start > t)
    return next >= 0 ? next : blocks.length - 1
  }, [blocks, t])
  const [sel, setSel] = useState<number | null>(null)
  const idx = sel ?? defaultIdx
  const block = blocks[idx]
  const [filter, setFilterRaw] = useState<Filter>(() => (localStorage.getItem(FILTER_KEY) as Filter) || 'all')
  const setFilter = (f: Filter) => {
    localStorage.setItem(FILTER_KEY, f)
    setFilterRaw(f)
  }
  const blockEndF = (b: PlanBlock) => (filter === 'health' ? addDays(b.start, HEALTH_WEEKS * 7 - 1) : blockEnd(b))
  const curWeek = block && t >= block.start && t <= blockEndF(block) ? Math.floor((Date.parse(t) - Date.parse(block.start)) / 864e5 / 7) : -1
  const [wSel, setWSel] = useState<number | null>(null)
  const week = wSel ?? Math.max(curWeek, 0)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (block) ensureRange(addDays(block.start, -28), blockEnd(block))
  }, [block, ensureRange])

  if (edit) return <BlockEditor id={edit === 'neu' ? undefined : edit} blocks={blocks} />

  if (!block)
    return (
      <div className="page plan">
        <h2>Planung</h2>
        <GoalsCard filter={filter} />
        <div className="card">
          <b>Trainieren im 4-Wochen-Rhythmus</b>
          <div className="plan-tl" style={{ marginTop: 10 }}>
            {['W1', 'W2', 'W3', 'Deload'].map((w, i) => (
              <div key={w} className={`plan-w ${i === 3 ? 'deload' : ''}`}>{w}</div>
            ))}
          </div>
          <p className="muted small" style={{ marginTop: 10 }}>
            3 Wochen Aufbau mit steigender Last, dann 1 Woche Deload (Umfang −40–50 %, Intensität halten). Noch kein Block angelegt: lege einen leeren Block an und fülle ihn selbst, oder plane ihn mit Claude im Chat, dann wird er direkt hier eingetragen.
          </p>
        </div>
        <button className="btn primary" onClick={() => go('planung/neu')}>
          + Block anlegen
        </button>
      </div>
    )

  const health = filter === 'health'
  const nW = health ? HEALTH_WEEKS : blockWeeks(block)
  const end = addDays(block.start, Math.max(nW, blockWeeks(block)) * 7 - 1)
  const inBlock = sessions.filter((s) => s.date >= block.start && s.date <= end)
  const items = matchItems(block, inBlock)
  const fItems = items.filter((it) => filter === 'all' || it.s.section === filter)
  const weeks = Array.from({ length: nW }, (_, w) => {
    const from = addDays(block.start, w * 7)
    const to = addDays(from, 6)
    const its = fItems.filter((it) => it.s.date >= from && it.s.date <= to)
    return { from, to, its, plan: its.reduce((a, it) => a + plannedMin(it), 0), done: its.reduce((a, it) => a + doneMin(it), 0), kind: health ? ('plain' as const) : weekKind(block, w) }
  })
  const maxMin = Math.max(60, ...weeks.map((w) => Math.max(w.plan, w.done)))
  const cw = weeks[Math.min(week, nW - 1)]
  const load = acwr(sessions, t, (s) => filter === 'all' || s.section === filter)
  const planned = items.filter((it) => it.state !== 'extra')
  const shownDays = Array.from({ length: 7 }, (_, d) => addDays(cw.from, d))

  const updateBlock = async (b: PlanBlock) => {
    setBusy('Speichere …')
    try {
      await saveConfig({ ...config, planBlocks: blocks.map((x) => (x.id === b.id ? b : x)) })
    } finally {
      setBusy(null)
    }
  }

  const pullDeload = () => {
    if (curWeek < 0 || curWeek >= (block.deloadWeek ?? 3)) return
    if (!confirm(`Deload auf diese Woche (W${curWeek + 1}) vorziehen? Der Block endet dann nach dieser Woche. Geplante Einheiten danach bleiben im Kalender.`)) return
    updateBlock({ ...block, deloadWeek: curWeek })
  }

  const nextBlock = async () => {
    const start = addDays(block.start, nW * 7)
    const nb: PlanBlock = { id: newId(), name: `Block ${blocks.length + 1}`, start, goal: block.goal, focus: block.focus }
    const shift = nW * 7
    const copies: Session[] = items
      .filter((it) => it.state !== 'extra')
      .map((it) => {
        const s = it.s
        const w = Math.floor((Date.parse(s.date) - Date.parse(block.start)) / 864e5 / 7)
        const deload = w === (block.deloadWeek ?? 3)
        const c: Session = {
          id: newId() + Math.random().toString(36).slice(2, 5),
          date: addDays(s.date, shift),
          time: s.time,
          section: s.section,
          type: s.type,
          status: 'planned',
          title: s.title,
          durationMin: s.durationMin,
          intensity: s.intensity,
          notes: s.notes,
          planId: nb.id,
          planName: nb.name,
          source: 'app',
          board: s.board,
          exercises: s.exercises?.map((x) => ({ ...x, done: undefined })),
          campus: s.campus?.routine ? { entries: [], routine: s.campus.routine } : undefined,
          finger: s.finger
            ? { blocks: s.finger.blocks.map((b) => (b.mode === 'hang' && !deload && b.addedKg !== undefined ? { ...b, addedKg: b.addedKg + 2.5 } : { ...b })) }
            : undefined,
        }
        return JSON.parse(JSON.stringify(c)) as Session
      })
    if (!confirm(`Neuen Block ab ${shortDate(start)} anlegen und ${copies.length} geplante Einheiten übernehmen? Hangboard-Zusatzgewicht +2.5 kg (ausser Deload).`)) return
    setBusy('Lege Block an …')
    try {
      await saveConfig({ ...config, planBlocks: [...blocks, nb] })
      if (copies.length) await saveMany(copies, `Plan: ${nb.name}`)
      setSel(blocks.length)
      setWSel(0)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="page plan">
      <GoalsCard filter={filter} />
      <div className="card plan-head">
        <div className="plan-title">
          {blocks.length > 1 && (
            <button className="icon" disabled={idx === 0} onClick={() => (setSel(idx - 1), setWSel(0))}>
              ‹
            </button>
          )}
          <div style={{ flex: 1 }}>
            <b>{block.name}</b>
            <span className="muted small">
              {' '}
              {shortDate(block.start)}–{shortDate(end)}
            </span>
            {block.goal && <div className="muted small">{block.goal}</div>}
          </div>
          {blocks.length > 1 && (
            <button className="icon" disabled={idx === blocks.length - 1} onClick={() => (setSel(idx + 1), setWSel(0))}>
              ›
            </button>
          )}
          <button className="icon" onClick={() => go(`planung/${block.id}`)} aria-label="Block bearbeiten">
            ✎
          </button>
        </div>
        <div className="plan-tl" style={{ gridTemplateColumns: `repeat(${nW}, 1fr)` }}>
          {weeks.map((w, i) => {
            const frac = i === curWeek ? Math.min(1, (Date.parse(t) - Date.parse(w.from)) / 864e5 / 7 + 1 / 7) : 0
            return (
              <button
                key={i}
                className={`plan-w ${w.kind} ${i < curWeek || t > end ? 'past' : ''} ${i === curWeek ? 'cur' : ''} ${i === week ? 'sel' : ''}`}
                style={i === curWeek ? { background: `linear-gradient(90deg, var(--plan-done) ${frac * 100}%, var(--plan-todo) ${frac * 100}%)` } : undefined}
                onClick={() => setWSel(i)}
              >
                {i === curWeek && <span className="plan-now">▼ heute</span>}
                {w.kind === 'deload' ? 'Deload' : `W${i + 1}`}
              </button>
            )
          })}
        </div>
        <div className="plan-bars">
          {weeks.map((w, i) => (
            <div key={i} className="plan-bar" onClick={() => setWSel(i)}>
              <i className={`p ${w.kind}`} style={{ height: `${(w.plan / maxMin) * 100}%` }} />
              <i className="d" style={{ height: `${(w.done / maxMin) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="plan-leg">
          <span>
            <i className="p" />
            geplant
          </span>
          <span>
            <i className="d" />
            gemacht
          </span>
          <span>{weeks.map((w) => h(w.plan)).join(' · ')} h</span>
        </div>
        <div className="plan-kpi">
          <span>
            {curWeek >= 0 ? `Woche ${curWeek + 1}` : 'Woche'}: <b>{h(weeks[Math.max(curWeek, 0)].done)} / {h(weeks[Math.max(curWeek, 0)].plan)} h</b>
          </span>
          {load.ratio !== null && (
            <span title="Akut-chronisch-Verhältnis (7 vs. 28 Tage), 0.8–1.3 ideal">
              Belastung <b style={{ color: load.ratio > 1.5 ? '#ef4444' : load.ratio > 1.3 ? '#f59e0b' : '#22c55e' }}>{load.ratio.toFixed(2)}</b>
            </span>
          )}
        </div>
      </div>

      <div className="seg">
        {FILTERS.map((f) => (
          <button key={f.key} className={filter === f.key ? 'on' : ''} onClick={() => setFilter(f.key)}>
            {f.label}
          </button>
        ))}
      </div>

      {filter !== 'all' && (
        <div className="card">
          <span className="label">{FILTERS.find((f) => f.key === filter)!.label} · Stunden pro Woche</span>
          {weeks.map((w, i) => (
            <div key={i} className="plan-row" onClick={() => setWSel(i)}>
              <div className="plan-row-t">
                <span>
                  W{i + 1} {WEEK_LABEL[w.kind]}
                </span>
                <span className="muted">
                  {h(w.done)} / {h(w.plan)} h · {w.its.filter((x) => x.state !== 'extra').length} Einheiten
                </span>
              </div>
              <div className="plan-mini">
                <i style={{ width: `${(w.plan / maxMin) * 100}%`, background: w.kind === 'deload' ? '#3b82f6' : 'var(--plan-todo)' }} />
                <i className="d" style={{ width: `${(w.done / maxMin) * 100}%`, background: filter === 'climbing' ? groupColor('climbing') : filter === 'endurance' ? groupColor('endurance') : groupColor('health') }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {block.focus && block.focus.length > 0 && filter !== 'health' && (
        <div className="card">
          <span className="label">Schwerpunkte im Block</span>
          <ul className="plan-focus">
            {block.focus.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      {cw.kind === 'deload' && (
        <div className="card plan-deload">
          <b>Deload-Woche</b> <span className="pill deload">−40–50 % Umfang</span>
          <p className="small">
            Kurz statt lang. Kein Max-Hangboard, kein Campus, kein Limit-Projektieren: Spass-Bouldern, Technik, lockeres Volumen. Ausdauer nur Z1–2, keine Intervalle. Mehr
            Mobilität und Schlaf, Knie-Reha weiterführen.
          </p>
        </div>
      )}
      {!health && curWeek >= 0 && curWeek < (block.deloadWeek ?? 3) && week === curWeek && (
        <details className="card plan-warn">
          <summary>⚠ Früher entlasten?</summary>
          <p className="small">
            Deload vorziehen, wenn mindestens zwei Warnzeichen über ein paar Tage zusammenkommen: Ruhepuls +5 oder HRV deutlich tiefer · Finger/Ellbogen morgens steif · Leistung
            stagniert, schlechter Schlaf, wenig Motivation · Knie meldet sich mehr.
          </p>
          <button className="btn small" onClick={pullDeload}>
            Deload auf diese Woche vorziehen
          </button>
        </details>
      )}

      <div className="plan-wk">
        <b>
          Woche {week + 1} · {WEEK_LABEL[cw.kind]}
        </b>
        <span className="pill">
          {h(cw.done)} / {h(cw.plan)} h
        </span>
      </div>
      {block.weekNotes?.[week] && <p className="muted small">{block.weekNotes[week]}</p>}
      {shownDays.map((d, di) => {
        const its = cw.its.filter((it) => it.s.date === d)
        return (
          <div key={d} className={`plan-day ${d === t ? 'today' : ''}`}>
            <span className="plan-d">
              {WEEKDAYS[di]}
              <small>{shortDate(d)}</small>
            </span>
            <div className="plan-ses">
              {its.map((it) => {
                const s = it.done && it.state === 'extra' ? it.done : it.s
                const det = sessionDetails(it.state === 'done' && it.done ? { ...it.s, ...pickActual(it.done) } : s)
                return (
                  <button key={s.id} className={`plan-s ${it.state}`} style={{ borderColor: sessionColor(s, filter) }} onClick={() => go(`s/${encodeURIComponent((it.done ?? s).id)}`)}>
                    <span className="plan-s-t">
                      <b>
                        {typeInfo(s.type).icon} {s.title}
                      </b>
                      <span className={`plan-st ${it.state}`}>{{ done: '✓', planned: 'geplant', missed: '✗', extra: 'ungeplant ✓' }[it.state]}</span>
                    </span>
                    {det.map((l, i) => (
                      <span key={i} className="plan-s-d">
                        {l}
                      </span>
                    ))}
                  </button>
                )
              })}
              <button className="plan-add" onClick={() => go(`neu?date=${d}&plan=${block.id}`)} aria-label={`Einheit am ${dayLabel(d)} planen`}>
                +
              </button>
            </div>
          </div>
        )
      })}

      <div className="card">
        <span className="label">Geplant vs. gemacht (Block)</span>
        {GROUPS.map((g) => {
          const its = items.filter((it) => groupOf(it.s) === g.key)
          const p = its.reduce((a, it) => a + plannedMin(it), 0)
          const dn = its.reduce((a, it) => a + doneMin(it), 0)
          if (!p && !dn) return null
          return (
            <div key={g.key} className="plan-row">
              <div className="plan-row-t">
                <span>
                  {g.icon} {g.label}
                </span>
                <span className="muted">
                  {h(dn)} / {h(p)} h
                </span>
              </div>
              <div className="plan-mini">
                <i className="d" style={{ width: `${Math.min(100, p ? (dn / p) * 100 : 100)}%`, background: groupColor(g.key) }} />
              </div>
            </div>
          )
        })}
        <div className="plan-row-t" style={{ marginTop: 8 }}>
          <span>Geplante Einheiten erledigt</span>
          <b>
            {planned.filter((x) => x.state === 'done').length} / {planned.length}
          </b>
        </div>
      </div>

      <div className="row2">
        <button className="btn" onClick={() => go('planung/neu')}>
          + Neuer Block
        </button>
        <button className="btn" disabled={!!busy} onClick={nextBlock}>
          Nächsten Block vorbereiten
        </button>
      </div>
      {busy && <p className="muted small">{busy}</p>}
    </div>
  )
}

/** Gemessene Werte der erledigten Einheit über die geplante legen. */
const pickActual = (d: Session): Partial<Session> => {
  const o: Partial<Session> = {}
  if (d.durationMin) o.durationMin = d.durationMin
  if (d.rpe) o.rpe = d.rpe
  if (d.endurance) o.endurance = d.endurance
  if (d.problems?.length) o.problems = d.problems
  return o
}

function BlockEditor({ id, blocks }: { id?: string; blocks: PlanBlock[] }) {
  const { config, saveConfig } = useStore()
  const existing = blocks.find((b) => b.id === id)
  const [b, setB] = useState<PlanBlock>(
    () =>
      existing ?? {
        id: newId(),
        name: `Block ${blocks.length + 1}`,
        start: (() => {
          const ws = weekStart(today())
          return today() === ws ? ws : addDays(ws, 7)
        })(),
      },
  )
  const [focus, setFocus] = useState((existing?.focus ?? []).join('\n'))
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    try {
      const nb: PlanBlock = { ...b, start: weekStart(b.start), focus: focus.split('\n').map((x) => x.trim()).filter(Boolean) }
      if (!nb.focus?.length) delete nb.focus
      if (!nb.goal) delete nb.goal
      const list = existing ? blocks.map((x) => (x.id === nb.id ? nb : x)) : [...blocks, nb]
      await saveConfig({ ...config, planBlocks: list })
      go('planung')
    } finally {
      setBusy(false)
    }
  }
  const del = async () => {
    if (!existing || !confirm('Block löschen? Die geplanten Einheiten bleiben im Kalender.')) return
    await saveConfig({ ...config, planBlocks: blocks.filter((x) => x.id !== existing.id) })
    go('planung')
  }
  return (
    <div className="page">
      <h2>{existing ? 'Block bearbeiten' : 'Neuer Block'}</h2>
      <label>
        Name
        <input value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} />
      </label>
      <label>
        Start (wird auf Montag gesetzt)
        <input type="date" value={b.start} onChange={(e) => setB({ ...b, start: e.target.value })} />
      </label>
      <label>
        Ziel
        <input value={b.goal ?? ''} placeholder="z.B. Fingerkraft & Board, Langlauf locker" onChange={(e) => setB({ ...b, goal: e.target.value })} />
      </label>
      <label>
        Schwerpunkte (eine Zeile pro Punkt)
        <textarea rows={4} value={focus} placeholder={'Hangboard Max Hangs 2×/Woche, +2.5 kg pro Woche\nBoard 2×/Woche Limit'} onChange={(e) => setFocus(e.target.value)} />
      </label>
      <label>
        Deload in Woche
        <select value={b.deloadWeek ?? 3} onChange={(e) => setB({ ...b, deloadWeek: Number(e.target.value) })}>
          <option value={3}>4 (3:1, Standard)</option>
          <option value={2}>3 (2:1, bei hoher Last)</option>
          <option value={1}>2</option>
        </select>
      </label>
      <p className="muted small">
        Dauer: {blockWeeks(b)} Wochen, {shortDate(weekStart(b.start))}–{shortDate(blockEnd({ ...b, start: weekStart(b.start) }))}
      </p>
      <div className="row2">
        <button className="btn primary" disabled={busy || !b.name} onClick={submit}>
          Speichern
        </button>
        <button className="btn" onClick={() => go('planung')}>
          Abbrechen
        </button>
      </div>
      {existing && (
        <button className="btn danger" style={{ marginTop: 12 }} onClick={del}>
          Block löschen
        </button>
      )}
    </div>
  )
}

const AREA_LABEL = { climbing: '🧗 Klettern', endurance: '🚴 Ausdauer', health: '🧘 Mobilität' } as const
const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return `${Number(d)}.${Number(m)}.${y}`
}

/** Langzeitziele: eintragen, Eintragsdatum sehen, als erreicht markieren. */
function GoalsCard({ filter }: { filter: Filter }) {
  const { config, saveConfig } = useStore()
  const goals = config.goals ?? []
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [area, setArea] = useState<Goal['area'] | ''>(filter === 'all' ? '' : filter)
  const [target, setTarget] = useState('')
  const [busy, setBusy] = useState(false)
  const [showDone, setShowDone] = useState(false)
  // eingeklappt merken (Standard: eingeklappt)
  const [expanded, setExpandedRaw] = useState(() => localStorage.getItem('ta-goals-open') === '1')
  const setExpanded = (v: boolean) => {
    localStorage.setItem('ta-goals-open', v ? '1' : '0')
    setExpandedRaw(v)
  }
  const shown = goals.filter((g) => filter === 'all' || !g.area || g.area === filter)
  const active = shown.filter((g) => !g.achieved)
  const done = shown.filter((g) => g.achieved)

  const persist = async (next: Goal[]) => {
    setBusy(true)
    try {
      await saveConfig({ ...config, goals: next })
    } finally {
      setBusy(false)
    }
  }
  const add = async () => {
    if (!text.trim()) return
    const g: Goal = { id: newId(), text: text.trim(), created: today() }
    if (area) g.area = area
    if (target) g.target = target
    await persist([...goals, g])
    setText('')
    setTarget('')
    setArea(filter === 'all' ? '' : filter)
    setOpen(false)
  }
  const toggle = (g: Goal) => persist(goals.map((x) => (x.id === g.id ? (x.achieved ? { ...x, achieved: undefined } : { ...x, achieved: today() }) : x)))
  const del = (g: Goal) => confirm(`Ziel „${g.text}“ löschen?`) && persist(goals.filter((x) => x.id !== g.id))

  const row = (g: Goal) => (
    <div key={g.id} className={`goal ${g.achieved ? 'achieved' : ''}`}>
      <button className="goal-check" disabled={busy} onClick={() => toggle(g)} aria-label={g.achieved ? 'Wieder offen' : 'Als erreicht markieren'}>
        {g.achieved ? '✓' : ''}
      </button>
      <div className="goal-body">
        <span className="goal-text">{g.text}</span>
        <span className="goal-meta">
          {g.area && `${AREA_LABEL[g.area]} · `}eingetragen {longDate(g.created)}
          {g.target && ` · Ziel bis ${longDate(g.target)}`}
          {g.achieved && ` · erreicht ${longDate(g.achieved)}`}
        </span>
      </div>
      <button className="icon goal-del" disabled={busy} onClick={() => del(g)} aria-label="Ziel löschen">
        ✕
      </button>
    </div>
  )

  return (
    <div className="card goals">
      <div className="goals-head">
        <button className="goals-toggle" onClick={() => (setExpanded(!expanded), expanded && setOpen(false))} aria-expanded={expanded}>
          <span className="goals-caret">{expanded ? '▾' : '▸'}</span>
          <b>🎯 Ziele</b>
          <span className="muted small">
            {active.length} offen{done.length ? ` · ${done.length} erreicht` : ''}
          </span>
        </button>
        <button className="btn small" onClick={() => (open ? setOpen(false) : (setOpen(true), setExpanded(true)))}>
          {open ? 'Abbrechen' : '+ Ziel'}
        </button>
      </div>
      {!expanded && active.length > 0 && (
        <div className="goals-peek" onClick={() => setExpanded(true)}>
          {active.slice(0, 3).map((g) => (
            <span key={g.id}>{g.text}</span>
          ))}
          {active.length > 3 && <span>+{active.length - 3}</span>}
        </div>
      )}
      {expanded && (
        <>
      {open && (
        <div className="goal-form">
          <textarea rows={2} value={text} autoFocus placeholder="z.B. 7b am Tensionboard 40°, Engadiner unter 2:30, schmerzfrei 10 km laufen" onChange={(e) => setText(e.target.value)} />
          <div className="row2 goal-labels">
            <span>Bereich</span>
            <span>Zieldatum (optional)</span>
          </div>
          <div className="row2">
            <select value={area} onChange={(e) => setArea(e.target.value as Goal['area'] | '')}>
              <option value="">Allgemein</option>
              <option value="climbing">Klettern</option>
              <option value="endurance">Ausdauer</option>
              <option value="health">Mobilität & Reha</option>
            </select>
            <input type="date" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Zieldatum (optional)" />
          </div>
          <span className="muted small">Das Eintragsdatum wird automatisch gespeichert.</span>
          <button className="btn primary" disabled={busy || !text.trim()} onClick={add}>
            Ziel speichern
          </button>
        </div>
      )}
      {active.length === 0 && !open && <p className="muted small">Noch keine Langzeitziele. Trag ein, worauf du hintrainierst.</p>}
      {active.map(row)}
      {done.length > 0 && (
        <button className="goal-toggle" onClick={() => setShowDone(!showDone)}>
          {showDone ? '▾' : '▸'} Erreicht ({done.length})
        </button>
      )}
      {showDone && done.map(row)}
        </>
      )}
    </div>
  )
}

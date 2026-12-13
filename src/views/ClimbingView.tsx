import { useEffect, useMemo, useState } from 'react'
import { LineChart, StackedBars } from '../components/Charts'
import { SessionCard } from '../components/SessionCard'
import { CLIMB_TYPES, typeInfo } from '../lib/categories'
import { addDays, fmtDuration, shortDate, today } from '../lib/dates'
import { go } from '../lib/router'
import { acwr, gradeValue, weeklyMinutes } from '../lib/stats'
import { useStore } from '../lib/store'
import type { ClimbType, Session } from '../lib/types'

const TABS: { key: string; label: string; type?: ClimbType }[] = [
  { key: 'uebersicht', label: 'Übersicht' },
  { key: 'finger', label: 'Finger', type: 'finger' },
  { key: 'board', label: 'Board', type: 'board' },
  { key: 'bouldern', label: 'Bouldern', type: 'boulder' },
  { key: 'technik', label: 'Technik', type: 'technique' },
  { key: 'mobilitaet', label: 'Mobilität', type: 'mobility' },
  { key: 'knie', label: 'Knie-Rehab', type: 'rehab' },
]

export function ClimbingView({ tab = 'uebersicht' }: { tab?: string }) {
  const { sessions, ensureRange } = useStore()
  useEffect(() => {
    ensureRange(addDays(today(), -365), addDays(today(), 60))
  }, [ensureRange])
  const climb = useMemo(() => sessions.filter((s) => s.section === 'climbing'), [sessions])
  const cur = TABS.find((t) => t.key === tab) ?? TABS[0]

  return (
    <div className="page">
      <div className="tabs scroll">
        {TABS.map((t) => (
          <button key={t.key} className={t.key === cur.key ? 'on' : ''} onClick={() => go(`klettern/${t.key}`)}>
            {t.label}
          </button>
        ))}
      </div>
      {cur.key === 'uebersicht' && <Overview list={climb} />}
      {cur.type === 'finger' && <FingerTab list={climb.filter((s) => s.type === 'finger' || s.finger)} />}
      {(cur.type === 'board' || cur.type === 'boulder') && <ProblemTab type={cur.type} list={climb.filter((s) => s.type === cur.type)} />}
      {(cur.type === 'technique' || cur.type === 'mobility' || cur.type === 'rehab') && <TypeList type={cur.type} list={climb.filter((s) => s.type === cur.type)} />}
    </div>
  )
}

function Overview({ list }: { list: Session[] }) {
  const rows = weeklyMinutes(list, 12, today(), () => true)
  const load = acwr(list, today(), () => true)
  const fingerLoad = acwr(list, today(), (s) => ['finger', 'board', 'boulder'].includes(s.type))
  const last28 = list.filter((s) => s.status === 'done' && s.date >= addDays(today(), -27) && s.date <= today())
  const upcoming = list.filter((s) => s.status === 'planned' && s.date >= today()).slice(0, 5)
  return (
    <>
      <section>
        <h3>Stunden pro Woche</h3>
        <StackedBars
          rows={rows.map((r) => ({ label: shortDate(r.week), values: r.byType as Record<string, number> }))}
          series={CLIMB_TYPES.map((t) => ({ key: t, label: typeInfo(t).label, color: typeInfo(t).color }))}
        />
      </section>
      <section className="grid2">
        <LoadCard title="Belastung gesamt" v={load} />
        <LoadCard title="Fingerbelastung" v={fingerLoad} hint="Board, Bouldern, Hangboard" />
      </section>
      <p className="hint">
        Last = Minuten × RPE × Dichte. Dichte: Board/Hangboard 100 %, Bouldern/Seil 60 %, Kraft 80 %, Technik 50 %, Mobilität 30 % (weil eine
        Board-Session kaum Pausen hat, eine Spass-Session viele).
      </p>
      <section>
        <h3>Letzte 4 Wochen</h3>
        <div className="counts">
          {CLIMB_TYPES.map((t) => {
            const l = last28.filter((s) => s.type === t)
            if (!l.length) return null
            return (
              <div key={t} className="count" style={{ borderColor: typeInfo(t).color }}>
                <strong>{l.length}×</strong> {typeInfo(t).label}
                <span className="muted">{fmtDuration(l.reduce((a, s) => a + (s.durationMin ?? 0), 0))}</span>
              </div>
            )
          })}
          {!last28.length && <p className="muted">Noch keine Einheiten.</p>}
        </div>
      </section>
      <section>
        <h3>Als nächstes geplant</h3>
        {upcoming.length ? upcoming.map((s) => <SessionCard key={s.id} s={s} showDate />) : <p className="muted">Nichts geplant.</p>}
      </section>
    </>
  )
}

export function LoadCard({ title, v, hint }: { title: string; v: ReturnType<typeof acwr>; hint?: string }) {
  const r = v.ratio
  const state = r === null ? 'none' : r > 1.5 ? 'high' : r > 1.3 ? 'warn' : r < 0.8 ? 'low' : 'ok'
  const text = {
    none: 'Zu wenig Daten (4 Wochen nötig)',
    high: 'Deutlich mehr als gewohnt: Verletzungsrisiko erhöht, Last reduzieren',
    warn: 'Etwas mehr als gewohnt: auf Erholung achten',
    low: 'Weniger als gewohnt (Deload oder Pause)',
    ok: 'Im grünen Bereich',
  }[state]
  return (
    <div className={`card load ${state}`}>
      <span className="label">{title}</span>
      <span className="value">{r === null ? '–' : r.toFixed(2)}</span>
      <span className="sub">{text}</span>
      {hint && <span className="sub muted">{hint}</span>}
    </div>
  )
}

function ListSplit({ list }: { list: Session[] }) {
  const planned = list.filter((s) => s.status === 'planned' && s.date >= today())
  const past = list.filter((s) => !(s.status === 'planned' && s.date >= today())).reverse()
  return (
    <>
      {planned.length > 0 && (
        <section>
          <h3>Geplant</h3>
          {planned.map((s) => (
            <SessionCard key={s.id} s={s} showDate />
          ))}
        </section>
      )}
      <section>
        <h3>Verlauf</h3>
        {past.length ? past.slice(0, 40).map((s) => <SessionCard key={s.id} s={s} showDate />) : <p className="muted">Noch nichts eingetragen.</p>}
      </section>
    </>
  )
}

function FingerTab({ list }: { list: Session[] }) {
  // Maximalkraft-Verlauf pro Griff/Leiste/Hand
  const series = useMemo(() => {
    const m = new Map<string, Map<string, number>>()
    for (const s of list) {
      const f = s.finger
      if (!f?.results) continue
      for (const r of f.results) {
        const b = f.blocks[r.block]
        if (!b) continue
        const key = `${b.grip}${b.edgeMm ? ` ${b.edgeMm} mm` : ''} · ${r.hand === 'left' ? 'links' : r.hand === 'right' ? 'rechts' : 'beide'}`
        const byDate = m.get(key) ?? new Map<string, number>()
        byDate.set(s.date, Math.max(byDate.get(s.date) ?? 0, r.peakKg))
        m.set(key, byDate)
      }
    }
    return m
  }, [list])
  const keys = [...series.keys()].sort()
  const [key, setKey] = useState<string>('')
  const active = key && series.has(key) ? key : keys[0]
  const points = active
    ? [...series.get(active)!.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }))
    : []
  const best = points.length ? Math.max(...points.map((p) => p.value)) : 0

  return (
    <>
      <div className="actions">
        <button className="btn primary" onClick={() => go('neu?type=finger')}>
          + Fingertraining
        </button>
        <button className="btn" onClick={() => go('messen')}>
          Freie Messung
        </button>
      </div>
      <section>
        <h3>Maximalkraft-Verlauf</h3>
        {keys.length > 1 && (
          <select value={active} onChange={(e) => setKey(e.target.value)}>
            {keys.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        )}
        {active && <p className="muted">{active} · Bestwert {best.toFixed(1)} kg</p>}
        <LineChart points={points} color={typeInfo('finger').color} />
      </section>
      <ListSplit list={list} />
    </>
  )
}

function ProblemTab({ type, list }: { type: ClimbType; list: Session[] }) {
  const since = addDays(today(), -90)
  const sends = list.filter((s) => s.date >= since).flatMap((s) => (s.problems ?? []).filter((p) => p.sent))
  const byGrade = new Map<string, number>()
  for (const p of sends) byGrade.set(p.grade, (byGrade.get(p.grade) ?? 0) + 1)
  const grades = [...byGrade.entries()].sort((a, b) => gradeValue(b[0]) - gradeValue(a[0]))
  const max = Math.max(1, ...grades.map((g) => g[1]))
  return (
    <>
      <div className="actions">
        <button className="btn primary" onClick={() => go(`neu?type=${type}`)}>
          + {typeInfo(type).label}
        </button>
      </div>
      <section>
        <h3>Gradpyramide (90 Tage, geschafft)</h3>
        {grades.length ? (
          <div className="pyramid">
            {grades.map(([g, n]) => (
              <div key={g} className="pyr-row">
                <span className="grade">{g}</span>
                <div className="pyr-bar" style={{ width: `${(n / max) * 100}%`, background: typeInfo(type).color }}>
                  {n}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">Noch keine geschafften Probleme eingetragen.</p>
        )}
      </section>
      <ListSplit list={list} />
    </>
  )
}

function TypeList({ type, list }: { type: ClimbType; list: Session[] }) {
  const rows = weeklyMinutes(list, 12, today(), () => true)
  return (
    <>
      <div className="actions">
        <button className="btn primary" onClick={() => go(`neu?type=${type}`)}>
          + {typeInfo(type).label}
        </button>
      </div>
      <section>
        <h3>Minuten pro Woche</h3>
        <StackedBars
          unit="h"
          rows={rows.map((r) => ({ label: shortDate(r.week), values: r.byType as Record<string, number> }))}
          series={[{ key: type, label: typeInfo(type).label, color: typeInfo(type).color }]}
        />
      </section>
      <ListSplit list={list} />
    </>
  )
}

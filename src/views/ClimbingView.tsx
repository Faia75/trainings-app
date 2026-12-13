import { useEffect, useMemo, useState } from 'react'
import { LineChart, StackedBars } from '../components/Charts'
import { SessionCard } from '../components/SessionCard'
import { CLIMB_TYPES, typeInfo } from '../lib/categories'
import { addDays, fmtDuration, today } from '../lib/dates'
import { go } from '../lib/router'
import { acwr, gradeValue } from '../lib/stats'
import { PeriodSwitch, RECENT_DAYS, historyStart, perLabel, periodMinutes, recentLabel, usePeriod, type Period } from '../lib/period'
import { useStore } from '../lib/store'
import { colorRank } from '../lib/climbing'
import { SessionSummary } from './SessionTracker'
import type { ClimbType, Session } from '../lib/types'

const TABS: { key: string; label: string; type?: ClimbType }[] = [
  { key: 'uebersicht', label: 'Übersicht' },
  { key: 'finger', label: 'Finger', type: 'finger' },
  { key: 'board', label: 'Board', type: 'board' },
  { key: 'bouldern', label: 'Bouldern', type: 'boulder' },
  { key: 'seil', label: 'Seil', type: 'rope' },
  { key: 'technik', label: 'Technik', type: 'technique' },
  { key: 'mobilitaet', label: 'Mobilität', type: 'mobility' },
  { key: 'knie', label: 'Knie-Rehab', type: 'rehab' },
]

export function ClimbingView({ tab = 'uebersicht' }: { tab?: string }) {
  const { sessions, ensureRange } = useStore()
  const [period, setPeriod] = usePeriod()
  useEffect(() => {
    const h = historyStart(period)
    ensureRange(h < addDays(today(), -365) ? h : addDays(today(), -365), addDays(today(), 60))
  }, [ensureRange, period])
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
      {cur.key !== 'finger' && <PeriodSwitch value={period} onChange={setPeriod} />}
      {cur.key === 'uebersicht' && <Overview list={climb} period={period} />}
      {cur.type === 'finger' && <FingerTab list={climb.filter((s) => s.type === 'finger' || s.finger)} />}
      {(cur.type === 'board' || cur.type === 'boulder' || cur.type === 'rope') && <ProblemTab period={period} type={cur.type} list={climb.filter((s) => s.type === cur.type)} />}
      {(cur.type === 'technique' || cur.type === 'mobility' || cur.type === 'rehab') && <TypeList period={period} type={cur.type} list={climb.filter((s) => s.type === cur.type)} />}
    </div>
  )
}

function Overview({ list, period }: { list: Session[]; period: Period }) {
  const rows = periodMinutes(list, period)
  const load = acwr(list, today(), () => true)
  const fingerLoad = acwr(list, today(), (s) => ['finger', 'board', 'boulder'].includes(s.type))
  const last28 = list.filter((s) => s.status === 'done' && s.date >= addDays(today(), 1 - RECENT_DAYS[period]) && s.date <= today())
  const upcoming = list.filter((s) => s.status === 'planned' && s.date >= today()).slice(0, 5)
  return (
    <>
      <section>
        <h3>Stunden {perLabel(period)}</h3>
        <StackedBars
          rows={rows.map((r) => ({ label: r.label, values: r.byType as Record<string, number> }))}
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
        <h3>{recentLabel(period)}</h3>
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

function ProblemTab({ type, list, period }: { type: ClimbType; list: Session[]; period: Period }) {
  const since = addDays(today(), 1 - RECENT_DAYS[period])
  const recent = list.filter((s) => s.date >= since && s.status === 'done')
  const problems = recent.flatMap((s) => s.problems ?? [])
  const sent = problems.filter((p) => p.sent)
  const flash = problems.filter((p) => p.result === 'flash' || p.result === 'onsight')
  const byGrade = new Map<string, number>()
  for (const p of sent.filter((p) => !p.color && p.grade)) byGrade.set(p.grade, (byGrade.get(p.grade) ?? 0) + 1)
  const best = [...byGrade.keys()].sort((a, b) => gradeValue(b) - gradeValue(a))[0]
  const bestColor = [...sent].filter((p) => p.color).sort((a, b) => colorRank(b.color) - colorRank(a.color))[0]?.color
  return (
    <>
      <div className="actions">
        <button className="btn primary" onClick={() => go(`tracker?type=${type}`)}>
          ⏺ Session starten
        </button>
        <button className="btn" onClick={() => go(`neu?type=${type}`)}>
          + Nachtragen
        </button>
      </div>
      <section>
        <h3>{recentLabel(period)}</h3>
        {problems.length ? (
          <>
            <div className="trk-kpis">
              <div>
                <b>{sent.length}</b>
                <span>geschafft</span>
              </div>
              <div>
                <b>{problems.length ? Math.round((flash.length / problems.length) * 100) : 0}%</b>
                <span>{type === 'rope' ? 'Onsight/Flash' : 'Flash-Quote'}</span>
              </div>
              <div>
                <b>{bestColor ?? best ?? '–'}</b>
                <span>{bestColor && best ? `bzw. ${best}` : 'höchster'}</span>
              </div>
            </div>
            <SessionSummary problems={problems} />
          </>
        ) : (
          <p className="muted">Noch keine Boulder/Routen erfasst. Starte eine Session mit ⏺.</p>
        )}
      </section>
      <ListSplit list={list} />
    </>
  )
}

function TypeList({ type, list, period }: { type: ClimbType; list: Session[]; period: Period }) {
  const rows = periodMinutes(list, period)
  return (
    <>
      <div className="actions">
        <button className="btn primary" onClick={() => go(`neu?type=${type}`)}>
          + {typeInfo(type).label}
        </button>
      </div>
      <section>
        <h3>Stunden {perLabel(period)}</h3>
        <StackedBars
          unit="h"
          rows={rows.map((r) => ({ label: r.label, values: r.byType as Record<string, number> }))}
          series={[{ key: type, label: typeInfo(type).label, color: typeInfo(type).color }]}
        />
      </section>
      <ListSplit list={list} />
    </>
  )
}

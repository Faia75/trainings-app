import { useEffect, useMemo, useState } from 'react'
import { LineChart, StackedBars } from '../components/Charts'
import { SessionCard } from '../components/SessionCard'
import { CLIMB_TYPES, typeInfo } from '../lib/categories'
import { addDays, fmtDuration, today } from '../lib/dates'
import { go } from '../lib/router'
import { acwr, gradeValue } from '../lib/stats'
import { PeriodSwitch, historyStart, perLabel, periodMinutes, recentLabel, recentRange, usePeriod, type Period } from '../lib/period'
import { useStore } from '../lib/store'
import { colorRank, gymOf } from '../lib/climbing'
import { SessionSummary } from './SessionTracker'
import type { ClimbType, Session, SessionType } from '../lib/types'
import { CLIMB_TABS, SectionNav } from '../components/SectionNav'
import { CategoryToggles, useHidden } from '../lib/hidden'

export function ClimbingView({ tab = 'uebersicht' }: { tab?: string }) {
  const { sessions, ensureRange } = useStore()
  const [period, setPeriod] = usePeriod()
  useEffect(() => {
    const h = historyStart(period)
    ensureRange(h < addDays(today(), -365) ? h : addDays(today(), -365), addDays(today(), 60))
  }, [ensureRange, period])
  const climb = useMemo(() => sessions.filter((s) => s.section === 'climbing'), [sessions])
  const cur = CLIMB_TABS.find((t) => t.key === tab) ?? CLIMB_TABS[0]

  return (
    <div className="page">
      <SectionNav section="climbing" tab={cur.key} />
      {cur.key !== 'finger' && <PeriodSwitch value={period} onChange={setPeriod} />}
      {cur.key === 'uebersicht' && <Overview list={climb} period={period} />}
      {cur.type === 'finger' && <FingerTab list={climb.filter((s) => s.type === 'finger' || s.finger)} />}
      {(cur.type === 'board' || cur.type === 'boulder' || cur.type === 'rope') && <ProblemTab period={period} type={cur.type} list={climb.filter((s) => s.type === cur.type)} />}
      {cur.type === 'technique' && <TypeList period={period} type={cur.type} list={climb.filter((s) => s.type === cur.type)} />}
    </div>
  )
}

function Overview({ list: all, period }: { list: Session[]; period: Period }) {
  const [hidden, toggle] = useHidden('climbing')
  const list = all.filter((s) => !hidden.has(s.type))
  const rows = periodMinutes(list, period)
  // Belastung immer über alles, sonst wäre die Verletzungswarnung je nach Auswahl falsch
  const load = acwr(all, today(), () => true)
  const fingerLoad = acwr(all, today(), (s) => ['finger', 'board', 'boulder'].includes(s.type))
  const rr = recentRange(period)
  const last28 = list.filter((s) => s.status === 'done' && s.date >= rr.from && s.date <= rr.to)
  const upcoming = list.filter((s) => s.status === 'planned' && s.date >= today()).slice(0, 5)
  return (
    <>
      <section>
        <h3>Stunden {perLabel(period)}</h3>
        <StackedBars
          rows={rows.map((r) => ({ label: r.label, values: r.byType as Record<string, number> }))}
          series={CLIMB_TYPES.map((t) => ({ key: t, label: typeInfo(t).label, color: typeInfo(t).color }))}
          legend={false}
        />
        <CategoryToggles hidden={hidden} onToggle={toggle} items={CLIMB_TYPES.map((t) => ({ key: t, label: typeInfo(t).label, color: typeInfo(t).color, has: all.some((s) => s.type === t && s.status === 'done') }))} />
      </section>
      <section className="grid2">
        <LoadCard title="Belastung gesamt" v={load} hint={hidden.size ? 'alle Sportarten' : undefined} />
        <LoadCard title="Fingerbelastung" v={fingerLoad} hint="Board, Bouldern, Hangboard" />
      </section>
      <p className="hint">
        Last = Minuten × RPE × Dichte. Dichte: Board/Hangboard 100 %, Bouldern/Seil 60 %, Kraft 80 %, Technik 50 % (weil eine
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
  const { config } = useStore()
  const rr = recentRange(period)
  const recent = list.filter((s) => s.date >= rr.from && s.date <= rr.to && s.status === 'done')
  const problems = recent.flatMap((s) => s.problems ?? [])
  const sent = problems.filter((p) => p.sent)
  const flash = problems.filter((p) => p.result === 'flash' || p.result === 'onsight')
  const byGrade = new Map<string, number>()
  for (const p of sent.filter((p) => !p.color && p.grade)) byGrade.set(p.grade, (byGrade.get(p.grade) ?? 0) + 1)
  const best = [...byGrade.keys()].sort((a, b) => gradeValue(b) - gradeValue(a))[0]
  const bestP = [...sent].filter((p) => p.color).sort((a, b) => colorRank(b.color, gymOf(config, b.gym)) - colorRank(a.color, gymOf(config, a.gym)))[0]
  const bestColor = bestP ? `${bestP.color}${(config.gyms?.length ?? 0) > 1 ? ` (${gymOf(config, bestP.gym).name})` : ''}` : undefined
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

export function TypeList({ type, list, period }: { type: SessionType; list: Session[]; period: Period }) {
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

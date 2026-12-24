import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { DateLines, StackedBars } from '../components/Charts'
import { SessionCard, SessionList } from '../components/SessionCard'
import { CLIMB_TYPES, typeInfo } from '../lib/categories'
import { LoadCard } from '../components/LoadCard'
import { refName } from '../lib/fingerProfile'
import { projectStates, type ProjectState } from '../lib/goals'
import { addDays, fmtDuration, shortDate, today } from '../lib/dates'
import { go } from '../lib/router'
import { fingerDays } from '../lib/recovery'
import { acwr, gradeValue, tindeqWork } from '../lib/stats'
import { PeriodSwitch, historyStart, perLabel, periodMinutes, recentLabel, recentRange, usePeriod, type Period } from '../lib/period'
import { useStore } from '../lib/store'
import { colorRank, gymOf } from '../lib/climbing'
import { ExerciseProgress } from '../components/ExerciseProgress'
import { ClimbProgress } from '../components/ClimbProgress'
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
      {cur.type === 'strength' && (
        <TypeList period={period} type={cur.type} list={sessions.filter((s) => s.type === 'strength')}>
          <ExerciseProgress sessions={sessions.filter((s) => s.section !== 'health')} title="Kraftübungen" />
        </TypeList>
      )}
      {cur.type === 'technique' && <TypeList period={period} type={cur.type} list={climb.filter((s) => s.type === cur.type)} />}
    </div>
  )
}

function Overview({ list: all, period }: { list: Session[]; period: Period }) {
  const [hidden, toggle] = useHidden('climbing')
  const list = all.filter((s) => !hidden.has(s.type))
  const rows = periodMinutes(list, period)
  // Belastung immer über alles, sonst wäre die Verletzungswarnung je nach Auswahl falsch
  const { config } = useStore()
  const load = acwr(all, today(), () => true, config)
  const fingerLoad = acwr(all, today(), (s) => ['finger', 'campus', 'board', 'boulder', 'rope'].includes(s.type), config)
  const rr = recentRange(period)
  const last28 = list.filter((s) => s.status === 'done' && s.date >= rr.from && s.date <= rr.to)
  const upcoming = list.filter((s) => s.status === 'planned' && s.date >= today()).slice(0, 5)
  const days = fingerDays(all, 12, today())
  return (
    <div className="cols">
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
        <LoadCard title="Belastung Klettern" v={load} hint={hidden.size ? 'inkl. ausgeblendeter Kategorien' : undefined} />
        <LoadCard title="Fingerbelastung" v={fingerLoad} hint="Finger, Campus, Board, Bouldern, Seil" />
      </section>
      <p className="hint">
        Last = Minuten × RPE × Dichte. Fehlt die RPE, schätzt die App sie nach Kategorie. Dichte: Board/Hangboard 100 %, Bouldern/Seil 60 %, Kraft 80 %, Technik 50 % (weil eine
        Board-Session kaum Pausen hat, eine Spass-Session viele).
      </p>
      {days.rows.some((r) => r.hard + r.light > 0) && (
        <section>
          <h3>Klettertage pro Woche</h3>
          <StackedBars
            unit="n"
            yLabel="Tage"
            rows={days.rows.map((r) => ({ label: shortDate(r.week), values: { hard: r.hard, light: r.light } }))}
            series={[
              { key: 'hard', label: 'hart für die Finger', color: '#f97316' },
              { key: 'light', label: 'leichter', color: '#60a5fa' },
            ]}
          />
          <p className="hint">
            Letzte 4 Wochen: {days.recent} harte Fingertage{days.recent > 0 && (days.tight ? `, davon ${days.tight} direkt nach einem harten Tag` : ', immer mit mindestens einem Tag dazwischen')}. Sehnen und Ringbänder brauchen nach einem
            harten Tag rund 48 Stunden. Hart sind Board, Campus, Fingertraining ab 50 % und Bouldern ab RPE 8.
          </p>
        </section>
      )}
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
    </div>
  )
}

export function ListSplit({ list }: { list: Session[] }) {
  const planned = list.filter((s) => s.status === 'planned' && s.date >= today())
  const past = list.filter((s) => !(s.status === 'planned' && s.date >= today())).reverse()
  return (
    <>
      {planned.length > 0 && (
        <section>
          <h3>Geplant</h3>
          <SessionList list={planned} />
        </section>
      )}
      <section>
        <h3>Verlauf</h3>
        {past.length ? <SessionList list={past} /> : <p className="muted">Noch nichts eingetragen.</p>}
      </section>
    </>
  )
}

const HANDS = [
  { key: 'left', label: 'links', color: '#60a5fa' },
  { key: 'right', label: 'rechts', color: '#f472b6' },
] as const

function FingerTab({ list }: { list: Session[] }) {
  const { config } = useStore()
  // Nur echte Tests: der Peak einer normalen Einheit sagt nichts über die Maximalkraft
  const hist = config.finger?.history ?? []
  const refs = [...new Set(hist.map((h) => h.ref ?? 'default'))].sort((a, b) => (a === 'default' ? -1 : b === 'default' ? 1 : a.localeCompare(b)))
  const [sel, setSel] = useState('')
  const ref = refs.includes(sel) ? sel : refs[0]
  const [pct, setPct] = useState(false)
  const kg = config.bodyKg
  const lines = (kind: 'mvc' | 'cf') =>
    HANDS.map((h) => ({
      ...h,
      points: hist
        .filter((t) => t.kind === kind && t.hand === h.key && (t.ref ?? 'default') === ref)
        .map((t) => ({ date: t.date, value: pct && kg ? (t.kg / kg) * 100 : t.kg }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    }))
  const unit = pct && kg ? '% Körpergewicht' : 'kg'
  const cf = lines('cf')
  const work = tindeqWork(list, 12, today(), config)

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
      <div className="cols">
        <section>
          <h3>Maximalkraft in Tests{pct && kg ? ' (% Körpergewicht)' : ' (kg)'}</h3>
          {refs.length > 1 && (
            <select value={ref} onChange={(e) => setSel(e.target.value)} aria-label="Griff">
              {refs.map((k) => (
                <option key={k} value={k}>
                  {refName(k)}
                </option>
              ))}
            </select>
          )}
          <DateLines series={lines('mvc')} unit={unit} />
          {kg ? (
            <button className="btn small" aria-pressed={pct} onClick={() => setPct(!pct)}>
              {pct ? 'In kg zeigen' : 'In % vom Körpergewicht'}
            </button>
          ) : (
            <button className="btn small" onClick={() => go('einstellungen/fingerkraft')}>
              Körpergewicht eintragen ›
            </button>
          )}
        </section>
        {cf.some((s) => s.points.length) && (
          <section>
            <h3>Kritische Kraft (CF) in Tests</h3>
            <DateLines series={cf} unit={unit} />
          </section>
        )}
        {work.some((w) => w.left + w.right > 0) && (
          <section>
            <h3>Arbeit am Tindeq pro Woche</h3>
            <StackedBars
              unit="n"
              yLabel="s bei Maximalkraft"
              rows={work.map((w) => ({ label: shortDate(w.week), values: { left: w.left, right: w.right } }))}
              series={HANDS.map((h) => ({ ...h }))}
            />
            <p className="hint">Haltezeit × Kraft im Verhältnis zur Maximalkraft der Hand. 10 s bei 80 % zählen als 8 s.</p>
          </section>
        )}
        <ListSplit list={list} />
      </div>
    </>
  )
}

/** Boulder-Projekte: Versuche und Highpoint aus den Sessions. */
function Projects({ type }: { type: ClimbType }) {
  const { config, saveConfig, sessions } = useStore()
  const [showSent, setShowSent] = useState(false)
  const list = projectStates(config, sessions).filter((p) => (type === 'board' ? !!p.project.board : !p.project.board))
  if (!list.length)
    return (
      <section>
        <h3>Projekte</h3>
        <p className="muted">Markiere beim Aufzeichnen einen Boulder als Projekt, dann zählt die App Versuche und Highpoint über alle Sessions.</p>
      </section>
    )
  const open = list.filter((p) => !p.project.sent)
  const sent = list.filter((p) => p.project.sent)
  const row = (p: ProjectState) => (
    <div key={p.project.id} className="card project">
      <div>
        <b>
          {p.project.name} {p.project.grade || p.project.color}
        </b>
        <span className="sub">
          {[p.project.board, `${p.attempts} Versuch${p.attempts === 1 ? '' : 'e'} an ${p.days} Tag${p.days === 1 ? '' : 'en'}`, p.last && `zuletzt ${shortDate(p.last)}`].filter(Boolean).join(' · ')}
        </span>
        {p.project.sent ? <span className="sub ok">Geschafft am {shortDate(p.project.sent)}</span> : p.highpoint && <span className="sub">Highpoint: {p.highpoint}</span>}
      </div>
      <button
        className="icon"
        aria-label="Projekt entfernen"
        onClick={() => confirm(`Projekt „${p.project.name}“ aus der Liste entfernen? Die Versuche bleiben in den Sessions.`) && saveConfig({ ...config, projects: (config.projects ?? []).filter((x) => x.id !== p.project.id) })}
      >
        ✕
      </button>
    </div>
  )
  return (
    <section>
      <h3>Projekte</h3>
      {open.map(row)}
      {sent.length > 0 && (
        <button className="goal-toggle" onClick={() => setShowSent(!showSent)}>
          {showSent ? '▾' : '▸'} Geschafft ({sent.length})
        </button>
      )}
      {showSent && sent.map(row)}
    </section>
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
      <div className="cols">
      {type !== 'rope' && <Projects type={type} />}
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
      <ClimbProgress list={list} period={period} type={type} />
      <ListSplit list={list} />
      </div>
    </>
  )
}

export function TypeList({ type, list, period, children }: { type: SessionType; list: Session[]; period: Period; children?: ReactNode }) {
  const rows = periodMinutes(list, period)
  return (
    <>
      <div className="actions">
        <button className="btn primary" onClick={() => go(`neu?type=${type}`)}>
          + {typeInfo(type).label}
        </button>
      </div>
      <div className="cols">
      <section>
        <h3>Stunden {perLabel(period)}</h3>
        <StackedBars
          unit="h"
          rows={rows.map((r) => ({ label: r.label, values: r.byType as Record<string, number> }))}
          series={[{ key: type, label: typeInfo(type).label, color: typeInfo(type).color }]}
        />
      </section>
      {children}
      <ListSplit list={list} />
      </div>
    </>
  )
}

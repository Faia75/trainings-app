import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { BodyMap, REGION_LABEL, type Region } from '../components/BodyMap'
import { Lines, Spark, Stacks, type Part } from '../components/OverviewCharts'
import { VerdictCard } from '../components/Verdict'
import { ZoneRows } from '../components/Zones'
import {
  FINGER_ZONES, FIXED_DAYS, FRESH, MUSCLES, SYSTEMS, cardioAt, fatigueAt, fingerZoneSec, hoursToFresh, impulses, learnFeel, periodLoad, personalLimits, setsByRegion, systemValue, tiredState, withFeel,
  type Feel, type Limits, type RegionValues, type Tired,
} from '../lib/bodyLoad'
import { CLIMB_TYPES, ENDURANCE_TYPES, GROUPS, groupColor, groupOf, sessionIcon, typeInfo } from '../lib/categories'
import { entriesOf, levelRows } from '../lib/climbStats'
import { colorInfo, gymOf, gymsOf } from '../lib/climbing'
import { MONTHS_SHORT, addDays, addMonths, clockOf, dayLabel, fmtDuration, fromISO, monthKey, monthLabel, shortDate, toISO, weekStart } from '../lib/dates'
import { refKey, refVals, refValue } from '../lib/fingerProfile'
import { forecastDays, formCurve, formLabel, openPlanned, type FormLabel } from '../lib/form'
import { goalState } from '../lib/goals'
import { isHabit } from '../lib/habits'
import { HEALTH_LOAD, SLEEP_GRADES, mean, mergeHealth, sleepGrade, type HealthDay } from '../lib/health'
import { activeInjuries, belongsTo, painLabel, partLabel, reactionOf } from '../lib/injuries'
import { efficiency } from '../lib/perf'
import { useOverview } from '../lib/landscape'
import { hardFinger, isLegStrength, planWarnings } from '../lib/recovery'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import type { AppConfig, Session } from '../lib/types'
import { ZONES, sumZones } from '../lib/zones'

const HOUR = 3_600_000
const STATE: Record<Tired, { label: string; color: string }> = {
  fresh: { label: 'frisch', color: '#22c55e' },
  some: { label: 'leicht müde', color: '#f59e0b' },
  tired: { label: 'müde', color: '#ef4444' },
}
const FORM: Record<FormLabel, string> = { fresh: 'frisch', even: 'ausgeglichen', load: 'im Aufbau', back: 'wieder mehr', low: 'tiefes Niveau', restart: 'Wiedereinstieg', deep: 'stark ermüdet' }
const pct = (v: number) => `${Math.round(v * 100)} %`
/** Breite für CSS, höchstens volle Länge. */
const wide = (v: number) => `${Math.min(100, v * 100).toFixed(1)}%`
const dec = (v: number, n = 1) => v.toFixed(n).replace('.', ',')
const pace = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`

/** "heute Abend", "morgen früh", "Fr Mittag": genauer ist das Modell nicht. */
function when(at: number, now: number) {
  const d = new Date(at)
  const part = d.getHours() < 11 ? 'früh' : d.getHours() < 14 ? 'Mittag' : d.getHours() < 18 ? 'Nachmittag' : 'Abend'
  const days = Math.round((fromISO(toISO(d)).getTime() - fromISO(toISO(new Date(now))).getTime()) / 24 / HOUR)
  return `${days === 0 ? 'heute' : days === 1 ? 'morgen' : dayLabel(toISO(d)).slice(0, 2)} ${part}`
}

/** Farbe auf einer Skala mit einem Farbton, dunkel = wenig, hell = viel. */
const heat = (v: number, hue: 'load' | 'tired') => {
  const x = Math.max(0, Math.min(1, v))
  return `color-mix(in oklab, ${hue === 'load' ? '#38bdf8' : '#fb923c'} ${Math.round(18 + x * 82)}%, var(--heat0))`
}

type Span = '4w' | '12w' | '12m'
const SPANS: { key: Span; label: string }[] = [
  { key: '4w', label: '4 Wochen' },
  { key: '12w', label: '12 Wochen' },
  { key: '12m', label: '12 Monate' },
]
interface Bucket {
  key: string
  label: string
  title: string
  from: string
  to: string
}
function buckets(span: Span, t: string): Bucket[] {
  if (span === '12m')
    return Array.from({ length: 12 }, (_, i) => {
      const m = addMonths(monthKey(t), i - 11)
      return { key: m, label: MONTHS_SHORT[Number(m.slice(5)) - 1], title: monthLabel(m), from: `${m}-01`, to: addDays(`${addMonths(m, 1)}-01`, -1) }
    })
  const n = span === '4w' ? 4 : 12
  return Array.from({ length: n }, (_, i) => {
    const w = addDays(weekStart(t), 7 * (i - n + 1))
    return { key: w, label: shortDate(w), title: `Woche ab ${shortDate(w)}`, from: w, to: addDays(w, 6) }
  })
}
const inside = (list: Session[], b: { from: string; to: string }) => list.filter((s) => s.date >= b.from && s.date <= b.to)
const hours = (list: Session[]) => list.reduce((a, s) => a + (s.durationMin ?? 0), 0) / 60

function Card({ title, sub, span, full, to, children, right }: { title: string; sub?: ReactNode; span: number; full?: boolean; to?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className={full ? 'ov-card full' : 'ov-card'} style={{ '--span': span } as React.CSSProperties}>
      <header>
        <h4>{title}</h4>
        {right}
        {to && (
          <button className="ov-more" onClick={() => go(to)} aria-label={`${title}: Details`}>
            Details ›
          </button>
        )}
      </header>
      {sub && <p className="ov-sub">{sub}</p>}
      {children}
    </section>
  )
}
function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg ov-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.key} className={o.key === value ? 'on' : ''} aria-pressed={o.key === value} onClick={() => onChange(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Startseite am Laptop: Zustand heute, danach je Beanspruchung die wichtigsten Verläufe. */
export function OverviewView() {
  const { sessions, config, ensureRange, loadedAt, checks } = useStore()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10 * 60_000)
    return () => clearInterval(id)
  }, [])
  const t = toISO(new Date(now))
  useEffect(() => {
    ensureRange(addDays(t, -450), addDays(t, 28))
  }, [t, ensureRange])
  const [span, setSpan] = useState<Span>('12w')
  const { start } = useOverview()
  const done = useMemo(() => sessions.filter((s) => s.status === 'done' && s.date <= t), [sessions, t])
  const b = useMemo(() => buckets(span, t), [span, t])
  const trained = useMemo(() => personalLimits(sessions, config, t), [sessions, config, t])
  const feel = useMemo(() => learnFeel(sessions, config, checks, trained, now), [sessions, config, checks, trained, now])
  const limits = useMemo(() => withFeel(trained, feel), [trained, feel])
  const recent = useMemo(() => impulses(sessions, config, now, [], limits), [sessions, config, now, limits])
  const plan = useMemo(() => openPlanned(sessions, t).filter((s) => s.date <= addDays(t, 14)), [sessions, t])
  const withPlan = useMemo(() => impulses(sessions, config, now, plan, limits), [sessions, config, now, plan, limits])
  const tired = useMemo(() => fatigueAt(recent, now), [recent, now])

  if (!loadedAt && !sessions.length) return <p className="muted">Trainingsdaten werden geladen …</p>
  const p = { sessions, done, config, now, t }
  return (
    <div className={start ? 'ov' : 'ov two'}>
      <div className="ov-head">
        <div>
          <h2>{dayLabel(t)}</h2>
          <p>{headline(tired, cardioAt(recent, now), plan, withPlan, now)}</p>
        </div>
      </div>
      <VerdictCard />
      <Weeks {...p} />
      <div className="ov-grid12">
        <TiredCard {...p} tired={tired} cardio={cardioAt(recent, now)} limits={limits} feel={feel} />
        <MuscleCard {...p} tired={tired} />
        <NextDays {...p} plan={plan} withPlan={withPlan} />
      </div>
      <div className="ov-bar">
        <h3>Verlauf</h3>
        <Seg label="Zeitraum der Verläufe" value={span} options={SPANS} onChange={setSpan} />
      </div>
      <h3 className="ov-title" style={{ '--c': '#60a5fa' } as React.CSSProperties}>
        Schlaf & Erholung
      </h3>
      <RecoveryCards t={t} days={span === '4w' ? 28 : span === '12w' ? 84 : HEALTH_LOAD} />
      <h3 className="ov-title" style={{ '--c': groupColor('climbing') } as React.CSSProperties}>
        Klettern & Finger
      </h3>
      <div className="ov-grid12">
        <FingerCurve {...p} withPlan={withPlan} />
        <FingerZones {...p} />
        <FingerMax config={config} />
        <ClimbHours {...p} b={b} />
        <Tops {...p} b={b} />
      </div>
      <h3 className="ov-title" style={{ '--c': groupColor('endurance') } as React.CSSProperties}>
        Ausdauer
      </h3>
      <div className="ov-grid12">
        <ZoneWeeks {...p} b={b} />
        <ZoneShare {...p} b={b} label={SPANS.find((s) => s.key === span)!.label} />
        <SportHours {...p} b={b} />
        <FormCard {...p} days={span === '4w' ? 42 : span === '12w' ? 84 : 365} />
        <BaseCard {...p} />
        <Climbed {...p} />
      </div>
      <h3 className="ov-title" style={{ '--c': groupColor('strength') } as React.CSSProperties}>
        Kraft, Reha & Ziele
      </h3>
      <div className="ov-grid12">
        <SetsCard {...p} />
        <RehabCard {...p} />
        <GoalsCard {...p} />
      </div>
      <p className="hint">
        Ermüdung und Belastung pro Muskel sind ein Rechenmodell aus Dauer, Anstrengung und Sportart, keine Messung. Ohne neues Training bleibt nach 48 Stunden rund ein Viertel übrig. Wie viel du verträgst, passt sich deinem Training an: bei Muskeln und Kreislauf über Wochen, bei den Fingern wegen Sehnen und Ringbändern über Monate und nur in engen Grenzen. Deine Müdigkeit aus dem Tages-Check stellt die Schätzung nach und nach milder oder strenger, ausser bei den Fingern. Schmerz, Schlaf und Gefühl gehen immer vor.
      </p>
    </div>
  )
}
interface P {
  sessions: Session[]
  done: Session[]
  config: AppConfig
  now: number
  t: string
}

/** Ein bis zwei Sätze: was ist müde, und passt die nächste harte Einheit. */
function headline(v: RegionValues, cardio: number, plan: Session[], withPlan: ReturnType<typeof impulses>, now: number) {
  const rows = [...SYSTEMS.map((s) => ({ label: s.short, v: systemValue(v, s.key) })), { label: 'Kreislauf', v: cardio }]
  const by = (k: Tired) => rows.filter((r) => tiredState(r.v) === k).map((r) => r.label)
  const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}` : l[0])
  const all = (['tired', 'some', 'fresh'] as Tired[]).filter((k) => by(k).length).map((k) => `${list(by(k))} ${STATE[k].label}`)
  const parts = [`${all.join('; ')}.`]
  const next = plan.find((s) => hardFinger(s))
  if (next) {
    const at = withPlan.find((i) => i.s.id === next.id)!.at
    const rest = systemValue(fatigueAt(withPlan.filter((i) => i.at < at), at), 'finger')
    const day = when(at, now).split(' ')[0]
    parts.push(`Nächste harte Fingereinheit ${day === 'heute' || day === 'morgen' ? day : `am ${day}`} (${next.title}): Finger dann voraussichtlich ${STATE[tiredState(rest)].label}.`)
  }
  return parts.join(' ')
}

/** Kennzahlen der Woche gegen den Schnitt der vier Wochen davor. */
function Weeks({ done, t }: P) {
  const w = buckets('12w', t)
  const tiles = [{ key: 'all', label: 'Training gesamt', color: '#cbd5e1', f: () => true }, ...GROUPS.map((g) => ({ key: g.key, label: g.key === 'health' ? 'Mobilität & Reha' : g.label, color: groupColor(g.key), f: (s: Session) => groupOf(s) === g.key }))]
  return (
    <div className="ov-tiles">
      {tiles.map((x) => {
        const v = w.map((b) => hours(inside(done, b).filter(x.f)))
        const avg = v.slice(-5, -1).reduce((a, h) => a + h, 0) / 4
        return (
          <div key={x.key} className="ov-tile">
            <span>
              <small>{x.label}</small>
              <b>
                {dec(v[11])} h <small>diese Woche</small>
              </b>
              <small>Ø 4 Wochen: {dec(avg)} h</small>
            </span>
            <Spark values={v} color={x.color} />
          </div>
        )
      })}
    </div>
  )
}

/** Abweichung von 1 in Prozent mit Vorzeichen. */
const signed = (x: number) => {
  const d = Math.round((x - 1) * 100)
  return `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)} %`
}

/** Wie weit die persönliche Grenze vom Richtwert abweicht, und welche Gruppen noch den Richtwert nutzen. */
function LimitLine({ limits, feel, t }: { limits: Limits; feel: Feel; t: string }) {
  const rows = [...SYSTEMS.map((s) => ({ label: s.short, l: limits[s.key] })), { label: 'Kreislauf', l: limits.cardio }]
  const own = rows.filter((r) => r.l.own > 0).map((r) => {
    return `${r.label} ${signed(r.l.rel)}`
  })
  const fixed = rows.filter((r) => !r.l.own)
  const until = fixed.map((r) => r.l.since && addDays(r.l.since, FIXED_DAYS)).find((d) => d && d > t)
  return (
    <p className="ov-note">
      {own.length > 0 && <>Was du verträgst, nach deinem Training der letzten Wochen: {own.join(', ')} gegenüber dem Richtwert. </>}
      {fixed.length > 0 && <>{fixed.map((r) => r.label).join(', ')}: fester Richtwert{until ? ` bis ${shortDate(until)}, dafür braucht es 12 Wochen Daten` : ', bis 12 Wochen Daten da sind'}. </>}
      {feel.checks > 0 ? `Nach deinem Gefühl (${feel.checks} Tages-Check${feel.checks > 1 ? 's' : ''}): ${signed(feel.factor)}, ohne Finger.` : 'Mit dem Tages-Check lernt die Schätzung dein Gefühl kennen.'}
    </p>
  )
}

function TiredCard({ sessions, config, t, now, tired, cardio, limits, feel }: P & { tired: RegionValues; cardio: number; limits: Limits; feel: Feel }) {
  const rows = [...SYSTEMS.map((s) => ({ key: s.key as string, label: s.label, v: systemValue(tired, s.key) })), { key: 'cardio', label: 'Herz-Kreislauf', v: cardio }]
  return (
    <Card title="Wie müde bin ich?" sub="Geschätzte Restermüdung und ab wann du wieder frisch bist" span={4}>
      <div className="ov-meters">
        {rows.map((r) => {
          const s = STATE[tiredState(r.v)]
          const h = hoursToFresh(r.v)
          return (
            <div key={r.key}>
              <span className="n">{r.label}</span>
              <span className="s">
                <i className="ov-dot" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="track" role="img" aria-label={`${r.label}: ${pct(Math.min(1, r.v))} ermüdet`}>
                <i style={{ width: wide(r.v), background: s.color }} />
                <u style={{ left: wide(FRESH) }} />
              </span>
              <span className="w">
                {pct(Math.min(1, r.v))}
                {h > 0 && `, frisch ab ${when(now + h * HOUR, now)}`}
              </span>
            </div>
          )
        })}
      </div>
      <LimitLine limits={limits} feel={feel} t={t} />
      <NightLine t={t} />
      <VitalsLine sessions={sessions} config={config} t={t} />
    </Card>
  )
}

/** Tages-Check: Schmerz und Gefühl stehen über dem Modell. */
function VitalsLine({ config, t }: Pick<P, 'sessions' | 'config' | 't'>) {
  const { checks } = useStore()
  const c = checks[t]
  if (!c || (c.sleep === undefined && c.finger === undefined && c.knee === undefined && c.tired === undefined))
    return (
      <button className="ov-note link" onClick={() => go('heute')}>
        Tages-Check noch offen: Schlaf, Müdigkeit und Schmerz eintragen ›
      </button>
    )
  const lim = { finger: config.readiness?.fingerEasy ?? 2, knee: config.readiness?.kneeNoRun ?? 3 }
  const items = [
    c.sleep && `Schlaf ${['', 'gut', 'mittel', 'schlecht'][c.sleep]}`,
    c.tired && ['', 'Gefühl frisch', 'Gefühl etwas müde', 'Gefühl sehr müde'][c.tired],
    c.finger !== undefined && `Finger ${c.finger}/10${c.finger >= lim.finger ? ' ⚠' : ''}`,
    c.knee !== undefined && `Knie ${c.knee}/10${c.knee >= lim.knee ? ' ⚠' : ''}`,
  ].filter(Boolean)
  return <p className="ov-note">Heute angegeben: {items.join(' · ')}</p>
}

/** Werte der letzten Nacht, von der Uhr oder von Hand. */
function NightLine({ t }: { t: string }) {
  const { health, checks } = useStore()
  const d = mergeHealth(health, checks)[t]
  const items = [d?.sleepMin && `${fmtDuration(d.sleepMin)} Schlaf`, d?.restHr && `Ruhepuls ${d.restHr}`, d?.hrv && `HRV ${d.hrv} ms`].filter(Boolean)
  return items.length ? <p className="ov-note">Letzte Nacht: {items.join(' · ')}</p> : null
}

/** Schlaf, Ruhepuls und HRV pro Tag. Weiter als HEALTH_LOAD zurück lädt die App keine Werte. */
function RecoveryCards({ t, days: n }: { t: string; days: number }) {
  const { health, checks } = useStore()
  const all = mergeHealth(health, checks)
  const days = Array.from({ length: n }, (_, i) => addDays(t, i - n + 1))
  const vals = (k: keyof HealthDay) => days.map((d) => all[d]?.[k] ?? null)
  const avg = (v: (number | null)[]) => mean(v.flatMap((value) => (value === null ? [] : [{ value }])))
  const labels = [0, Math.floor((n - 1) / 2), n - 1].map((i) => ({ i, text: shortDate(days[i]) }))
  const none = <p className="muted">Noch keine Werte in diesem Zeitraum.</p>
  const sleep = avg(vals('sleepMin'))
  const line = (k: 'restHr' | 'hrv', title: string, unit: string, color: string) => {
    const v = vals(k)
    const a = avg(v)
    const known = v.filter((x) => x !== null)
    const lo = Math.max(1, Math.min(...known) - 3)
    return (
      <Card title={title} sub={a ? `Letzte ${n} Tage, Schnitt ${Math.round(a)} ${unit}` : `Letzte ${n} Tage`} span={4} to="gesundheit/schlaf">
        {a ? <Lines name={`${title} der letzten ${n} Tage`} lines={[{ key: k, label: title, color, values: v, dots: 'line' }]} labels={labels} title={(i) => dayLabel(days[i])} fmt={(x) => `${Math.round(x)} ${unit}`} unit={unit} min={lo} max={lo + Math.ceil((Math.max(...known) + 3 - lo) / 3) * 3} /> : none}
      </Card>
    )
  }
  return (
    <div className="ov-grid12">
      <Card title="Schlaf" sub={sleep ? `Letzte ${n} Tage, Schnitt ${fmtDuration(Math.round(sleep))}` : `Letzte ${n} Tage`} span={4} full to="gesundheit/schlaf">
        {sleep ? (
          <Stacks
            name="Schlaf pro Nacht"
            unit="h"
            fmt={(h) => fmtDuration(Math.round(h * 60))}
            parts={SLEEP_GRADES}
            rows={days.map((d) => ({ key: d, label: shortDate(d), title: dayLabel(d), values: SLEEP_GRADES.map((_, i) => (all[d]?.sleepMin && sleepGrade(all[d].sleepMin!) === i + 1 ? all[d].sleepMin! / 60 : 0)) }))}
          />
        ) : (
          none
        )}
      </Card>
      {line('restHr', 'Ruhepuls', 'bpm', '#f472b6')}
      {line('hrv', 'HRV', 'ms', '#60a5fa')}
    </div>
  )
}

type MapMode = 'all' | 'gym' | 'tired'
const MODES: { key: MapMode; label: string }[] = [
  { key: 'all', label: 'Belastung' },
  { key: 'gym', label: 'Nur Kraft' },
  { key: 'tired', label: 'Ermüdung' },
]
const MAP_DAYS: { key: '7' | '28'; label: string }[] = [
  { key: '7', label: '7 Tage' },
  { key: '28', label: '28 Tage' },
]
function MuscleCard({ done, config, now, t, tired }: P & { tired: RegionValues }) {
  const [mode, setMode] = useState<MapMode>('all')
  const [days, setDays] = useState<'7' | '28'>('7')
  const [sel, setSel] = useState<Region | null>(null)
  const { load, unknown } = useMemo(
    () => (mode === 'tired' ? { load: tired, unknown: 0 } : periodLoad(done, config, addDays(t, 1 - Number(days)), t, mode === 'gym')),
    [mode, days, tired, done, config, t],
  )
  const max = mode === 'tired' ? 1 : Math.max(0.001, ...MUSCLES.map((r) => load[r] ?? 0))
  const v = (r: Region) => (load[r] ?? 0) / max
  const rows = MUSCLES.map((r) => ({ r, v: v(r) })).sort((a, b) => b.v - a.v)
  const hue = mode === 'tired' ? 'tired' : 'load'
  const text = (r: Region) => (mode === 'tired' ? pct(Math.min(1, v(r))) : mode === 'gym' ? `${dec(load[r] ?? 0, (load[r] ?? 0) % 1 ? 1 : 0)} Sätze` : pct(v(r)))
  const top = rows.filter((x) => x.v > 0).slice(0, 7)
  // Finger trainiert man nicht in Kraftsätzen, dort fehlt also nichts
  const least = rows.filter((x) => (mode === 'gym' ? !x.v && x.r !== 'fingers' && x.r !== 'forearm-flex' : x.v < 0.15)).map((x) => REGION_LABEL[x.r])
  const empty = !rows[0].v
  const pick = sel && MUSCLES.includes(sel) ? sel : null
  const sub = {
    all: `Alle Sportarten, letzte ${days} Tage. 100 % = am stärksten belasteter Muskel`,
    gym: `Sätze aus Kraft- und Reha-Übungen, letzte ${days} Tage`,
    tired: `Geschätzter Stand jetzt, ${clockOf(now)} Uhr. Alle Sportarten zählen, nach 2 Tagen noch rund zu einem Viertel, nach 5 Tagen fast nicht mehr`,
  }[mode]
  return (
    <Card title="Muskelkarte" sub={sub} span={5} right={<Seg label="Muskelkarte zeigt" value={mode} options={MODES} onChange={setMode} />}>
      {mode !== 'tired' && <Seg label="Zeitraum der Muskelkarte" value={days} options={MAP_DAYS} onChange={setDays} />}
      <div className="ov-muscle">
        <div className="map" onPointerLeave={(e) => e.pointerType === 'mouse' && setSel(null)}>
          <BodyMap fill={(r) => (MUSCLES.includes(r) && v(r) >= 0.04 ? heat(v(r), hue) : undefined)} sel={pick ?? undefined} onPick={(r) => setSel(r)} />
          <div className="ov-scale">
            wenig <i style={{ background: `linear-gradient(90deg, ${heat(0.05, hue)}, ${heat(0.5, hue)}, ${heat(1, hue)})` }} /> viel
          </div>
        </div>
        <div className="list">
          {empty ? (
            <p className="muted">In diesem Zeitraum sind keine Übungen mit Muskelzuordnung erfasst.</p>
          ) : (
            top.map((x) => (
              <button key={x.r} className={pick === x.r ? 'on' : ''} onPointerEnter={() => setSel(x.r)} onPointerLeave={(e) => e.pointerType === 'mouse' && setSel(null)} onFocus={() => setSel(x.r)}>
                <span>{REGION_LABEL[x.r]}</span>
                <b>{text(x.r)}</b>
                <i style={{ width: wide(x.v), background: heat(x.v, hue) }} />
              </button>
            ))
          )}
          {pick && !top.some((x) => x.r === pick) ? (
            <p className="ov-note">
              <b>{REGION_LABEL[pick]}:</b> {text(pick)}
            </p>
          ) : (
            !empty && mode !== 'tired' && least.length > 0 && <p className="ov-note">{mode === 'gym' ? 'Ohne Sätze' : 'Kaum belastet'}: {least.slice(0, 5).join(', ')}{least.length > 5 ? ' und weitere' : ''}</p>
          )}
          {unknown > 0 && (
            <p className="ov-note">
              {unknown} Krafteinheit{unknown > 1 ? 'en' : ''} ohne einzelne Übungen {unknown > 1 ? 'fehlen' : 'fehlt'} hier.
            </p>
          )}
        </div>
      </div>
    </Card>
  )
}

function NextDays({ sessions, config, t, plan, withPlan }: P & { plan: Session[]; withPlan: ReturnType<typeof impulses> }) {
  const warn = useMemo(() => planWarnings(sessions.filter((s) => s.date >= addDays(t, -3) && s.date <= addDays(t, 5)), config), [sessions, config, t])
  const days = Array.from({ length: 5 }, (_, i) => addDays(t, i))
  return (
    <Card title="Nächste 5 Tage" sub="Geplant, mit Ermüdung zu Beginn der Einheit" span={3} full to="planung">
      <div className="ov-days">
        {days.map((d) => {
          const list = plan.filter((s) => s.date === d && !isHabit(s))
          return (
            <div key={d}>
              <b className={d === t ? 'on' : ''}>
                {dayLabel(d).slice(0, 2)}
                <small>{shortDate(d)}</small>
              </b>
              <div>
                {!list.length && <span className="muted">{d === t ? 'nichts mehr offen' : 'frei'}</span>}
                {list.map((s) => {
                  const at = withPlan.find((i) => i.s.id === s.id)!.at
                  const sys = hardFinger(s) || s.type === 'finger' ? 'finger' : isLegStrength(s) || ['run', 'ride', 'skitour', 'hike', 'xcski'].includes(s.type) ? 'legs' : null
                  const v = sys && systemValue(fatigueAt(withPlan.filter((i) => i.at < at), at), sys)
                  return (
                    <button key={s.id} onClick={() => go(`s/${encodeURIComponent(s.id)}`)}>
                      <span>
                        {sessionIcon(s)} {s.title}
                      </span>
                      <small>
                        {fmtDuration(s.durationMin)}
                        {v !== null && (
                          <>
                            {' · '}
                            <i className="ov-dot" style={{ background: STATE[tiredState(v)].color }} />
                            {sys === 'finger' ? 'Finger' : 'Beine'} {STATE[tiredState(v)].label}
                          </>
                        )}
                      </small>
                      {warn.get(s.id)?.map((w) => (
                        <small key={w} className="warn">
                          ⚠ {w}
                        </small>
                      ))}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

// ---------- Klettern & Finger ----------
function FingerCurve({ config, now, t, withPlan }: P & { withPlan: ReturnType<typeof impulses> }) {
  // Alle 3 Stunden ein Wert: zwei Wochen zurück, zehn Tage voraus
  const STEP = 3 * HOUR
  const back = 14 * 8
  const n = 24 * 8
  const at = (i: number) => now + (i - back) * STEP
  const values = useMemo(() => Array.from({ length: n + 1 }, (_, i) => (fatigueAt(withPlan, now + (i - back) * STEP).fingers ?? 0) * 100), [withPlan, now, n, back, STEP])
  const labels: { i: number; text: string }[] = []
  for (let d = -12; d <= 9; d += 3) labels.push({ i: Math.max(0, Math.round((fromISO(addDays(t, d)).getTime() - at(0)) / STEP)), text: shortDate(addDays(t, d)) })
  const hard = withPlan.filter((x) => x.s.status === 'planned' && x.at <= at(n) && hardFinger(x.s))
  const early = hard.filter((x) => systemValue(fatigueAt(withPlan.filter((i) => i.at < x.at), x.at), 'finger') >= FRESH)
  const text = !hard.length
    ? 'In den nächsten 10 Tagen ist keine harte Fingereinheit geplant.'
    : `${hard.length} harte Fingereinheit${hard.length > 1 ? 'en' : ''} in den nächsten 10 Tagen. ${early.length ? `Vor ${early.length === hard.length ? 'allen' : early.length} sind die Finger noch nicht ganz frisch (${early.map((x) => shortDate(x.s.date)).join(', ')}).` : 'Vor jeder sind die Finger wieder frisch.'}`
  return (
    <Card title="Ermüdung der Finger, mit Plan" sub={text} span={6} full to="klettern/finger">
      <Lines
        name="Ermüdung der Finger der letzten 14 Tage und Vorschau 10 Tage"
        unit="%"
        lines={[{ key: 'f', label: 'Ermüdung Finger', color: typeInfo('finger').color, values, area: true }]}
        labels={labels}
        now={back}
        limit={{ v: FRESH * 100, label: 'darunter frisch' }}
        fmt={(v) => `${Math.round(v)} %`}
        title={(i) => `${dayLabel(toISO(new Date(at(i))))}, ${new Date(at(i)).getHours()} Uhr`}
        marks={(i) => withPlan.filter((x) => x.at > at(i) - STEP && x.at <= at(i) && x.v.fingers).map((x) => ({ label: x.s.title, value: x.s.status === 'planned' ? 'geplant:' : 'gemacht:' }))}
      />
      {config.finger === undefined && <p className="ov-note">Ohne Fingerprofil rechnet die Kurve nur mit Dauer und Anstrengung.</p>}
    </Card>
  )
}

const FZ: Part[] = FINGER_ZONES.map((z, i) => ({ key: z.key, label: `${z.name} (${z.label})`, color: ['#5b3a8c', '#8b46d6', '#b57bf5', '#e3cbff'][i] }))
function FingerZones({ done, config }: P) {
  const rows = done
    .filter((s) => s.finger?.results?.length)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-8)
    .map((s) => {
      const z = fingerZoneSec(s, (b, h) => refValue(refVals(config.finger, refKey(b)), 'mvc', h) ?? refValue(config.finger, 'mvc', h))
      return { key: s.id, label: shortDate(s.date), title: `${s.title}, ${shortDate(s.date)}`, values: z.sec, note: z.warmup ? `dazu ${Math.round(z.warmup)} s Aufwärmen` : undefined }
    })
  return (
    <Card title="Finger: Zeit unter Last" sub="Sekunden pro Einheit nach % deiner Maximalkraft, beide Hände" span={3} to="klettern/finger">
      {rows.length ? <Stacks name="Zeit unter Last pro Einheit" rows={rows} parts={FZ} unit="s" fmt={(v) => `${Math.round(v)} s`} /> : <p className="muted">Noch keine Messung mit dem Tindeq.</p>}
    </Card>
  )
}

function FingerMax({ config }: { config: AppConfig }) {
  const f = config.finger
  const rows: { label: string; l?: number; r?: number }[] = [
    { label: `Maximalkraft${f?.edgeMm ? ` ${f.edgeMm} mm` : ''}`, l: f?.mvcL, r: f?.mvcR },
    { label: 'Critical Force (Ausdauer)', l: f?.cfL, r: f?.cfR },
    ...Object.entries(f?.refs ?? {}).filter(([k, v]) => k.endsWith(':pinch') && (v.mvcL || v.mvcR)).slice(0, 1).map(([, v]) => ({ label: 'Pinch Maximalkraft', l: v.mvcL, r: v.mvcR })),
  ].filter((r) => r.l || r.r)
  const max = Math.max(1, ...rows.flatMap((r) => [r.l ?? 0, r.r ?? 0]))
  const ratio = f?.mvcL && f?.mvcR && f?.cfL && f?.cfR ? (f.cfL + f.cfR) / (f.mvcL + f.mvcR) : undefined
  return (
    <Card title="Fingerkraft links / rechts" sub={f?.updated ? `Letzter Test ${shortDate(f.updated)}` : undefined} span={3} to="klettern/finger">
      {!rows.length && <p className="muted">Noch kein Test erfasst.</p>}
      <div className="ov-lr">
        {rows.map((r) => {
          const diff = r.l && r.r ? Math.round((Math.abs(r.l - r.r) / Math.max(r.l, r.r)) * 100) : 0
          return (
            <div key={r.label}>
              <span className="n">
                {r.label}
                {diff > 0 && <small>{r.l! < r.r! ? 'links' : 'rechts'} {diff} % schwächer</small>}
              </span>
              {(['l', 'r'] as const).map((h) => (
                <span key={h} className="bar">
                  <small>{h === 'l' ? 'L' : 'R'}</small>
                  <span>
                    <i style={{ width: wide((r[h] ?? 0) / max), background: h === 'l' ? '#3b82f6' : '#ec4899' }} />
                  </span>
                  <b>{r[h] ? `${dec(r[h]!)} kg` : '–'}</b>
                </span>
              ))}
            </div>
          )
        })}
      </div>
      {ratio && <p className="ov-note">Critical Force liegt bei {pct(ratio)} der Maximalkraft.</p>}
    </Card>
  )
}

function useHours(list: Session[], types: Session['type'][], b: Bucket[]) {
  const parts: Part[] = types.filter((x) => list.some((s) => s.type === x && s.date >= b[0].from)).map((x) => ({ key: x, label: typeInfo(x).label, color: typeInfo(x).color }))
  return { parts, rows: b.map((x) => ({ key: x.key, label: x.label, title: x.title, values: parts.map((p) => hours(inside(list, x).filter((s) => s.type === p.key))) })) }
}
const per = (b: Bucket[]) => (b[0].key.length === 7 ? 'pro Monat' : 'pro Woche')

function ClimbHours({ done, b }: P & { b: Bucket[] }) {
  const { parts, rows } = useHours(done, CLIMB_TYPES.filter((x) => x !== 'strength'), b)
  const since = done.filter((s) => s.section === 'climbing' && s.type !== 'strength' && s.source !== 'strava').reduce((a, s) => (!a || s.date < a ? s.date : a), '')
  return (
    <Card title={`Kletterstunden ${per(b)}`} sub={since > b[0].from ? `Bouldern ist erst seit dem ${shortDate(since)} vollständig erfasst` : undefined} span={6} to="klettern">
      {parts.length ? <Stacks name="Kletterstunden" rows={rows} parts={parts} unit="h" /> : <p className="muted">Noch keine Einheiten.</p>}
    </Card>
  )
}

function Tops({ done, config, b }: P & { b: Bucket[] }) {
  const rows = levelRows(entriesOf(done.filter((s) => s.date >= b[0].from && s.type !== 'rope')), config).filter((r) => r.color)
  const gyms = gymsOf(config).filter((g) => rows.some((r) => r.gym === g.id))
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <Card title="Bouldern nach Farbe" sub="Geschafft von versucht, schwer nach leicht" span={6} to="klettern/bouldern">
      {!gyms.length && <p className="muted">In diesem Zeitraum keine Boulder mit Farbe erfasst.</p>}
      <div className="ov-gyms">
        {gyms.map((g) => (
          <div key={g.id}>
            <small>{gymOf(config, g.id).name}</small>
            {rows
              .filter((r) => r.gym === g.id)
              .map((r) => (
                <div key={r.key} className="ov-top" title={`${r.label}: ${r.sent} von ${r.n} geschafft, ${r.flash} im ersten Versuch`}>
                  <span>
                    <i style={{ background: colorInfo(r.color)?.hex }} />
                    {r.label}
                  </span>
                  <span className="track">
                    {Array.from({ length: r.n }, (_, i) => (
                      <i key={i} className={i < r.flash ? 'flash' : i < r.sent ? 'top' : ''} style={{ width: `calc(${100 / max}% - 2px)` }} />
                    ))}
                  </span>
                  <b>
                    {r.sent}/{r.n}
                  </b>
                </div>
              ))}
          </div>
        ))}
      </div>
      {gyms.length > 0 && (
        <div className="legend ov-toplegend">
          <span><i className="flash" />Flash</span>
          <span><i className="top" />geschafft</span>
          <span><i />offen</span>
        </div>
      )}
    </Card>
  )
}

// ---------- Ausdauer ----------
const isEndurance = (s: Session) => s.section === 'endurance' && s.type !== 'strength'

function ZoneWeeks({ done, config, b }: P & { b: Bucket[] }) {
  const rows = useMemo(() => b.map((x) => ({ key: x.key, label: x.label, title: x.title, values: sumZones(inside(done, x).filter(isEndurance), config).min.map((m) => m / 60) })), [done, config, b])
  return (
    <Card title={`Zeit in Pulszonen ${per(b)}`} sub="Z1–Z2 locker, Z3 mittel, Z4–Z5 hart" span={6} to="ausdauer">
      <Stacks name="Zeit in Pulszonen" rows={rows} parts={ZONES.map((z) => ({ key: z.key, label: `${z.label} ${z.name}`, color: z.color }))} unit="h" />
    </Card>
  )
}

function ZoneShare({ done, config, b, label }: P & { b: Bucket[]; label: string }) {
  const z = useMemo(() => sumZones(done.filter((s) => isEndurance(s) && s.date >= b[0].from), config), [done, config, b])
  const low = z.total ? (z.min[0] + z.min[1]) / z.total : 0
  const text = z.total < 180 ? 'Für eine Einordnung braucht es mindestens 3 Stunden mit Puls.' : low >= 0.75 ? 'Gute Verteilung: viel locker, wenig hart.' : 'Richtwert bei viel Ausdauer: rund 80 %. Lockere Einheiten dürfen ruhiger sein.'
  return (
    <Card title={`Verteilung, ${label}`} span={3} to="ausdauer">
      <p className="ov-big">
        {pct(low)} <small>locker (Z1–Z2)</small>
      </p>
      <ZoneRows min={z.min} />
      <p className="ov-note">{text}</p>
    </Card>
  )
}

function SportHours({ done, b }: P & { b: Bucket[] }) {
  const { parts, rows } = useHours(done.filter(isEndurance), ENDURANCE_TYPES, b)
  return (
    <Card title={`Stunden je Sportart ${per(b)}`} span={3} to="ausdauer">
      {parts.length ? <Stacks name="Stunden je Sportart" rows={rows} parts={parts} unit="h" height={208} /> : <p className="muted">Noch keine Einheiten.</p>}
    </Card>
  )
}

function FormCard({ sessions, config, t, days }: P & { days: number }) {
  const ahead = forecastDays(t, 14, config.freeWeeks)
  const all = useMemo(() => formCurve(sessions.filter(isEndurance), config, addDays(t, -days - 84), t, ahead), [sessions, config, t, days, ahead])
  const rows = all.slice(-(days + ahead + 1))
  const now = rows.findIndex((r) => r.date === t)
  if (rows.length < 14 || now < 0) return null
  const i = all.length - rows.length + now
  const l = formLabel(all, i)
  const step = Math.ceil(rows.length / 6)
  return (
    <Card title="Fitness und Ermüdung, Ausdauer" sub={`Heute: ${FORM[l.label]}. Fitness ${Math.round(rows[now].fitness)}${l.d28 !== undefined ? ` (${l.d28 >= 0 ? '+' : '−'}${Math.abs(Math.round(l.d28))} in 4 Wochen)` : ''}, Ermüdung ${Math.round(rows[now].fatigue)}`} span={6} to="auswertung">
      <Lines
        name="Fitness und Ermüdung"
        lines={[
          { key: 'fit', label: 'Fitness (6 Wochen)', color: '#60a5fa', values: rows.map((r) => r.fitness) },
          { key: 'fat', label: 'Ermüdung (7 Tage)', color: '#f472b6', values: rows.map((r) => r.fatigue) },
        ]}
        labels={rows.flatMap((r, k) => (k % step === 0 && k < rows.length - step / 2 ? [{ i: k, text: shortDate(r.date) }] : []))}
        now={now}
        unit="Punkte"
        fmt={(v) => String(Math.round(v))}
        title={(k) => dayLabel(rows[k].date)}
      />
    </Card>
  )
}

/** Grundlage: Tempo bzw. Leistung bei gleichem Puls über 12 Monate. */
function BaseCard({ done, config, t }: P) {
  const from = addDays(t, -365)
  const data = useMemo(() => ({ run: efficiency(done.filter((s) => s.date >= from), 'run', config), ride: efficiency(done.filter((s) => s.date >= from), 'ride', config) }), [done, config, from])
  const [pick, setPick] = useState<'run' | 'ride' | null>(null)
  const sport = pick ?? (data.run.points.length >= data.ride.points.length ? 'run' : 'ride')
  const { points, ref } = data[sport]
  const run = sport === 'run'
  // Tempo als km/h zeichnen, damit schneller oben liegt; beschriftet in min/km
  const val = (v: number) => (run ? 3600 / v : v)
  const day = (d: string) => Math.round((fromISO(d).getTime() - fromISO(from).getTime()) / 24 / HOUR)
  const ys = points.map((q) => val(q.value))
  const lo = Math.min(...ys)
  const hi = Math.max(...ys)
  const room = Math.max((hi - lo) * 0.15, hi * 0.02)
  const byDay = new Map(points.map((q) => [day(q.date), q]))
  const values = Array.from({ length: 366 }, (_, i) => (byDay.has(i) ? val(byDay.get(i)!.value) : null))
  const months = Array.from({ length: 5 }, (_, i) => `${addMonths(monthKey(t), -10 + i * 2)}-01`)
  const fmt = (v: number) => (run ? `${pace(3600 / v)} min/km` : `${Math.round(v)} W`)
  return (
    <Card title="Grundlage" sub={`${run ? 'Lauftempo' : 'Leistung'} umgerechnet auf Puls ${ref}, 12 Monate. Höher ist besser.`} span={3} to={`ausdauer/${sport}`} right={<Seg label="Sportart" value={sport} options={[{ key: 'run', label: 'Lauf' }, { key: 'ride', label: 'Rad' }]} onChange={setPick} />}>
      {points.length < 3 ? (
        <p className="muted">Zu wenig gleichmässige Einheiten {run ? '' : 'mit Leistungsmesser '}für einen Verlauf.</p>
      ) : (
        <Lines
          name="Grundlage über 12 Monate"
          lines={[{ key: 'p', label: run ? 'Tempo' : 'Leistung', color: typeInfo(sport).color, values, dots: true }]}
          min={lo - room}
          max={hi + room}
          axis={(v) => (run ? pace(3600 / v) : String(Math.round(v)))}
          unit={run ? 'min/km' : 'Watt'}
          labels={months.map((m) => ({ i: day(m), text: MONTHS_SHORT[Number(m.slice(5, 7)) - 1] }))}
          fmt={fmt}
          title={(i) => byDay.get(i)?.s.title ?? dayLabel(addDays(from, i))}
          marks={(i) => (byDay.has(i) ? [{ label: '', value: shortDate(byDay.get(i)!.date) }] : [])}
        />
      )}
    </Card>
  )
}

function Climbed({ done, t }: P) {
  const b = buckets('12m', t)
  const types = (['skitour', 'hike', 'xcski', 'ride', 'run'] as const).filter((x) => done.some((s) => s.type === x && s.date >= b[0].from && s.endurance?.elevationM))
  const rows = b.map((x) => ({ key: x.key, label: x.label, title: x.title, values: types.map((ty) => inside(done, x).filter((s) => s.type === ty).reduce((a, s) => a + (s.endurance?.elevationM ?? 0), 0)) }))
  const total = rows.flatMap((r) => r.values).reduce((a, v) => a + v, 0)
  const hm = (v: number) => `${Math.round(v).toLocaleString('de-CH')} hm`
  return (
    <Card title="Höhenmeter pro Monat" sub={`${hm(total)} in 12 Monaten`} span={3} to="ausdauer">
      <Stacks name="Höhenmeter pro Monat" rows={rows.map((r) => ({ ...r, values: r.values.map((v) => v / 1000) }))} parts={types.map((x) => ({ key: x, label: typeInfo(x).label, color: typeInfo(x).color }))} unit="1000 hm" fmt={(v) => hm(v * 1000)} />
    </Card>
  )
}

// ---------- Kraft, Reha, Ziele ----------
const SET_GROUPS: { label: string; regions: Region[] }[] = [
  { label: 'Ziehen (Rücken, Bizeps)', regions: ['lats', 'upper-back', 'biceps'] },
  { label: 'Drücken (Brust, Schulter, Trizeps)', regions: ['chest', 'shoulder', 'triceps'] },
  { label: 'Unterarm-Strecker', regions: ['forearm-ext'] },
  { label: 'Rumpf', regions: ['abs', 'obliques', 'lower-back'] },
  { label: 'Oberschenkel vorne, Gesäss', regions: ['quad', 'glutes'] },
  { label: 'Oberschenkel hinten', regions: ['hamstring'] },
  { label: 'Unterschenkel', regions: ['calf', 'shin'] },
]
function SetsCard({ done, t }: P) {
  const from = addDays(t, -27)
  const list = done.filter((s) => s.date >= from)
  // Pro Gruppe zählt der am meisten trainierte Muskel
  const sum: RegionValues = {}
  for (const s of list) for (const [r, n] of Object.entries(setsByRegion(s)) as [Region, number][]) sum[r] = (sum[r] ?? 0) + n
  const rows = SET_GROUPS.map((g) => ({ label: g.label, n: Math.max(0, ...g.regions.map((r) => sum[r] ?? 0)) / 4 }))
  const max = Math.max(12, ...rows.map((r) => r.n))
  const none = rows.filter((r) => !r.n).map((r) => r.label.replace(/ \(.*/, ''))
  const unknown = list.filter((s) => s.type === 'strength' && !Object.keys(setsByRegion(s)).length).length
  return (
    <Card title="Kraftsätze pro Woche" sub="Schnitt der letzten 4 Wochen. Markiert: 6 Sätze, ein grober Richtwert zum Erhalten und Aufbauen" span={5} to="klettern/kraft">
      <div className="ov-sets">
        {rows.map((r) => (
          <div key={r.label}>
            <span>{r.label}</span>
            <span className="track">
              <i style={{ width: wide(r.n / max) }} />
              <u style={{ left: wide(6 / max) }} />
            </span>
            <b>{r.n ? dec(r.n) : '0'}</b>
          </div>
        ))}
      </div>
      {none.length > 0 && <p className="ov-note">Ohne erfasste Übung: {none.join(', ')}. Klettern selbst zählt hier nicht mit.</p>}
      {unknown > 0 && <p className="ov-note">{unknown} Krafteinheit{unknown > 1 ? 'en' : ''} ohne einzelne Übungen nicht gezählt.</p>}
    </Card>
  )
}

function RehabCard({ done, sessions, config, t }: P) {
  const { checks } = useStore()
  const inj = activeInjuries(config)[0]
  if (!inj) return null
  const start = addDays(weekStart(t), -21)
  const days = Array.from({ length: 28 }, (_, i) => addDays(start, i))
  const mine = (s: Session) => s.type === 'rehab' && belongsTo(inj, s)
  const state = (d: string, habit: boolean) => {
    const l = sessions.filter((s) => s.date === d && mine(s) && isHabit(s) === habit)
    return l.some((s) => s.status === 'done') ? 'done' : l.length ? (d < t ? 'miss' : 'plan') : ''
  }
  const pain = days
    .filter((d) => d <= t)
    .map((d) => {
      const v = [checks[d]?.[inj.part as 'knee'], ...done.filter((s) => s.date === d).flatMap((s) => Object.values(reactionOf(s.pain, inj.part)))].filter((x): x is number => typeof x === 'number')
      return v.length ? Math.max(...v) : null
    })
  const known = pain.filter((v): v is number => v !== null)
  const row = (label: string, habit: boolean) => (
    <div className="ov-rehab">
      <span>{label}</span>
      {days.map((d) => (
        <i key={d} className={`${state(d, habit)}${d === t ? ' today' : ''}`} title={`${dayLabel(d)}: ${{ done: 'gemacht', miss: 'ausgelassen', plan: 'geplant', '': 'nicht geplant' }[state(d, habit)]}`} />
      ))}
    </div>
  )
  return (
    <Card title={`Reha ${inj.name}`} sub={`4 Wochen ab ${shortDate(start)}`} span={4} to="gesundheit/physio">
      {row('Kraft', false)}
      {row('Rollen', true)}
      <div className="legend ov-rehablegend">
        <span><i className="done" />gemacht</span>
        <span><i className="miss" />ausgelassen</span>
        <span><i className="plan" />geplant</span>
      </div>
      <p className="ov-note">
        {known.length ? `Schmerz ${painLabel(inj.part)}: höchstens ${Math.max(...known)}/10, zuletzt ${known[known.length - 1]}/10 (${known.length} Angaben).` : `Noch keine Schmerzangabe zum ${partLabel(inj.part)}. Mit dem Tages-Check siehst du hier, wie es auf lange Ausdauer reagiert.`}
      </p>
    </Card>
  )
}

function GoalsCard({ sessions, config }: P) {
  const goals = (config.goals ?? []).filter((g) => !g.achieved && !g.paused)
  return (
    <Card title="Ziele" span={3} full to="planung">
      {!goals.length && <p className="muted">Noch keine Ziele eingetragen.</p>}
      <div className="ov-goals">
        {goals.map((g) => {
          const s = goalState(g, sessions)
          return (
            <div key={g.id}>
              <b>{g.text}</b>
              {g.step && <small>Nächster Schritt: {g.step}</small>}
              {s && <small>{s.now}{s.note && s.pct === undefined ? `, ${s.note}` : ''}</small>}
              {s?.pct !== undefined && (
                <span className="track" role="img" aria-label={`${s.pct} %`}>
                  <i style={{ width: `${s.pct}%` }} />
                </span>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

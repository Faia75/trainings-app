// Diagramme der Übersicht am Laptop: füllen die Breite ihrer Karte, Werte erscheinen beim Darüberfahren.
import { ink } from '../lib/theme'
import { useEffect, useRef, useState, type ReactNode } from 'react'

function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current!
    const o = new ResizeObserver(() => setW(Math.round(el.clientWidth)))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [ref, w]
}

/** Mit dem Finger bleibt der gewählte Wert stehen, bis man woanders hintippt. */
function useClearOutside(ref: React.RefObject<HTMLDivElement | null>, clear: () => void) {
  const fn = useRef(clear)
  useEffect(() => {
    fn.current = clear
  })
  useEffect(() => {
    const on = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) fn.current()
    }
    document.addEventListener('pointerdown', on)
    return () => document.removeEventListener('pointerdown', on)
  }, [ref])
}

/** Runde Achsenschritte: höchstens n Linien über null. */
function ticks(max: number, n = 4): number[] {
  const raw = max / n || 1
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].find((m) => m * p >= raw)! * p
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => i * step)
}
const num = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',')

export interface TipRow {
  label: string
  value: string
  color?: string
}
function Tip({ x, w, title, rows }: { x: number; w: number; title: string; rows: TipRow[] }) {
  const right = x > w / 2
  return (
    <div className="ov-tip" style={right ? { right: w - x + 10 } : { left: x + 10 }}>
      <b>{title}</b>
      {rows.map((r) => (
        <span key={r.label}>
          {r.color && <i style={{ background: ink(r.color) }} />}
          <strong>{r.value}</strong> {r.label}
        </span>
      ))}
    </div>
  )
}

export interface Part {
  key: string
  label: string
  color: string
}
export function Key({ parts, children }: { parts: Part[]; children?: ReactNode }) {
  return (
    <div className="legend">
      {parts.map((s) => (
        <span key={s.key}>
          <i style={{ background: ink(s.color) }} />
          {s.label}
        </span>
      ))}
      {children}
    </div>
  )
}

/** Gestapelte Säulen. Ein Wert pro Säule und Teil, in der Einheit der Achse. */
export function Stacks({ rows, parts, unit, height = 190, fmt = (v) => `${num(v)} ${unit}`, name }: { rows: { key: string; label: string; title: string; values: number[]; note?: string }[]; parts: Part[]; unit: string; height?: number; fmt?: (v: number) => string; name: string }) {
  const [ref, W] = useWidth()
  const [sel, setSel] = useState<number | null>(null)
  useClearOutside(ref, () => setSel(null))
  const sums = rows.map((r) => r.values.reduce((a, b) => a + b, 0))
  const t = ticks(Math.max(1, ...sums))
  const max = t[t.length - 1]
  const pad = { l: 34, r: 4, t: 18, b: 20 }
  const bw = Math.max(1, (W - pad.l - pad.r) / rows.length)
  const y = (v: number) => pad.t + (height - pad.t - pad.b) * (1 - v / max)
  const bar = Math.min(30, bw * 0.62)
  const every = Math.ceil(rows.length / Math.max(1, Math.floor((W - pad.l) / 44)))
  const used = parts.filter((_, k) => rows.some((r) => r.values[k] > 0))
  return (
    <div className="ov-chart" ref={ref}>
      {W > 0 && (
        <svg width={W} height={height} role="img" aria-label={`${name}: ${rows.map((r, i) => `${r.label} ${fmt(sums[i])}`).join(', ')}`} onPointerLeave={(e) => e.pointerType === 'mouse' && setSel(null)}>
          {t.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="ov-grid" />
              <text x={pad.l - 6} y={y(v) + 4} textAnchor="end">
                {num(v)}
              </text>
            </g>
          ))}
          <text x={0} y={10}>
            {unit}
          </text>
          {rows.map((r, i) => {
            const cx = pad.l + bw * (i + 0.5)
            let acc = 0
            return (
              <g key={r.key} opacity={sel !== null && sel !== i ? 0.45 : 1} onPointerEnter={() => setSel(i)} onPointerDown={() => setSel(i)}>
                <rect x={cx - bw / 2} y={pad.t} width={bw} height={height - pad.t} fill="transparent" />
                {r.values.map((v, k) => {
                  if (v <= 0) return null
                  const y0 = y(acc)
                  acc += v
                  const h = Math.max(1, y0 - y(acc) - (acc < sums[i] - 1e-9 ? 2 : 0))
                  return <rect key={k} x={cx - bar / 2} width={bar} y={y0 - h} height={h} rx={Math.min(2, h / 2)} fill={ink(parts[k].color)} />
                })}
                {(rows.length - 1 - i) % every === 0 && (
                  <text x={Math.min(cx, W - 16)} y={height - 5} textAnchor="middle">
                    {r.label}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      )}
      {sel !== null && rows[sel] && (
        <Tip
          x={pad.l + bw * (sel + 0.5)}
          w={W}
          title={`${rows[sel].title}: ${fmt(sums[sel])}`}
          rows={[...parts.map((p, k) => ({ label: p.label, value: fmt(rows[sel].values[k]), color: p.color, v: rows[sel].values[k] })).filter((r) => r.v > 0), ...(rows[sel].note ? [{ label: rows[sel].note!, value: '' }] : [])]}
        />
      )}
      {parts.length > 1 && <Key parts={used} />}
    </div>
  )
}

export interface Line extends Part {
  values: (number | null)[]
  area?: boolean
  dots?: boolean | 'line' // 'line': Punkte und Linie, für Reihen mit Lücken
}
/** Linien über der Zeit. Ab Index now gestrichelt (Vorschau), limit ist eine beschriftete Grenze. */
export function Lines({ lines, labels, title, fmt, height = 190, now, limit, max: top, min: low = 0, unit = '', marks, axis = num, name }: {
  lines: Line[]
  labels: { i: number; text: string }[]
  title: (i: number) => string
  fmt: (v: number) => string
  height?: number
  now?: number
  limit?: { v: number; label: string }
  max?: number
  min?: number
  unit?: string
  marks?: (i: number) => TipRow[]
  axis?: (v: number) => string
  name: string
}) {
  const [ref, W] = useWidth()
  const [sel, setSel] = useState<number | null>(null)
  useClearOutside(ref, () => setSel(null))
  const n = lines[0].values.length
  const all = lines.flatMap((l) => l.values).filter((v): v is number => v !== null)
  const t = low ? Array.from({ length: 4 }, (_, i) => low + ((top! - low) * i) / 3) : ticks(top ?? Math.max(1, ...all))
  const max = t[t.length - 1]
  const pad = { l: low ? 42 : 34, r: 10, t: 18, b: 20 }
  const x = (i: number) => pad.l + (i / Math.max(1, n - 1)) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (height - pad.t - pad.b) * (1 - (v - low) / (max - low))
  const path = (v: (number | null)[], a: number, b: number) => {
    let d = ''
    for (let i = a; i <= b; i++) if (v[i] !== null) d += `${d ? 'L' : 'M'}${x(i).toFixed(1)},${y(v[i]!).toFixed(1)}`
    return d
  }
  const cut = now ?? n - 1
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    setSel(Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1)))))
  }
  return (
    <div className="ov-chart" ref={ref}>
      {W > 0 && (
        <svg
          width={W}
          height={height}
          role="img"
          aria-label={name}
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setSel(null)}
        >
          {t.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="ov-grid" />
              <text x={pad.l - 6} y={y(v) + 4} textAnchor="end">
                {axis(v)}
              </text>
            </g>
          ))}
          <text x={0} y={10}>
            {unit}
          </text>
          {now !== undefined && now < n - 1 && <rect x={x(now)} y={pad.t} width={W - pad.r - x(now)} height={height - pad.t - pad.b} className="ov-future" />}
          {lines.map((l) => (
            <g key={l.key} fill="none" stroke={ink(l.color)} strokeWidth={2} strokeLinejoin="round">
              {l.area && <path d={`${path(l.values, 0, n - 1)}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}z`} fill={ink(l.color)} opacity={0.14} stroke="none" />}
              {l.dots !== true && <path d={path(l.values, 0, cut)} />}
              {!l.dots && cut < n - 1 && <path d={path(l.values, cut, n - 1)} strokeDasharray="5 4" />}
              {l.dots && l.values.map((v, i) => v !== null && <circle key={i} cx={x(i)} cy={y(v)} r={l.dots === true ? 4 : 3} fill={ink(l.color)} stroke="var(--card)" strokeWidth={1.5} />)}
            </g>
          ))}
          {limit && (
            <g>
              <line x1={pad.l} x2={W - pad.r} y1={y(limit.v)} y2={y(limit.v)} className="ov-limit" />
              <text x={pad.l + 4} y={y(limit.v) - 5} className="ov-halo">
                {limit.label}
              </text>
            </g>
          )}
          {now !== undefined && (
            <g>
              <line x1={x(now)} x2={x(now)} y1={pad.t} y2={height - pad.b} className="ov-now" />
              <text x={x(now)} y={pad.t - 5} textAnchor={now === n - 1 ? 'end' : 'middle'} className="on">
                jetzt
              </text>
            </g>
          )}
          {labels.map((l) => (
            <text key={l.i} x={x(l.i)} y={height - 5} textAnchor={l.i === 0 ? 'start' : l.i === n - 1 ? 'end' : 'middle'}>
              {l.text}
            </text>
          ))}
          {sel !== null && (
            <g>
              <line x1={x(sel)} x2={x(sel)} y1={pad.t} y2={height - pad.b} className="ov-cross" />
              {lines.map((l) => l.values[sel] !== null && <circle key={l.key} cx={x(sel)} cy={y(l.values[sel]!)} r={4.5} fill={ink(l.color)} stroke="var(--card)" strokeWidth={2} />)}
            </g>
          )}
        </svg>
      )}
      {sel !== null && (
        <Tip x={x(sel)} w={W} title={title(sel)} rows={[...lines.filter((l) => l.values[sel] !== null).map((l) => ({ label: l.label, value: fmt(l.values[sel]!), color: l.color })), ...(marks?.(sel) ?? [])]} />
      )}
      {lines.length > 1 && <Key parts={lines} />}
    </div>
  )
}

/** Kleiner Verlauf in einer Kennzahl: letzter Balken hervorgehoben. */
export function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values)
  return (
    <span className="ov-spark" aria-hidden="true">
      {values.map((v, i) => (
        <i key={i} style={{ height: `${Math.max(4, (v / max) * 100)}%`, background: ink(color), opacity: i === values.length - 1 ? 1 : 0.4 }} />
      ))}
    </span>
  )
}

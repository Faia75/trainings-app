// Kraftkurven säubern: Der Progressor schickt Messwerte gebündelt (mehrere Werte mit gleicher Ankunftszeit).
// Beim Verdichten auf 10 Hz blieben dadurch leere Abschnitte, die als 0 kg gespeichert wurden (Zacken 0 ↔ Kraft).
// Diese Lücken werden linear zwischen den Nachbarwerten aufgefüllt.

/** Lücken (undefined oder 0 kg zwischen belasteten Werten) linear auffüllen. */
export function cleanCurve(curve: (number | undefined)[], minLoad = 0.3): number[] {
  const v = curve.map((x) => (x === undefined || x === null ? NaN : x))
  const out = [...v]
  const isGap = (i: number) => Number.isNaN(v[i]) || v[i] === 0
  for (let i = 0; i < v.length; i++) {
    if (!isGap(i)) continue
    let a = i - 1
    while (a >= 0 && isGap(a)) a--
    let b = i + 1
    while (b < v.length && isGap(b)) b++
    if (a < 0 || b >= v.length) {
      out[i] = Number.isNaN(v[i]) ? (a >= 0 ? v[a] : b < v.length ? v[b] : 0) : v[i]
      continue
    }
    // echte Entlastung (beide Nachbarn fast 0) bleibt 0
    if (v[a] < minLoad && v[b] < minLoad) {
      out[i] = 0
      continue
    }
    out[i] = v[a] + ((v[b] - v[a]) * (i - a)) / (b - a)
  }
  return out.map((x) => Math.round((Number.isNaN(x) ? 0 : x) * 10) / 10)
}

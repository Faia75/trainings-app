import { EXERCISES, EX_CAT_LABEL, exDef, sketchOf } from '../lib/exercises'
import { EX_INFO } from '../lib/exerciseInfo'
import { POSES } from '../components/Sketch'
import { AnimatedSketch } from '../components/SketchAnim'
import { ExerciseMap } from '../components/BodyMap'
import { go } from '../lib/router'

/** Detail einer Übung: Animation, Muskelkarte (wo es dehnen/arbeiten soll) und Hinweise. */
export function ExerciseDetail({ id }: { id: string }) {
  const e = exDef(id)
  if (!e)
    return (
      <div className="page">
        <p className="muted">Übung nicht gefunden.</p>
        <button className="btn" onClick={() => go('uebungen')}>
          Zur Übersicht
        </button>
      </div>
    )
  const info = EX_INFO[e.id]
  const sk = sketchOf(e)
  const list = EXERCISES.filter((x) => x.cat === e.cat)
  const i = list.findIndex((x) => x.id === e.id)
  const prev = list[i - 1]
  const next = list[i + 1]
  const amount = e.sets ? `${e.sets} × ${e.reps ?? `${e.sec} s`}` : e.sec ? `${e.sec} s` : ''
  const dose = [amount, e.perSide ? 'je Seite' : ''].filter(Boolean).join(' ')
  const levels = info ? ([['Tempo', info.tempo], ['Leichter', info.easier], ['Schwerer', info.harder]] as const).filter(([, v]) => v) : []

  return (
    <div className="page ex-detail">
      <h2>{e.name}</h2>
      <div className="ex-meta">
        <span className="pill">{EX_CAT_LABEL[e.cat]}</span>
        {dose && <span className="pill">{dose}</span>}
      </div>

      <div className="ex-anim">
        <AnimatedSketch id={sk.id} mirror={sk.mirror} />
        <span className="muted small">{POSES[sk.id]?.mat ? 'Blick von oben · ' : ''}Antippen zum Anhalten</span>
      </div>

      {info && (
        <>
          <h3>Wo du es spüren solltest</h3>
          <ExerciseMap targets={info.t} />
          <p className="ex-feel">{info.feel}</p>

          <h3>Ausführung</h3>
          <ol className="ex-list">
            {info.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>

          {levels.length > 0 && (
            <>
              <h3>Dosierung</h3>
              <dl className="ex-levels">
                {levels.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          <h3>Darauf achten</h3>
          <ul className="ex-list ok">
            {info.tips.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>

          {info.errors?.length ? (
            <>
              <h3>Typische Fehler</h3>
              <ul className="ex-list bad">
                {info.errors.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </>
          ) : null}

          {info.caution && (
            <div className="ex-caution">
              <b>Physio-Hinweis</b>
              <span>{info.caution}</span>
            </div>
          )}
        </>
      )}
      {!info && <p>{e.cue}</p>}

      <div className="ex-nav">
        {prev ? (
          <button className="btn" onClick={() => go(`uebungen/${prev.id}`)}>
            ← {prev.name}
          </button>
        ) : (
          <span />
        )}
        {next && (
          <button className="btn" onClick={() => go(`uebungen/${next.id}`)}>
            {next.name} →
          </button>
        )}
      </div>
    </div>
  )
}

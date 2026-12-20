import { EXERCISES, EX_CAT_LABEL, exDef, sketchOf } from '../lib/exercises'
import { EX_INFO } from '../lib/exerciseInfo'
import { AnimatedSketch } from '../components/SketchAnim'
import { BodyMap, MODE_LABEL, REGION_LABEL, type Mode } from '../components/BodyMap'
import { go } from '../lib/router'

/** Detail einer Übung: Animation, Körperkarte (wo es dehnen/arbeiten soll) und Hinweise. */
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
  const dose = e.sec ? `${e.sec} s${e.perSide ? ' je Seite' : ''}` : e.sets ? `${e.sets} × ${e.reps}${e.perSide ? ' je Seite' : ''}` : e.perSide ? 'je Seite' : ''
  const modes = (['stretch', 'strength', 'mobile'] as Mode[]).filter((m) => info?.t[m]?.length)

  return (
    <div className="page ex-detail">
      <h2>{e.name}</h2>
      <div className="ex-meta">
        <span className="pill">{EX_CAT_LABEL[e.cat]}</span>
        {dose && <span className="pill">{dose}</span>}
      </div>

      <div className="ex-anim">
        <AnimatedSketch id={sk.id} mirror={sk.mirror} />
        <span className="muted small">Antippen zum Anhalten</span>
      </div>

      {info && (
        <>
          <h3>Wo du es spüren solltest</h3>
          <div className="ex-map">
            <BodyMap targets={info.t} />
            <div className="ex-legend">
              {modes.map((m) => (
                <div key={m} className={`ex-leg ${m}`}>
                  <i />
                  <span>
                    <b>{MODE_LABEL[m][0].toUpperCase() + MODE_LABEL[m].slice(1)}:</b> {info.t[m]!.map((r) => REGION_LABEL[r]).join(', ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <p className="ex-feel">{info.feel}</p>

          <h3>Ausführung</h3>
          <ol className="ex-list">
            {info.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>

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

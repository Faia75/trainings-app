// Übungsbibliothek mit Skizze, Hinweis und passendem Strava-Übungstyp (für den Upload mit Muskelkarte).

export type ExCat = 'mobility' | 'stretch' | 'strength' | 'core' | 'knee' | 'ankle'

export interface ExDef {
  id: string
  name: string
  cat: ExCat
  strava: string // exercise_type für den Strava-JSON-Upload
  cue: string // kurzer Ausführungshinweis
  perSide?: boolean // je Seite (Timer: rechts, dann links)
  sketch?: string // Skizzen-id, Standard = id
  mirror?: boolean
  sec?: number // Standarddauer (Mobilität)
  sets?: number // Standard Sätze (Kraft)
  reps?: number // Standard Wiederholungen (Kraft)
}

export const EX_CAT_LABEL: Record<ExCat, string> = {
  mobility: 'Mobilität',
  stretch: 'Dehnen',
  strength: 'Kraft',
  core: 'Rumpf',
  knee: 'Knie',
  ankle: 'Sprunggelenk',
}

export const EXERCISES: ExDef[] = [
  // Mobilität (aktiv, Gelenke durch den Bewegungsumfang)
  { id: 'arm-circles', name: 'Armkreisen', cat: 'mobility', strava: 'ARM_CIRCLES', cue: 'Grosse, langsame Kreise vorwärts und rückwärts.', sec: 60 },
  { id: 'shoulder-cars', name: 'Schulter-CARs', cat: 'mobility', strava: 'ARM_CIRCLES', cue: 'Arm gestreckt, grösstmöglicher Kreis, Rumpf bleibt ruhig.', perSide: true, sec: 30 },
  { id: 'dislocates', name: 'Band-Durchzüge', cat: 'mobility', strava: 'STRETCH', cue: 'Band breit fassen, gestreckt über den Kopf nach hinten und zurück.', sec: 60 },
  { id: 'cat-cow', name: 'Katze-Kuh', cat: 'mobility', strava: 'CAT_COW', cue: 'Im Vierfüssler Rücken rund machen, dann ins Hohlkreuz. Mit dem Atem.', sec: 60 },
  { id: 'thread-needle', name: 'Thread the Needle', cat: 'mobility', strava: 'THREAD_THE_NEEDLE_STRETCH', cue: 'Arm unter dem Körper durchfädeln, Schulter zum Boden, dann weit aufdrehen.', perSide: true, sec: 45 },
  { id: 'open-book', name: 'Brustwirbel-Rotation (Open Book)', cat: 'mobility', strava: 'THORACIC_ROTATION', cue: 'Seitenlage, Knie 90°. Oberen Arm aufdrehen, Blick folgt der Hand.', perSide: true, sec: 45 },
  { id: 'worlds-greatest', name: "World's Greatest Stretch", cat: 'mobility', strava: 'WORLDS_GREATEST_STRETCH', cue: 'Tiefer Ausfallschritt, Ellbogen zum Fuss, dann Arm zur Decke drehen.', perSide: true, sec: 45 },
  { id: 'ninety-ninety', name: '90/90 Hüfte', cat: 'mobility', strava: 'NINETY_NINETY_HIP_ROLLS', cue: 'Beide Knie 90°, aufrecht. Langsam die Seite wechseln.', sec: 60 },
  { id: 'deep-squat', name: 'Tiefe Hocke', cat: 'mobility', strava: 'STRETCH', cue: 'Fersen am Boden, Ellbogen drücken Knie nach aussen, Brust hoch.', sec: 60 },
  { id: 'wire-ring-roll', name: 'Drahtring über die Finger rollen', cat: 'mobility', strava: 'STRETCH', cue: 'Federring über jeden Finger einzeln auf und ab rollen, bis der Finger warm und gut durchblutet ist. Daumen bis kleiner Finger.', perSide: true, sec: 30 },
  { id: 'grip-ring', name: 'Ring drücken (Kunststoffring)', cat: 'mobility', strava: 'STRETCH', cue: 'Weichen Ring in einer Hand rhythmisch zusammendrücken und ganz locker lassen, ca. 1× pro Sekunde, nur mittlere Kraft.', perSide: true, sec: 30 },
  { id: 'tendon-glides', name: 'Finger-Sehnengleiten', cat: 'mobility', strava: 'STRETCH', cue: 'Gestreckt → Haken → Faust, langsam im Wechsel. Gut vor dem Hangboard.', sec: 60 },
  { id: 'finger-curls-single', name: 'Finger Curls einzeln an der Leiste', cat: 'mobility', strava: 'STRETCH', cue: 'Fingerspitze an der Kante, Finger krümmen und so die Hand hochziehen, langsam wieder strecken. Jeder Finger einzeln 10×.', perSide: true, sec: 60 },
  // Dehnen (passiv, halten)
  { id: 'childs-lat', name: 'Kindhaltung mit Lat-Dehnung', cat: 'stretch', strava: 'CHILDS_POSE_LAT_STRETCH', cue: 'Gesäss zu den Fersen, Arme weit vor, Hände zur Seite wandern.', sec: 60 },
  { id: 'doorway-pec', name: 'Brustdehnung am Türrahmen', cat: 'stretch', strava: 'WALL_CHEST_STRETCH', cue: 'Unterarm am Rahmen, Schulterhöhe, Körper leicht vordrehen.', perSide: true, sec: 45 },
  { id: 'forearm-flex', name: 'Unterarm-Beuger dehnen', cat: 'stretch', strava: 'STRETCH', cue: 'Handflächen auf den Boden, Finger zu dir, sanft zurücklehnen.', sec: 60 },
  { id: 'forearm-ext', name: 'Unterarm-Strecker dehnen', cat: 'stretch', strava: 'STRETCH', cue: 'Handrücken auf den Boden, Finger zu dir, sanft zurücklehnen.', sec: 45 },
  { id: 'hip-flexor', name: 'Hüftbeuger kniend', cat: 'stretch', strava: 'KNEELING_HIP_FLEXOR_STRETCH', cue: 'Becken aufrichten, Gesäss anspannen, Hüfte nach vorn schieben.', perSide: true, sec: 45 },
  { id: 'frog', name: 'Frosch', cat: 'stretch', strava: 'STRETCH', cue: 'Knie weit auseinander, Unterschenkel parallel, Hüfte langsam nach hinten.', sec: 75 },
  { id: 'pigeon', name: 'Taube', cat: 'stretch', strava: 'PIGEON_POSE', cue: 'Vorderes Schienbein quer, hinteres Bein lang. Becken gerade.', perSide: true, sec: 45 },
  { id: 'pancake', name: 'Pancake (Grätsche)', cat: 'stretch', strava: 'STRETCH', cue: 'Beine weit, Rücken lang aus der Hüfte nach vorn kippen.', sec: 60 },
  { id: 'hamstring', name: 'Beinrückseite', cat: 'stretch', strava: 'STANDING_HAMSTRING_STRETCH', cue: 'Ferse vorn, Bein gestreckt, aus der Hüfte vorbeugen, Rücken gerade.', perSide: true, sec: 45 },
  { id: 'quad-stretch', name: 'Oberschenkel vorne', cat: 'stretch', strava: 'STANDING_QUAD_STRETCH', cue: 'Ferse zum Gesäss, Knie zeigen nach unten, Becken aufrichten.', perSide: true, sec: 45 },
  { id: 'calf', name: 'Waden', cat: 'stretch', strava: 'TOES_AGAINST_WALL_CALF_STRETCH', cue: 'Hinteres Bein gestreckt, Ferse am Boden.', perSide: true, sec: 30 },
  // Vorübungen Frosch & Pancake
  { id: 'adductor-rock', name: 'Adduktoren-Rock-back', cat: 'mobility', strava: 'STRETCH', cue: 'Vierfüssler, ein Bein gestreckt zur Seite, Fuss flach. Mit langem Rücken das Gesäss Richtung Ferse schaukeln, langsam.', perSide: true, sec: 40 },
  { id: 'cossack', name: 'Cossack Squat', cat: 'mobility', strava: 'STRETCH', cue: 'Tief auf ein Bein, das andere gestreckt, Fussspitze oben. Fersen am Boden, nur so tief wie das Knie schmerzfrei ist. Anfangs mit Hand am Boden.', perSide: true, sec: 40 },
  { id: 'frog-rock', name: 'Frosch-Schaukeln', cat: 'mobility', strava: 'STRETCH', cue: 'Aus der Froschposition langsam vor und zurück schaukeln, hinten 2–3 s bleiben. Polster unter die Knie.', sec: 60 },
  { id: 'butterfly', name: 'Schmetterling', cat: 'stretch', strava: 'STRETCH', cue: 'Fusssohlen zusammen, Rücken lang. 5 s Knie gegen die Ellbogen drücken, lösen, tiefer sinken.', sec: 60 },
  { id: 'half-frog', name: 'Halber Frosch', cat: 'stretch', strava: 'STRETCH', cue: 'Bauchlage, ein Knie seitlich auf Hüfthöhe anwinkeln, Becken flach. Knieschonende Vorstufe zum Frosch.', perSide: true, sec: 45 },
  { id: 'standing-pancake', name: 'Stehender Pancake', cat: 'stretch', strava: 'STRETCH', cue: 'Breiter Stand, mit langem Rücken aus der Hüfte nach vorn klappen und langsam wieder auf. Später mit leichter Kurzhantel.', sec: 45 },
  { id: 'wall-frog', name: 'Wand-Frosch', cat: 'stretch', strava: 'STRETCH', cue: 'Rückenlage, Gesäss an der Wand, Fusssohlen flach an der Wand, Knie 90°. Knie passiv nach aussen sinken lassen, Füsse bleiben hüftbreit.', sec: 90 },
  { id: 'straddle-fold-flat', name: 'Stehende Grätsche, Rücken gerade', cat: 'stretch', strava: 'STRETCH', cue: 'Beine so breit wie möglich, Rücken gerade und lang. Aus der Hüfte so weit nach vorn kippen wie es mit geradem Rücken geht, halten und mit jedem Ausatmen etwas tiefer. Nicht rund werden.', sec: 60 },
  { id: 'wall-straddle', name: 'Wand-Grätsche', cat: 'stretch', strava: 'STRETCH', cue: 'Rückenlage, Gesäss an der Wand, Beine als V passiv nach aussen sinken lassen.', sec: 90 },
  { id: 'cobra', name: 'Kobra', cat: 'stretch', strava: 'STRETCH', cue: 'Bauchlage, Hände unter den Schultern, Brust heben, Becken bleibt unten.', sec: 45 },
  // Kraft
  { id: 'weighted-pullup', name: 'Klimmzug mit Gewicht', cat: 'strength', strava: 'PULL_UP_GENERIC', cue: 'Aktive Schultern, Kinn über die Stange, kontrolliert ablassen.', sets: 4, reps: 5 },
  { id: 'bench', name: 'Bankdrücken', cat: 'strength', strava: 'BARBELL_BENCH_PRESS', cue: 'Schulterblätter zusammen, Stange zur unteren Brust, Füsse fest.', sets: 4, reps: 6 },
  { id: 'deadlift', name: 'Kreuzheben', cat: 'strength', strava: 'BARBELL_DEADLIFT', cue: 'Stange nah am Bein, Rücken neutral, aus Hüfte und Beinen hochdrücken.', sets: 3, reps: 5 },
  { id: 'squat', name: 'Kniebeuge (Langhantel)', cat: 'strength', strava: 'BARBELL_BACK_SQUAT', cue: 'Knie folgen den Zehen, Brust hoch, mindestens bis parallel.', sets: 4, reps: 6 },
  { id: 'belt-squat', name: 'Kniebeuge Maschine (Gurt)', cat: 'strength', strava: 'BELT_SQUAT', cue: 'Gurt an der Hüfte zieht nach unten, Rücken ohne Last. Kontrolliert tief.', sets: 3, reps: 8 },
  { id: 'db-row', name: 'Einarmiges Rudern', cat: 'strength', strava: 'DUMBBELL_ROW', cue: 'Rücken flach, Ellbogen nah am Körper zur Hüfte ziehen.', perSide: true, sets: 3, reps: 10 },
  { id: 'side-er', name: 'Schulter-Aussenrotation Seitenlage', cat: 'strength', strava: 'FORTY_FIVE_DEGREE_CABLE_EXTERNAL_ROTATION', cue: 'Ellbogen 90° an der Seite (Tuch darunter), Unterarm langsam nach oben drehen.', perSide: true, sets: 3, reps: 15 },
  { id: 'ohp', name: 'Schulterdrücken', cat: 'strength', strava: 'SHOULDER_PRESS_GENERIC', cue: 'Rumpf fest, Hanteln senkrecht über den Kopf.', sets: 3, reps: 8 },
  { id: 'dips', name: 'Dips', cat: 'strength', strava: 'BODY_WEIGHT_DIP', cue: 'Schultern tief halten, bis Oberarm parallel, dann hochdrücken.', sets: 3, reps: 8 },
  { id: 'pushup', name: 'Liegestütz', cat: 'strength', strava: 'PUSH_UP_GENERIC', cue: 'Körper als Brett, Ellbogen ca. 45° zum Körper.', sets: 3, reps: 15 },
  { id: 'bss', name: 'Bulgarian Split Squat', cat: 'strength', strava: 'DUMBBELL_BULGARIAN_SPLIT_SQUATS', cue: 'Hinterer Fuss auf der Bank, vorderes Knie stabil über dem Fuss.', perSide: true, sets: 3, reps: 8 },
  { id: 'reverse-wrist', name: 'Reverse Wrist Curl', cat: 'strength', strava: 'DUMBBELL_REVERSE_WRIST_CURL', cue: 'Handrücken oben, Handgelenk langsam heben und senken (Ausgleich Unterarm).', sets: 3, reps: 15 },
  // Rumpf
  { id: 'jackknife', name: 'Klappmesser', cat: 'core', strava: 'V_UP', cue: 'Arme und Beine gestreckt gleichzeitig zusammenführen.' },
  { id: 'side-plank-r', name: 'Seitstütz rechts', cat: 'core', strava: 'SIDE_PLANK', sketch: 'side-plank', cue: 'Auf dem rechten Unterarm, Körper gerade, Hüfte hoch.' },
  { id: 'side-plank-l', name: 'Seitstütz links', cat: 'core', strava: 'SIDE_PLANK', sketch: 'side-plank', mirror: true, cue: 'Auf dem linken Unterarm, Körper gerade, Hüfte hoch.' },
  { id: 'l-sit', name: 'L-Sitz hängend', cat: 'core', strava: 'HANGING_LEG_RAISE', cue: 'An der Stange hängen, Schultern aktiv, Beine gestreckt waagrecht halten. Leichter: Knie anwinkeln.' },
  { id: 'core-pushup', name: 'Liegestütz', cat: 'core', strava: 'PUSH_UP_GENERIC', sketch: 'pushup', cue: 'Körper als Brett, sauber und zügig.' },
  { id: 'toes-to-bar', name: 'Toes to Bar', cat: 'core', strava: 'TOES_TO_BAR', cue: 'Ohne Schwung, Füsse zur Stange, kontrolliert ablassen.' },
  { id: 'swimmer', name: 'Schwimmer', cat: 'core', strava: 'SUPERMAN', cue: 'Bauchlage, Arme und Beine gegengleich flattern, Blick zum Boden.' },
  { id: 'mountain-climber', name: 'Mountain Climber', cat: 'core', strava: 'MOUNTAIN_CLIMBER', cue: 'Stütz, Knie abwechselnd zügig zur Brust, Hüfte tief.' },
  { id: 'plank', name: 'Unterarmstütz (Plank)', cat: 'core', strava: 'PLANK_GENERIC', cue: 'Ellbogen unter den Schultern, Bauch und Gesäss fest.' },
  // Ersatz ohne Klimmzugstange (Reise)
  { id: 'l-sit-floor', name: 'L-Sitz im Stütz', cat: 'core', strava: 'V_UP', cue: 'Hände neben der Hüfte auf Boden, zwei Stühlen oder Parallettes, Schultern runterdrücken, Beine gestreckt anheben. Leichter: ein Bein oder beide Knie angezogen (Tuck).' },
  { id: 'reverse-crunch', name: 'Reverse Crunch', cat: 'core', strava: 'REVERSE_CRUNCH', cue: 'Rückenlage, Hände hinter dem Kopf festhalten. Becken einrollen, Knie bzw. Beine Richtung Kopf, langsam absenken. Schwerer: Beine gestreckt oder Dragon-Flag-Negatives.' },
  { id: 'row-crunch', name: 'Rudern', cat: 'core', strava: 'SIT_UP_GENERIC', cue: 'Sitzend zurückgelehnt, Knie anziehen und strecken, Füsse in der Luft.' },
  // Knie
  { id: 'step-down', name: 'Lateral Step-down', cat: 'knee', strava: 'STEP_DOWN', cue: 'Langsam (3 s) seitlich absenken, Knie über 2./3. Zeh, Becken gerade.', perSide: true, sets: 3, reps: 15 },
  { id: 'reverse-nordic', name: 'Reverse Nordics', cat: 'knee', strava: 'SISSY_SQUAT', cue: 'Kniend, Körper gerade nach hinten lehnen, nur so weit wie schmerzfrei.', sets: 3, reps: 6 },
  // Sprunggelenk
  { id: 'ankle-band-mob', name: 'Band-Mobilisation Sprunggelenk', cat: 'ankle', strava: 'STRETCH', cue: 'Band tief direkt über dem Fussgelenk, zieht nach hinten. Ausfallschritt, hinteres Bein lang. Knie über die Zehen nach vorn schieben, Ferse bleibt am Boden, 2 s halten.', perSide: true, sets: 3, reps: 10 },
  { id: 'tib-raise', name: 'Tibialis Raises an der Wand', cat: 'ankle', strava: 'CALF_RAISE_GENERIC', cue: 'Rücken an der Wand, Beine gestreckt, Fersen vor der Wand. Fussspitzen hochziehen, abwechselnd Zehen gestreckt und eingezogen.', sets: 3, reps: 20 },
]

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]))
export const exDef = (id: string) => BY_ID.get(id)

const ALIASES: [RegExp, string][] = [
  [/step.?down/i, 'step-down'],
  [/reverse.?nordic/i, 'reverse-nordic'],
  [/tib(ialis)?.?raise/i, 'tib-raise'],
  [/band.?mob|talar|dorsalext/i, 'ankle-band-mob'],
  [/klimmz|pull.?up/i, 'weighted-pullup'],
  [/bankdr|bench/i, 'bench'],
  [/kreuzheb|deadlift/i, 'deadlift'],
  [/gurt|belt.?squat/i, 'belt-squat'],
  [/kniebeuge|squat/i, 'squat'],
  [/rudern.*(einarm|kurzhantel)|einarm.*rudern|db.?row/i, 'db-row'],
  [/aussenrot|external.?rot/i, 'side-er'],
  [/liegest|push.?up/i, 'pushup'],
  [/plank|unterarmst/i, 'plank'],
  [/seitst/i, 'side-plank-r'],
  [/sehnengleit|tendon/i, 'tendon-glides'],
  [/drahtring|federring|akupressur/i, 'wire-ring-roll'],
  [/handtrainer|ring dr[üu]ck|grip.?ring/i, 'grip-ring'],
]
/** Übung aus der Bibliothek zu einem frei geschriebenen Namen (für Skizze und Strava-Typ). */
export function matchExercise(name: string): ExDef | undefined {
  const n = name.toLowerCase()
  const direct = EXERCISES.find((e) => n.includes(e.name.toLowerCase()))
  if (direct) return direct
  const a = ALIASES.find(([re]) => re.test(name))
  return a ? exDef(a[1]) : undefined
}
export const sketchOf = (e: ExDef) => ({ id: e.sketch ?? e.id, mirror: e.mirror })

// ---------- Routinen mit Timer (Mobilität, Dehnen, Rumpf) ----------

export interface RoutineItem {
  ex: string // id aus EXERCISES (oder frei, dann zählt name)
  sec: number // Dauer (je Seite bei perSide)
  name?: string // Name, falls keine Bibliotheks-Übung
  perSide?: boolean
}

export interface TimedRoutine {
  id: string
  name: string
  kind: 'mobility' | 'stretch' | 'core'
  note?: string
  items: RoutineItem[]
  restSec: number // Pause / Wechselzeit zwischen den Übungen
  sideSec?: number // Seitenwechsel bei perSide (Standard 5 s)
}

const it = (ex: string, sec?: number): RoutineItem => ({ ex, sec: sec ?? exDef(ex)?.sec ?? 45 })

export const DEFAULT_ROUTINES: TimedRoutine[] = [
  {
    id: 'climb-20',
    name: 'Kletter-Mobility komplett (20 min)',
    kind: 'mobility',
    note: 'Deckt alles Wichtige fürs Klettern ab: Schultern, Brustwirbelsäule, Unterarme und Finger, Hüfte für hohe Tritte und Frosch-Positionen.',
    restSec: 5,
    items: [
      it('arm-circles', 60),
      it('dislocates', 60),
      it('cat-cow', 60),
      it('thread-needle', 45),
      it('childs-lat', 60),
      it('doorway-pec', 45),
      it('forearm-flex', 60),
      it('forearm-ext', 45),
      it('tendon-glides', 60),
      it('hip-flexor', 45),
      it('worlds-greatest', 45),
      it('ninety-ninety', 60),
      it('frog', 75),
      it('pigeon', 45),
      it('deep-squat', 60),
      it('pancake', 60),
    ],
  },
  {
    id: 'warmup-8',
    name: 'Aufwärmen vor dem Klettern (8 min)',
    kind: 'mobility',
    note: 'Kurz und aktiv, vor Bouldern, Board oder Hangboard.',
    restSec: 5,
    items: [it('arm-circles', 45), it('shoulder-cars', 30), it('cat-cow', 45), it('tendon-glides', 60), it('forearm-flex', 40), it('forearm-ext', 30), it('worlds-greatest', 30), it('deep-squat', 45)],
  },
  {
    id: 'warmup-finger',
    name: 'Aufwärmen Fingerkraft (9 min)',
    kind: 'mobility',
    note: 'Vor jedem Finger- oder Hangboard-Training: Schultern, Rumpf und Fingersehnen. Danach folgt das stufenweise Aufwärmen am Gerät.',
    restSec: 5,
    items: [it('arm-circles', 45), it('dislocates', 45), it('shoulder-cars', 30), it('cat-cow', 30), it('wire-ring-roll', 30), it('grip-ring', 30), it('tendon-glides', 90), it('finger-curls-single', 60)],
  },
  {
    id: 'hips-12',
    name: 'Hüfte & Beine (12 min)',
    kind: 'stretch',
    note: 'Für hohe Tritte, Frosch und Drop-Knee. Schont das Knie: alles ohne Ziehen im Gelenk.',
    restSec: 5,
    items: [it('hip-flexor', 45), it('ninety-ninety', 60), it('frog', 75), it('pigeon', 60), it('pancake', 60), it('hamstring', 40), it('quad-stretch', 40), it('deep-squat', 60)],
  },
  {
    id: 'shoulders-10',
    name: 'Schultern & Oberkörper (10 min)',
    kind: 'mobility',
    note: 'Ausgleich zur Zugbelastung: Brust öffnen, Brustwirbelsäule drehen, Lat lang machen.',
    restSec: 5,
    items: [it('dislocates', 60), it('shoulder-cars', 30), it('open-book', 45), it('thread-needle', 40), it('doorway-pec', 45), it('childs-lat', 60), it('cobra', 45)],
  },
  {
    id: 'cooldown-10',
    name: 'Abend-Dehnen nach dem Klettern (10 min)',
    kind: 'stretch',
    note: 'Ruhig halten und atmen, nicht federn.',
    restSec: 5,
    items: [it('forearm-flex', 60), it('forearm-ext', 45), it('doorway-pec', 45), it('childs-lat', 60), it('hip-flexor', 40), it('pigeon', 45), it('quad-stretch', 30)],
  },
]

const CORE_ORDER = ['jackknife', 'side-plank-r', 'side-plank-l', 'l-sit', 'core-pushup', 'toes-to-bar', 'swimmer', 'mountain-climber', 'plank', 'row-crunch']

// Reise-Variante: hängender L-Sitz und Toes to Bar durch Bodenübungen ersetzt
const CORE_TRAVEL = CORE_ORDER.map((ex) => (ex === 'l-sit' ? 'l-sit-floor' : ex === 'toes-to-bar' ? 'reverse-crunch' : ex))

export const CORE_ROUTINES: TimedRoutine[] = [
  { id: 'rumpf-short', name: 'Rumpf Short', kind: 'core', note: '10 Übungen, je 35 s Belastung und 15 s Pause.', restSec: 15, items: CORE_ORDER.map((ex) => ({ ex, sec: 35 })) },
  { id: 'rumpf-extreme', name: 'Rumpf Extreme', kind: 'core', note: '10 Übungen, je 45 s Belastung und 15 s Pause.', restSec: 15, items: CORE_ORDER.map((ex) => ({ ex, sec: 45 })) },
  { id: 'rumpf-reise', name: 'Rumpf Reise', kind: 'core', note: 'Ohne Klimmzugstange: 10 Übungen, je 35 s Belastung und 15 s Pause. L-Sitz im Stütz und Reverse Crunch statt der Stangen-Übungen.', restSec: 15, items: CORE_TRAVEL.map((ex) => ({ ex, sec: 35 })) },
]

// ---------- Timer-Schritte ----------

export interface TimerStep {
  kind: 'prep' | 'work' | 'rest' | 'side'
  sec: number
  item?: number // Index in items
  side?: 'R' | 'L'
}

export function routineSteps(r: TimedRoutine, prepSec = 10): TimerStep[] {
  const steps: TimerStep[] = [{ kind: 'prep', sec: prepSec, item: 0 }]
  r.items.forEach((x, i) => {
    const def = exDef(x.ex)
    if (def?.perSide ?? x.perSide) {
      steps.push({ kind: 'work', sec: x.sec, item: i, side: 'R' }, { kind: 'side', sec: r.sideSec ?? 5, item: i }, { kind: 'work', sec: x.sec, item: i, side: 'L' })
    } else steps.push({ kind: 'work', sec: x.sec, item: i })
    if (i < r.items.length - 1 && r.restSec) steps.push({ kind: 'rest', sec: r.restSec, item: i + 1 })
  })
  return steps
}

export const routineSec = (r: TimedRoutine) => routineSteps(r, 0).reduce((a, s) => a + s.sec, 0)

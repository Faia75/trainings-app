// Übungsbibliothek mit Skizze, Hinweis und passendem Strava-Übungstyp (für den Upload mit Muskelkarte).
import type { Beat } from './types'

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
  rhythm?: Beat[] // üblicher Takt einer Wiederholung
  hold?: boolean // Halteübung: Sätze zählen in Sekunden statt Wiederholungen
}

export const EX_CAT_LABEL: Record<ExCat, string> = {
  mobility: 'Mobilität',
  stretch: 'Dehnen',
  strength: 'Kraft',
  core: 'Rumpf',
  knee: 'Knie & Hüfte',
  ankle: 'Sprunggelenk',
}

export const EXERCISES: ExDef[] = [
  // Mobilität (aktiv, Gelenke durch den Bewegungsumfang)
  { id: 'arm-circles', name: 'Armkreisen', cat: 'mobility', strava: 'ARM_CIRCLES', cue: 'Grosse, langsame Kreise vorwärts und rückwärts.', sec: 60 },
  { id: 'shoulder-cars', name: 'Schulter-CARs', cat: 'mobility', strava: 'ARM_CIRCLES', cue: 'Arm gestreckt, grösstmöglicher Kreis, Rumpf bleibt ruhig.', perSide: true, sec: 30 },
  { id: 'dislocates', name: 'Band-Durchzüge', cat: 'mobility', strava: 'STRETCH', cue: 'Band breit fassen, gestreckt von vorn über den Kopf bis hinter den Rücken und zurück.', sec: 60 },
  { id: 'cat-cow', name: 'Katze-Kuh', cat: 'mobility', strava: 'CAT_COW', cue: 'Im Vierfüssler Rücken rund machen, dann ins Hohlkreuz. Mit dem Atem.', sec: 60 },
  { id: 'thread-needle', name: 'Thread the Needle', cat: 'mobility', strava: 'THREAD_THE_NEEDLE_STRETCH', cue: 'Arm unter dem Körper durchfädeln, Schulter zum Boden, dann weit aufdrehen.', perSide: true, sec: 45 },
  { id: 'open-book', name: 'Brustwirbel-Rotation (Open Book)', cat: 'mobility', strava: 'THORACIC_ROTATION', cue: 'Seitenlage, Knie 90°. Oberen Arm aufdrehen, Blick folgt der Hand.', perSide: true, sec: 45 },
  { id: 'worlds-greatest', name: "World's Greatest Stretch", cat: 'mobility', strava: 'WORLDS_GREATEST_STRETCH', cue: 'Tiefer Ausfallschritt, Ellbogen zum Fuss, dann Arm zur Decke drehen.', perSide: true, sec: 45 },
  { id: 'ninety-ninety', name: '90/90 Hüfte', cat: 'mobility', strava: 'NINETY_NINETY_HIP_ROLLS', cue: 'Beide Knie 90°, Füsse angezogen, aufrecht. Langsam die Seite wechseln. Bei Druck im Knie erhöht sitzen.', sec: 60 },
  { id: 'deep-squat', name: 'Tiefe Hocke', cat: 'mobility', strava: 'STRETCH', cue: 'Fersen am Boden, Ellbogen drücken Knie nach aussen, Brust hoch.', sec: 60 },
  { id: 'wire-ring-roll', name: 'Drahtring über die Finger rollen', cat: 'mobility', strava: 'STRETCH', cue: 'Federring über jeden Finger einzeln auf und ab rollen, bis der Finger warm und gut durchblutet ist. Daumen bis kleiner Finger.', perSide: true, sec: 30 },
  { id: 'grip-ring', name: 'Ring drücken (Kunststoffring)', cat: 'mobility', strava: 'STRETCH', cue: 'Weichen Ring in einer Hand rhythmisch zusammendrücken und ganz locker lassen, ca. 1× pro Sekunde, nur mittlere Kraft.', perSide: true, sec: 30 },
  { id: 'tendon-glides', name: 'Finger-Sehnengleiten', cat: 'mobility', strava: 'STRETCH', cue: 'Gestreckt → Haken (Mittel- und Endgelenke beugen) → gestreckt → Faust, je 2 s. Gut vor dem Hangboard.', sec: 60 },
  { id: 'finger-curls-single', name: 'Finger Curls einzeln an der Leiste', cat: 'mobility', strava: 'STRETCH', cue: 'Fingerspitze an der Kante, Finger krümmen und so die Hand hochziehen, langsam wieder strecken. Nachbarfinger locker mitbeugen. Jeder Finger einzeln 5×.', perSide: true, sec: 60 },
  { id: 'wrist-circles', name: 'Handgelenkkreise', cat: 'mobility', strava: 'STRETCH', cue: 'Unterarme ruhig, Handgelenke langsam kreisen, dann die Hände ganz öffnen und locker schliessen.', sec: 60 },
  { id: 'blackroll-quad', name: 'Blackroll Oberschenkel', cat: 'mobility', strava: 'STRETCH', cue: 'Unterarmstütz, Rolle unter dem Oberschenkel. Langsam von der Hüfte bis eine Handbreit über dem Knie rollen.', sec: 300 },
  { id: 'hip-circles', name: 'Hüft-CARs im Stand', cat: 'mobility', strava: 'STANDING_HIP_CIRCLES', cue: 'Knie vorn hochziehen, weit nach aussen öffnen und hinten herum absenken. Becken und Rumpf bleiben ruhig.', perSide: true, sec: 45 },
  { id: 'wall-slide', name: 'Wandgleiten', cat: 'mobility', strava: 'WALL_SLIDE', cue: 'Unterarme an der Wand hochschieben, oben 2 s leicht abheben. Rippen unten, Nacken lang.', sec: 40 },
  { id: 'roller-extension', name: 'Brustwirbel-Streckung auf der Rolle', cat: 'mobility', strava: 'STRETCH', cue: 'Rolle quer unter den Schulterblättern, Hände stützen den Kopf. Langsam nach hinten strecken, Gesäss bleibt unten.', sec: 60 },
  { id: 'hip-ir', name: 'Hüft-Innenrotation sitzend', cat: 'mobility', strava: 'PRONE_HIP_INTERNAL_ROTATION', cue: 'Auf dem Stuhl, Knie bleibt am Ort. Fuss nach aussen heben, 5 s halten, langsam zurück.', perSide: true, sec: 40 },
  { id: 'wall-foot-raise', name: 'Fussheben seitlich an der Wand', cat: 'mobility', strava: 'STANDING_HIP_ABDUCTION', cue: 'Nah vor der Wand, Knie nach aussen. Fuss ohne Hilfe der Hände so hoch wie möglich heben, 5 s halten.', perSide: true, sec: 40 },
  { id: 'front-leg-raise', name: 'Gestrecktes Beinheben im Stand', cat: 'mobility', strava: 'LEG_RAISE_GENERIC', cue: 'Bein gestreckt nach vorn heben, 5 s halten, langsam senken. Rücken lang, Standbein ruhig.', perSide: true, sec: 40 },
  { id: 'straddle-lift', name: 'Grätschheben im Sitzen', cat: 'mobility', strava: 'LEG_RAISE_GENERIC', cue: 'Weite Grätsche, Hände vor dir am Boden. Beide Beine gestreckt abheben, kurz halten, langsam senken.', sec: 40 },
  { id: 'pancake-gm', name: 'Pancake Good Mornings', cat: 'mobility', strava: 'GOOD_MORNING', cue: 'Weite Grätsche, leichtes Gewicht vor der Brust. In 3 s mit langem Rücken nach vorn kippen, 1 s halten, aufrichten.', sec: 60 },
  // Dehnen (passiv, halten)
  { id: 'childs-lat', name: 'Kindhaltung mit Lat-Dehnung', cat: 'stretch', strava: 'CHILDS_POSE_LAT_STRETCH', cue: 'Gesäss zu den Fersen, Arme weit vor, Hände zur Seite wandern.', sec: 60 },
  { id: 'doorway-pec', name: 'Brustdehnung am Türrahmen', cat: 'stretch', strava: 'WALL_CHEST_STRETCH', cue: 'Unterarm am Rahmen, Schulterhöhe, Brustkorb sanft von der Hand wegdrehen.', perSide: true, sec: 45 },
  { id: 'forearm-flex', name: 'Unterarm-Beuger dehnen', cat: 'stretch', strava: 'STRETCH', cue: 'Handflächen auf den Boden, Finger zu dir, sanft zurücklehnen.', sec: 60 },
  { id: 'forearm-ext', name: 'Unterarm-Strecker dehnen', cat: 'stretch', strava: 'STRETCH', cue: 'Handrücken auf den Boden, Finger zu dir, sanft zurücklehnen.', sec: 45 },
  { id: 'hip-flexor', name: 'Hüftbeuger kniend', cat: 'stretch', strava: 'KNEELING_HIP_FLEXOR_STRETCH', cue: 'Becken aufrichten, Gesäss anspannen, Hüfte nach vorn schieben. Arm der hinteren Beinseite hoch.', perSide: true, sec: 45 },
  { id: 'frog', name: 'Frosch', cat: 'stretch', strava: 'STRETCH', cue: 'Knie weit auseinander, Unterschenkel parallel, Hüfte langsam nach hinten.', sec: 75 },
  { id: 'pigeon', name: 'Taube', cat: 'stretch', strava: 'PIGEON_POSE', cue: 'Vorderes Schienbein quer, hinteres Bein lang. Becken gerade.', perSide: true, sec: 45 },
  { id: 'figure-four', name: 'Figur 4 in Rückenlage', cat: 'stretch', strava: 'STRETCH', cue: 'Rückenlage, Knöchel auf das andere Knie legen, Oberschenkel zu dir ziehen. Knieschonende Alternative zur Taube.', perSide: true, sec: 45 },
  { id: 'pancake', name: 'Pancake (Grätsche)', cat: 'stretch', strava: 'STRETCH', cue: 'Beine weit, Rücken lang aus der Hüfte nach vorn kippen.', sec: 60 },
  { id: 'hamstring', name: 'Beinrückseite', cat: 'stretch', strava: 'STANDING_HAMSTRING_STRETCH', cue: 'Ferse vorn, Bein gestreckt, aus der Hüfte vorbeugen, Rücken gerade.', perSide: true, sec: 45 },
  { id: 'quad-stretch', name: 'Oberschenkel vorne', cat: 'stretch', strava: 'STANDING_QUAD_STRETCH', cue: 'Ferse zum Gesäss, Knie zeigen nach unten, Becken aufrichten.', perSide: true, sec: 45 },
  { id: 'calf', name: 'Waden', cat: 'stretch', strava: 'TOES_AGAINST_WALL_CALF_STRETCH', cue: 'Hinteres Bein gestreckt, Ferse am Boden.', perSide: true, sec: 30 },
  { id: 'hip-flexor-edge', name: 'Hüftbeuger an der Bettkante', cat: 'stretch', strava: 'KNEELING_HIP_FLEXOR_STRETCH', cue: 'Rückenlage an der Kante, ein Knie zur Brust ziehen, das andere Bein locker hängen lassen. Lendenwirbelsäule bleibt aufliegend.', perSide: true, sec: 90 },
  { id: 'doorway-hamstring', name: 'Beinrückseite im Türrahmen', cat: 'stretch', strava: 'LYING_HAMSTRING_STRETCH', cue: 'Rückenlage, ein Bein am Rahmen, das andere durch die Tür. 10 s Ferse andrücken, lösen, näher rutschen.', perSide: true, sec: 90 },
  { id: 'chair-lat', name: 'Lat-Dehnung am Stuhl', cat: 'stretch', strava: 'LAT_STRETCH', cue: 'Kniend, Ellbogen auf der Sitzfläche, Hüfte über den Knien. Brust zwischen den Armen sinken lassen.', sec: 60 },
  { id: 'knee-to-wall', name: 'Knie zur Wand', cat: 'stretch', strava: 'SOLEUS_STRETCH', cue: 'Schrittstellung vor der Wand. Knie über die mittleren Zehen zur Wand schieben, Ferse bleibt am Boden.', perSide: true, sec: 60 },
  // Vorübungen Frosch & Pancake
  { id: 'adductor-rock', name: 'Adduktoren-Rock-back', cat: 'mobility', strava: 'STRETCH', cue: 'Vierfüssler, ein Bein gestreckt zur Seite, Fuss flach. Mit langem Rücken das Gesäss Richtung Ferse schaukeln, langsam.', perSide: true, sec: 40 },
  { id: 'cossack', name: 'Cossack Squat', cat: 'mobility', strava: 'STRETCH', cue: 'Tief auf ein Bein, das andere gestreckt, Fussspitze oben. Fersen am Boden, nur so tief wie das Knie schmerzfrei ist. Anfangs mit Hand am Boden.', perSide: true, sec: 40 },
  { id: 'frog-rock', name: 'Frosch-Schaukeln', cat: 'mobility', strava: 'STRETCH', cue: 'Aus der Froschposition langsam vor und zurück schaukeln, hinten 2–3 s bleiben. Polster unter die Knie.', sec: 60 },
  { id: 'butterfly', name: 'Schmetterling', cat: 'stretch', strava: 'STRETCH', cue: 'Fusssohlen zusammen, Rücken lang. 5 s Knie gegen die Ellbogen drücken, lösen, tiefer sinken.', sec: 60 },
  { id: 'half-frog', name: 'Halber Frosch', cat: 'stretch', strava: 'STRETCH', cue: 'Bauchlage, ein Knie seitlich auf Hüfthöhe anwinkeln, Becken flach. Knieschonende Vorstufe zum Frosch.', perSide: true, sec: 45 },
  { id: 'wall-frog', name: 'Wand-Frosch', cat: 'stretch', strava: 'STRETCH', cue: 'Rückenlage, Gesäss an der Wand, Fusssohlen flach an der Wand, Knie 90°. Knie passiv nach aussen sinken lassen, Füsse bleiben hüftbreit.', sec: 90 },
  { id: 'straddle-fold-flat', name: 'Stehende Grätsche', cat: 'stretch', strava: 'STRETCH', cue: 'Beine breit, Rücken gerade und lang, aus der Hüfte nach vorn kippen. Gehalten: mit jedem Ausatmen etwas tiefer. Bewegt: langsam vor und wieder auf.', sec: 60 },
  { id: 'wall-straddle', name: 'Wand-Grätsche', cat: 'stretch', strava: 'STRETCH', cue: 'Rückenlage, Gesäss an der Wand, Beine als V passiv nach aussen sinken lassen.', sec: 90 },
  { id: 'cobra', name: 'Kobra', cat: 'stretch', strava: 'STRETCH', cue: 'Bauchlage, Hände unter den Schultern, Brust heben, Becken bleibt unten.', sec: 45 },
  // Kraft
  { id: 'weighted-pullup', name: 'Klimmzug mit Gewicht', cat: 'strength', strava: 'PULL_UP_GENERIC', cue: 'Aktive Schultern, Kinn über die Stange, kontrolliert ablassen.', sets: 4, reps: 5 },
  { id: 'bench', name: 'Bankdrücken', cat: 'strength', strava: 'BARBELL_BENCH_PRESS', cue: 'Schulterblätter zusammen, Stange zur unteren Brust, Füsse fest.', sets: 4, reps: 6 },
  { id: 'deadlift', name: 'Kreuzheben', cat: 'strength', strava: 'BARBELL_DEADLIFT', cue: 'Stange nah am Bein, Rücken neutral, aus Hüfte und Beinen hochdrücken.', sets: 3, reps: 5 },
  { id: 'squat', name: 'Kniebeuge (Langhantel)', cat: 'strength', strava: 'BARBELL_BACK_SQUAT', cue: 'Knie folgen den Zehen, Brust hoch, so tief wie schmerzfrei. Ziel: parallel.', sets: 4, reps: 6 },
  { id: 'belt-squat', name: 'Kniebeuge Maschine (Gurt)', cat: 'strength', strava: 'BELT_SQUAT', cue: 'Gurt an der Hüfte zieht nach unten, Rücken ohne Last. Kontrolliert tief.', sets: 3, reps: 8 },
  { id: 'db-row', name: 'Einarmiges Rudern', cat: 'strength', strava: 'DUMBBELL_ROW', cue: 'Rücken flach, Ellbogen nah am Körper zur Hüfte ziehen.', perSide: true, sets: 3, reps: 10 },
  { id: 'side-er', name: 'Schulter-Aussenrotation Seitenlage', cat: 'strength', strava: 'FORTY_FIVE_DEGREE_CABLE_EXTERNAL_ROTATION', cue: 'Ellbogen 90° an der Seite (Tuch darunter), Unterarm langsam nach oben drehen.', perSide: true, sets: 3, reps: 15 },
  { id: 'ohp', name: 'Schulterdrücken sitzend (Langhantel)', cat: 'strength', strava: 'SEATED_BARBELL_PRESS', cue: 'Lehne fast senkrecht, Füsse fest am Boden. Stange nah am Gesicht vorbei über den Kopf drücken, kein Hohlkreuz.', sets: 3, reps: 8 },
  { id: 'dips', name: 'Dips', cat: 'strength', strava: 'BODY_WEIGHT_DIP', cue: 'Schultern tief halten, bis Oberarm parallel, dann hochdrücken.', sets: 3, reps: 8 },
  { id: 'pushup', name: 'Liegestütz', cat: 'strength', strava: 'PUSH_UP_GENERIC', cue: 'Körper als Brett, Ellbogen ca. 45° zum Körper.', sets: 3, reps: 15 },
  { id: 'bss', name: 'Bulgarian Split Squat', cat: 'strength', strava: 'DUMBBELL_BULGARIAN_SPLIT_SQUATS', cue: 'Hinterer Fuss auf der Bank, vorderes Knie stabil über dem Fuss.', perSide: true, sets: 3, reps: 8 },
  { id: 'reverse-wrist', name: 'Reverse Wrist Curl', cat: 'strength', strava: 'DUMBBELL_REVERSE_WRIST_CURL', cue: 'Unterarm auf dem Oberschenkel, Handrücken oben. Nur das Handgelenk langsam heben und senken.', sets: 3, reps: 15 },
  { id: 'wrist-curl-ecc', name: 'Handgelenkbeuger exzentrisch', cat: 'strength', strava: 'DUMBBELL_WRIST_CURL', cue: 'Unterarm auf dem Oberschenkel, Handfläche oben. Mit der freien Hand hochhelfen, in 3 s allein absenken.', perSide: true, sets: 3, reps: 12 },
  { id: 'hammer-rotation', name: 'Unterarmdrehung mit Hammer', cat: 'strength', strava: 'DUMBBELL_WRIST_CURL', cue: 'Ellbogen 90°, Unterarm abgelegt. Hammer am Stielende halten und langsam von einer Seite zur anderen drehen.', perSide: true, sets: 3, reps: 10 },
  { id: 'rdl', name: 'Rumänisches Kreuzheben', cat: 'strength', strava: 'ROMANIAN_DEADLIFTS', cue: 'Knie leicht gebeugt, Gesäss weit nach hinten, Rücken lang. Stange nah am Bein bis unter das Knie.', sets: 3, reps: 8 },
  { id: 'scap-pullup', name: 'Schulterblatt-Klimmzug', cat: 'strength', strava: 'SCAPULAR_RETRACTION', cue: 'Im Hang mit gestreckten Armen nur die Schulterblätter nach unten ziehen, 1 s halten.', sets: 3, reps: 8 },
  { id: 'ytw', name: 'Y-T-W in Bauchlage', cat: 'strength', strava: 'FLOOR_Y_RAISE', cue: 'Bauchlage, Daumen zur Decke. Arme nacheinander als Y, T und W anheben, je 2 s halten.', sets: 3, reps: 6 },
  { id: 'pushup-plus', name: 'Liegestütz Plus', cat: 'strength', strava: 'PUSH_UP_GENERIC', cue: 'Hoher Stütz, Arme bleiben gestreckt. Boden wegdrücken, bis die Schulterblätter auseinandergehen, dann langsam sinken lassen.', sets: 3, reps: 12 },
  { id: 'db-press-single', name: 'Einarmiges Schulterdrücken im Stand', cat: 'strength', strava: 'STANDING_SINGLE_ARM_SHOULDER_PRESS', cue: 'Gesäss und Bauch fest. Kurzhantel von der Schulter senkrecht hochdrücken, Oberkörper bleibt gerade.', perSide: true, sets: 3, reps: 8 },
  { id: 'single-leg-rdl', name: 'Einbeiniges Kreuzheben', cat: 'strength', strava: 'SINGLE_LEG_DUMBBELL_ROMANIAN_DEADLIFTS', cue: 'Standbein leicht gebeugt, freies Bein lang nach hinten. In 3 s aus der Hüfte kippen, Becken bleibt gerade.', perSide: true, sets: 3, reps: 8 },
  { id: 'med-ball-throw', name: 'Medizinballstoss', cat: 'strength', strava: 'MEDICINE_BALL_OVERHEAD_THROWS', cue: 'Ball vor der Brust, Füsse fest am Boden. Mit beiden Armen explosiv schräg nach oben stossen, rund 45°.', sets: 4, reps: 4 },
  { id: 'explosive-pushup', name: 'Explosive Liegestütze', cat: 'strength', strava: 'PUSH_UP_GENERIC', cue: 'Hände auf einer stabilen Bank. Zügig absenken, so schnell wie möglich abdrücken, bis die Hände kurz abheben. Weich landen.', sets: 4, reps: 4 },
  // Rumpf
  { id: 'jackknife', name: 'Klappmesser', cat: 'core', strava: 'V_UP', cue: 'Arme und Beine gestreckt zusammenführen. Beim Ablassen den unteren Rücken in den Boden drücken.' },
  { id: 'side-plank-r', name: 'Seitstütz rechts', cat: 'core', hold: true, strava: 'SIDE_PLANK', sketch: 'side-plank', cue: 'Auf dem rechten Unterarm, Körper gerade, Hüfte hoch.' },
  { id: 'side-plank-l', name: 'Seitstütz links', cat: 'core', hold: true, strava: 'SIDE_PLANK', sketch: 'side-plank', mirror: true, cue: 'Auf dem linken Unterarm, Körper gerade, Hüfte hoch.' },
  { id: 'l-sit', name: 'L-Sitz hängend', cat: 'core', hold: true, strava: 'HANGING_LEG_RAISE', cue: 'An der Stange hängen, Schultern aktiv, Beine gestreckt waagrecht halten. Leichter: Knie anwinkeln.' },
  { id: 'core-pushup', name: 'Liegestütz', cat: 'core', strava: 'PUSH_UP_GENERIC', sketch: 'pushup', cue: 'Körper als Brett, sauber und zügig.' },
  { id: 'toes-to-bar', name: 'Toes to Bar', cat: 'core', strava: 'TOES_TO_BAR', cue: 'Ohne Schwung, Füsse zur Stange, kontrolliert ablassen.' },
  { id: 'swimmer', name: 'Schwimmer', cat: 'core', strava: 'SUPERMAN', cue: 'Bauchlage, Arme und Beine gegengleich flattern, Blick zum Boden.' },
  { id: 'mountain-climber', name: 'Mountain Climber', cat: 'core', strava: 'MOUNTAIN_CLIMBER', cue: 'Stütz, Knie abwechselnd zügig zur Brust, Hüfte tief.' },
  { id: 'plank', name: 'Unterarmstütz (Plank)', cat: 'core', hold: true, strava: 'PLANK_GENERIC', cue: 'Ellbogen unter den Schultern, Bauch und Gesäss fest.' },
  { id: 'plank-march', name: 'Unterarmstütz mit Fussheben', cat: 'core', hold: true, strava: 'PLANK_GENERIC', cue: 'Füsse im Sekundentakt abwechselnd anheben, Bein gestreckt. Becken bleibt ruhig und waagrecht.' },
  // Ersatz ohne Klimmzugstange (Reise)
  { id: 'l-sit-floor', name: 'L-Sitz im Stütz', cat: 'core', hold: true, strava: 'V_UP', cue: 'Hände neben der Hüfte auf Boden, zwei Stühlen oder Parallettes, Schultern runterdrücken, Beine gestreckt anheben. Leichter: ein Bein oder beide Knie angezogen (Tuck).' },
  { id: 'reverse-crunch', name: 'Reverse Crunch', cat: 'core', strava: 'REVERSE_CRUNCH', cue: 'Rückenlage, hinter dem Kopf an etwas Festem halten (Bettkante, Hantel). Becken einrollen, Knie Richtung Kopf, langsam absenken. Schwerer: Beine gestreckt oder Dragon-Flag-Negatives.' },
  { id: 'row-crunch', name: 'Sitzendes Rudern (Rumpf)', cat: 'core', strava: 'SIT_UP_GENERIC', cue: 'Sitzend zurückgelehnt, Knie anziehen und strecken, Füsse in der Luft.' },
  // Knie
  { id: 'step-down', name: 'Lateral Step-down', cat: 'knee', strava: 'STEP_DOWN', cue: 'Seitlich auf der Stufe, freies Bein daneben. Langsam (3 s) absenken, Knie über 2./3. Zeh, Becken gerade.', perSide: true, sets: 3, reps: 15, rhythm: [{ text: 'runter', sec: 3 }, { text: 'hoch', sec: 1 }] },
  { id: 'reverse-nordic', name: 'Reverse Nordics', cat: 'knee', strava: 'SISSY_SQUAT', cue: 'Kniend, Körper gerade in 3 bis 4 s nach hinten lehnen, nur so weit wie schmerzfrei.', sets: 3, reps: 6, rhythm: [{ text: 'zurücklehnen', sec: 3 }, { text: 'hochkommen', sec: 2 }] },
  { id: 'wall-sit', name: 'Wandsitz', cat: 'knee', hold: true, strava: 'WALL_SIT', cue: 'Rücken an der Wand, Knie höchstens 90°, Fersen belastet. 30 bis 45 s ruhig halten. Mit Band in der Kniekehle: Spanish Squat.', sets: 4, sec: 40 },
  { id: 'wall-sit-extension', name: 'Wall Sit Extensions', cat: 'knee', strava: 'WALL_SIT', cue: 'Im Wandsitz ein Bein langsam strecken, 1 s halten, absetzen. Becken und Rücken bleiben ruhig an der Wand.', perSide: true, sets: 3, reps: 8, rhythm: [{ text: 'strecken', sec: 2 }, { text: 'halten', sec: 1 }, { text: 'absetzen', sec: 2 }] },
  { id: 'short-step-lunge', name: 'Short-Step Lunges', cat: 'knee', strava: 'STATIC_LUNGE', cue: 'Kurze Schrittstellung, Oberkörper aufrecht. In 3 s senken, vorderes Knie wandert über die Zehen, Ferse bleibt unten.', perSide: true, sets: 3, reps: 8, rhythm: [{ text: 'runter', sec: 3 }, { text: 'hoch', sec: 1 }] },
  { id: 'assisted-sissy-squat', name: 'Assisted Sissy Squats', cat: 'knee', strava: 'SISSY_SQUAT', cue: 'Frontal zur Wand, beide Hände an der Wand. Fersen heben, Knie nach vorn, zurücklehnen, Hüfte gestreckt. Nur so tief wie schmerzfrei.', sets: 3, reps: 6, rhythm: [{ text: 'runter', sec: 3 }, { text: 'hoch', sec: 2 }] },
  { id: 'single-leg-bear-squat', name: 'Single-Leg Bear Squats', cat: 'knee', strava: 'BEAR_CRAWL', cue: 'Vierfüssler, ein Fuss in der Kniekehle des anderen Beins. Standknie schwebt knapp über dem Boden, dann Bein fast strecken.', perSide: true, sets: 3, reps: 8, rhythm: [{ text: 'runter', sec: 3 }, { text: 'hoch', sec: 1 }] },
  { id: 'hip-abduction', name: 'Seitliches Beinheben', cat: 'knee', strava: 'ABDUCTOR_SIDE_LEG_RAISE', cue: 'Seitenlage, oberes Bein gestreckt und leicht nach hinten. Ferse führt, langsam heben und senken.', perSide: true, sets: 3, reps: 15 },
  { id: 'copenhagen', name: 'Copenhagen Plank', cat: 'knee', hold: true, strava: 'SL_COPENHAGEN_PLANK', cue: 'Seitstütz, oberes Bein auf der Bank. Hüfte heben, 10 bis 20 s halten. Leichter: Knie statt Fuss auflegen.', perSide: true, sets: 3, sec: 20 },
  // Sprunggelenk
  { id: 'ankle-band-mob', name: 'Band-Mobilisation Sprunggelenk', cat: 'ankle', strava: 'STRETCH', cue: 'Band vorne in die Beugefalte, unterhalb der Knöchel, zieht nach hinten. Ausfallschritt, hinteres Bein lang. Knie über die Zehen nach vorn schieben, Ferse bleibt am Boden, 2 s halten.', perSide: true, sets: 3, reps: 10 },
  { id: 'tib-raise', name: 'Tibialis Raises an der Wand', cat: 'ankle', strava: 'TIBIALIS_RAISE', cue: 'Rücken an der Wand, Beine gestreckt, Fersen vor der Wand. Fussspitzen hochziehen, abwechselnd Zehen gestreckt und eingezogen.', sets: 3, reps: 20 },
  { id: 'single-leg-stand', name: 'Einbeinstand', cat: 'ankle', hold: true, strava: 'STRETCH', cue: 'Standbein gestreckt, anderer Fuss an der Kniekehle, Hände hinter dem Rücken. Nach 10 s Augen zu, nach 20 s Kopf in den Nacken.', perSide: true, sets: 2, sec: 60 },
  { id: 'calf-raise', name: 'Wadenheben', cat: 'ankle', strava: 'STANDING_CALF_RAISE', cue: 'Ballen auf der Stufe, Knie gestreckt. Hoch auf die Zehen, 1 s halten, in 3 s tief ablassen.', sets: 3, reps: 15 },
  { id: 'soleus-raise', name: 'Wadenheben sitzend (Soleus)', cat: 'ankle', strava: 'SEATED_CALF_RAISE', cue: 'Sitzend, Knie 90°, Gewicht auf dem Oberschenkel. Fersen hoch, kurz halten, langsam senken.', sets: 3, reps: 15 },
]

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]))
// Zusammengelegte Übungen: alte Einträge und eigene Routinen finden so weiterhin ihre Übung.
const MERGED: Record<string, string> = { 'standing-pancake': 'straddle-fold-flat' }
export const exDef = (id: string) => BY_ID.get(MERGED[id] ?? id)

const ALIASES: [RegExp, string][] = [
  [/einbein.*kreuzheb|(single.?leg|einbein).*(\brdl\b|deadlift)/i, 'single-leg-rdl'],
  [/einarm.*schulterdr|(single|one).?arm.*(shoulder|overhead).?press/i, 'db-press-single'],
  [/medizinball.*(sto|wurf|werf)|med(icine)?.?ball.*(throw|push|pass)/i, 'med-ball-throw'],
  [/(f[üu]sse|fuss).*abwechselnd.*(heb|anheb)|plank.?(march|foot)/i, 'plank-march'],
  [/pancake.*(good|gewicht|rucksack)/i, 'pancake-gm'],
  [/hip.?cars|h[üu]ft.?(kreis|cars)/i, 'hip-circles'],
  [/h[üu]ft.*innenrot|innenrot.*(h[üu]ft|sitz)|hip.*internal/i, 'hip-ir'],
  [/fuss seitlich.*wand|foot.?raise/i, 'wall-foot-raise'],
  [/gestreckt nach vorne? heben|standing leg.?raise/i, 'front-leg-raise'],
  [/gr[äa]tsche.*abheb|straddle.?lift/i, 'straddle-lift'],
  [/h[üu]ftbeuger.*(bett|tisch)|thomas.?(stretch|dehn)/i, 'hip-flexor-edge'],
  [/lat.*stuhl|bench.?lat/i, 'chair-lat'],
  [/knee.?to.?wall/i, 'knee-to-wall'],
  [/wall.?slide/i, 'wall-slide'],
  [/(brustwirbel|\bbws\b).*(roll)|thoracic ext/i, 'roller-extension'],
  [/rum[äa]n|romanian|\brdl\b/i, 'rdl'],
  [/scap|schulterblatt.?klimm/i, 'scap-pullup'],
  [/wall.?sit.*exten/i, 'wall-sit-extension'],
  [/sissy/i, 'assisted-sissy-squat'],
  [/bear.?squat|b[äa]ren.?(squat|kniebeuge)/i, 'single-leg-bear-squat'],
  [/(short|kurz).*(lunge|ausfallschritt)/i, 'short-step-lunge'],
  [/wand.?sitz|wall.?sit|spanish/i, 'wall-sit'],
  [/copenhagen/i, 'copenhagen'],
  [/bulgar|split.?squat/i, 'bss'],
  [/push.?up.?plus/i, 'pushup-plus'],
  [/(explosiv|plyo|klatsch|clap).*(liegest|push.?up)/i, 'explosive-pushup'],
  [/soleus/i, 'soleus-raise'],
  [/einbein.?stand|auf einem bein stehen|(single|one).?leg.?(stand|balance)/i, 'single-leg-stand'],
  [/calf.?raise/i, 'calf-raise'],
  [/abdukt|hip.?abduct/i, 'hip-abduction'],
  [/hammer.*(dreh|rotat)|pronation|supination/i, 'hammer-rotation'],
  [/stehende.*(gr[äa]tsche|pancake)|stehender pancake/i, 'straddle-fold-flat'],
  [/^pancake\b/i, 'pancake'],
  [/^rudern$/i, 'row-crunch'],
  [/step.?down/i, 'step-down'],
  [/reverse.?nordic/i, 'reverse-nordic'],
  [/tib(ialis)?.?raise/i, 'tib-raise'],
  [/band.?mob|talar|dorsalext/i, 'ankle-band-mob'],
  [/klimmz|pull.?up/i, 'weighted-pullup'],
  [/schulterdr|(shoulder|overhead|military).?press|\bohp\b/i, 'ohp'],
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
  // Der längste passende Name gewinnt («Wand-Frosch» vor «Frosch»), und nur ganze Wörter zählen («Waden» nicht in «Wadenrollen»).
  const direct = EXERCISES.filter((e) => n.includes(e.name.toLowerCase()) && !/\p{L}/u.test(n[n.indexOf(e.name.toLowerCase()) + e.name.length] ?? '')).sort((x, y) => y.name.length - x.name.length)[0]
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
  side?: 'R' | 'L' // nur diese Seite (z.B. «Knie zur Wand links»), statt rechts und links
  sets?: number // Sätze (je Seite bei perSide), Standard 1
  note?: string // Hinweis aus dem Plan, statt des Standardtexts
  rhythm?: Beat[] // Takt innerhalb des Satzes
}

export interface TimedRoutine {
  id: string
  name: string
  kind: 'mobility' | 'stretch' | 'core'
  note?: string
  items: RoutineItem[]
  restSec: number // Pause / Wechselzeit zwischen den Übungen
  sideSec?: number // Seitenwechsel bei perSide (Standard: MOB_SIDE_SEC, Rumpf 5 s)
}

// Wechselzeiten bei Mobilität und Dehnen
export const MOB_REST_SEC = 30 // restSec der Routinen, deren Timer vor der nächsten Übung auf «Weiter» wartet
export const MOB_CHANGE_SEC = 60 // so viel zählt ein solcher Übungswechsel in der Dauer
const READY_SEC = 5 // nach «Weiter»: in Position gehen
export const MOB_SIDE_SEC = 10 // von rechts nach links, auch zwischen zwei Sätzen einer Übung je Seite
export const MOB_SET_SEC = 30 // zwischen zwei Sätzen ohne Seitenwechsel

const it = (ex: string, sec?: number): RoutineItem => ({ ex, sec: sec ?? exDef(ex)?.sec ?? 45 })

export const DEFAULT_ROUTINES: TimedRoutine[] = [
  {
    id: 'climb-20',
    name: 'Kletter-Mobility komplett (34 min)',
    kind: 'mobility',
    note: 'Deckt alles Wichtige fürs Klettern ab: Schultern, Brustwirbelsäule, Unterarme und Finger, Hüfte für hohe Tritte und Frosch-Positionen.',
    restSec: MOB_REST_SEC,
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
    name: 'Aufwärmen vor dem Klettern (13 min)',
    kind: 'mobility',
    note: 'Kurz und aktiv, vor Bouldern, Board oder Hangboard.',
    restSec: MOB_REST_SEC,
    items: [it('arm-circles', 45), it('shoulder-cars', 30), it('cat-cow', 45), it('tendon-glides', 60), it('wrist-circles', 60), it('worlds-greatest', 30), it('deep-squat', 45)],
  },
  {
    id: 'warmup-finger',
    name: 'Aufwärmen Fingerkraft (9 min)',
    kind: 'mobility',
    note: 'Vor jedem Finger- oder Hangboard-Training: Schultern, Rumpf und Fingersehnen. Danach folgt das stufenweise Aufwärmen am Gerät.',
    // gehört zum Fingertraining: kurze Wechsel
    restSec: 5,
    sideSec: 5,
    items: [it('arm-circles', 45), it('dislocates', 45), it('shoulder-cars', 30), it('cat-cow', 30), it('wire-ring-roll', 30), it('grip-ring', 30), it('tendon-glides', 90), it('finger-curls-single', 60)],
  },
  {
    id: 'hips-12',
    name: 'Hüfte & Beine (18 min)',
    kind: 'stretch',
    note: 'Für hohe Tritte, Frosch und Drop-Knee. Beugt und dreht die Knie stark: bei gereiztem Knie die knieschonende Routine nehmen.',
    restSec: MOB_REST_SEC,
    items: [it('hip-flexor', 45), it('ninety-ninety', 60), it('frog', 75), it('pigeon', 60), it('pancake', 60), it('hamstring', 40), it('quad-stretch', 40), it('deep-squat', 60)],
  },
  {
    id: 'hips-knee-8',
    name: 'Hüfte knieschonend (12 min)',
    kind: 'stretch',
    note: 'Hüfte und Adduktoren im Liegen, ohne Druck und Drehung im Knie. Zieht es innen am Knie, weniger weit gehen.',
    restSec: MOB_REST_SEC,
    items: [it('wall-frog', 90), it('half-frog', 45), it('figure-four', 45), it('wall-straddle', 90), it('hamstring', 40)],
  },
  {
    id: 'shoulders-10',
    name: 'Schultern & Oberkörper (15 min)',
    kind: 'mobility',
    note: 'Ausgleich zur Zugbelastung: Brust öffnen, Brustwirbelsäule drehen, Lat lang machen.',
    restSec: MOB_REST_SEC,
    items: [it('dislocates', 60), it('shoulder-cars', 30), it('open-book', 45), it('thread-needle', 40), it('doorway-pec', 45), it('childs-lat', 60), it('cobra', 45)],
  },
  {
    id: 'cooldown-10',
    name: 'Abend-Dehnen nach dem Klettern (15 min)',
    kind: 'stretch',
    note: 'Ruhig halten und atmen, nicht federn.',
    restSec: MOB_REST_SEC,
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
  kind: 'prep' | 'work' | 'rest' | 'side' | 'set' | 'wait' // wait: neue Übung ansehen, weiter erst auf Tippen (sec = Richtwert)
  sec: number
  item?: number // Index in items
  side?: 'R' | 'L'
  set?: number // Satz der Übung, ab 0
}

export const isPerSide = (x: RoutineItem) => !x.side && !!(exDef(x.ex)?.perSide ?? x.perSide)
/** Sätze, wie sie gespeichert werden: rechts und links zählen einzeln. */
export const totalSets = (x: RoutineItem) => (x.sets ?? 1) * (isPerSide(x) ? 2 : 1)

export const sideSecOf = (r: TimedRoutine) => r.sideSec ?? (r.kind === 'core' ? 5 : MOB_SIDE_SEC)

/** Mobilität und Dehnen: vor jeder neuen Übung auf «Weiter» warten. Rumpf und Finger-Aufwärmen haben kurze feste Pausen. */
export const waitsForTap = (r: TimedRoutine) => r.kind !== 'core' && r.restSec >= MOB_REST_SEC

export function routineSteps(r: TimedRoutine, prepSec = 10): TimerStep[] {
  const steps: TimerStep[] = [{ kind: 'prep', sec: prepSec, item: 0 }]
  r.items.forEach((x, i) => {
    const per = isPerSide(x)
    for (let set = 0; set < (x.sets ?? 1); set++) {
      if (set) steps.push(per ? { kind: 'side', sec: sideSecOf(r), item: i, set } : { kind: 'set', sec: r.kind === 'core' ? r.restSec : MOB_SET_SEC, item: i, set })
      if (per) steps.push({ kind: 'work', sec: x.sec, item: i, set, side: 'R' }, { kind: 'side', sec: sideSecOf(r), item: i, set }, { kind: 'work', sec: x.sec, item: i, set, side: 'L' })
      else steps.push({ kind: 'work', sec: x.sec, item: i, set, side: x.side })
    }
    const next = r.items[i + 1]
    // «… links» und gleich danach «… rechts»: nur ein Seitenwechsel
    if (next && x.side && next.side && next.side !== x.side && next.ex === x.ex) steps.push({ kind: 'side', sec: sideSecOf(r), item: i + 1, set: 0 })
    else if (next && waitsForTap(r)) steps.push({ kind: 'wait', sec: MOB_CHANGE_SEC - READY_SEC, item: i + 1, set: 0 }, { kind: 'prep', sec: READY_SEC, item: i + 1, set: 0 })
    else if (next && r.restSec) steps.push({ kind: 'rest', sec: r.restSec, item: i + 1, set: 0 })
  })
  return steps
}

export const routineSec = (r: TimedRoutine) => routineSteps(r, 0).reduce((a, s) => a + s.sec, 0)

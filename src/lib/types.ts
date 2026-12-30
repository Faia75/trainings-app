import type { GripDevice } from './devices'
import type { TimedRoutine } from './exercises'

// Datenmodell der Trainings-App.
// Das gleiche Schema ist im Daten-Repo (trainings-daten/README.md) dokumentiert,
// damit Pläne auch von aussen (z.B. von Claude) direkt eingetragen werden können.

export type Section = 'climbing' | 'endurance' | 'health'

export type ClimbType =
  | 'boulder' // Bouldern am Fels oder in der Halle
  | 'board' // Tension-, Kilter-, Moonboard
  | 'finger' // Hangboard / Tindeq / Fingerkraft
  | 'technique' // Technik-Drills
  | 'rope' // Seilklettern
  | 'strength' // Kraft / Antagonisten / Rumpf (zählt standardmässig zu Klettern, umstellbar auf Ausdauer)
  | 'campus' // Campusboard

export type HealthType =
  | 'mobility' // Mobilität
  | 'stretch' // Dehnen
  | 'prevention' // Verletzungsprävention
  | 'physio' // Physiotherapie
  | 'rehab' // Reha: Physio-Übungen für eine Verletzung, Blackroll

export type EnduranceType =
  | 'ride' // Rennrad / Velo
  | 'run' // Laufen
  | 'xcski' // Langlauf
  | 'skitour' // Skitour / Skihochtour
  | 'piste' // Skifahren auf der Piste
  | 'hike' // Wandern / Hochtour
  | 'other'

export type SessionType = ClimbType | EnduranceType | HealthType

export type Status = 'planned' | 'done' | 'skipped'
export type Intensity = 'easy' | 'moderate' | 'hard'

export type Steepness = 'slab' | 'vertical' | 'slight' | 'overhang'
export type ClimbResult = 'flash' | 'top' | 'project' | 'onsight' | 'redpoint' | 'blocks'

export interface Problem {
  grade: string // Fb/französisch, z.B. "7a" (bei Hallenfarbe optional: eigene Einschätzung)
  color?: string // Hallenfarbe, z.B. "rot" (siehe PALETTE)
  gym?: string // id der Halle (config.json gyms), deren Farbcode gilt; ohne = erste Halle (Elys)
  name?: string
  attempts?: number
  sent: boolean
  projectId?: string // gehört zu einem Projekt (config.json projects)
  highpoint?: string // Projekt: wie weit gekommen, z.B. "bis Zug 6"
  result?: ClimbResult
  blocks?: number // nur result 'blocks': wie oft ins Seil gesetzt (sent bleibt false)
  steepness?: Steepness
  rope?: 'lead' | 'toprope' // nur Seilklettern
  tags?: string[] // Stil: Crimp, Sloper, Dyno ...
  style?: string // freie Notiz
  at?: string // Uhrzeit des letzten Versuchs, HH:MM:SS
}

export interface Exercise {
  name: string
  sets?: number
  reps?: number
  durationSec?: number
  load?: string // z.B. "+10 kg", "Band rot"
  notes?: string
  done?: boolean
  code?: string // id aus der Übungsbibliothek (src/lib/exercises.ts), für Skizze
  stravaType?: string // Strava exercise_type für den Upload
  setsDetail?: { kg?: number; reps?: number; sec?: number }[] // einzelne Sätze (Krafttraining), sec bei Halteübungen
  warmup?: { kg?: number; reps?: number }[] // Aufwärmsätze, zählen weder zum Volumen noch zur Steigerung
  rir?: number // Reserve nach dem letzten Satz: so viele Wiederholungen wären noch gegangen (0–3, 3 = drei oder mehr)
  group?: string // gleicher Buchstabe = im Wechsel, Pause erst nach der Runde (z.B. "A")
  rhythm?: Beat[] // Takt innerhalb eines Satzes, z.B. drücken 10 s, sinken lassen 20 s, wiederholt bis zum Satzende
  pain?: number // Schmerz bei dieser Übung 0–10
}
/** Ein Schlag des Takts. */
export interface Beat {
  text: string
  sec: number
}

/** Kurzfassung einer geplanten Einheit, falls die Zeit knapp ist. */
export interface ShortVersion {
  durationMin?: number
  exercises: Exercise[]
}

export type Grip = 'half crimp' | 'open hand' | 'full crimp' | 'pinch' | 'sloper' | 'pocket' | 'other'
// each = pro Wiederholung erst links, dann rechts; eachSet = pro Satz alle Wdh. links, dann rechts
export type Hand = 'both' | 'left' | 'right' | 'alternate' | 'each' | 'eachSet'

/** Ein Block eines Fingerkraft-Workouts (z.B. "Max Hangs 20 mm Half Crimp"). */
export interface FingerBlock {
  name: string
  mode: 'hang' | 'pull' | 'lift' // hang = Hangboard, pull = Zug am Tindeq Progressor, lift = Crimpblock mit Gewicht
  grip: Grip
  edgeMm?: number
  hand: Hand
  hangSec: number
  restSec: number // Pause zwischen Wiederholungen
  reps: number
  sets: number
  setRestSec: number // Pause zwischen Sätzen
  targetKg?: number // Ziellast am Progressor (Zug in kg)
  addedKg?: number // Zusatzgewicht am Hangboard (negativ = Entlastung)
  kgL?: number // Crimpblock: Gewicht am Block bzw. Tindeq-Ziel für die linke Hand
  kgR?: number // … für die rechte Hand
  switchSec?: number // Pause zum Handwechsel (Standard 5 s)
  blockRestSec?: number // Pause vor diesem Block (Standard 120 s)
  pct?: number // Ziellast in % des Referenzwerts (pctOf) pro Hand, wird beim Start in kgL/kgR umgerechnet
  pctOf?: 'mvc' | 'cf' // Referenz: Maximalkraft oder Critical Force aus dem Fingerkraft-Profil
  balanced?: boolean // beim Start gesetzt: Ziellast beider Hände nach der schwächeren Hand gerechnet
  device?: string // Crimpblock/Griffgerät (src/lib/devices.ts), z.B. "lb-cube"
  hold?: string // Griff am Gerät, z.B. "e15" oder "pinch-w"
  refGrip?: Grip // Referenzwert eines anderen Griffs nutzen (z.B. Open Hand in % der Half-Crimp-MVC)
  test?: 'mvc' | 'cf' // Test-Block: Ergebnis wird nach dem Speichern ins Fingerkraft-Profil übernommen
  notes?: string
}

/** Ein Testergebnis pro Hand (Maximalkraft bzw. Critical Force). */
export interface FingerTest {
  date: string
  kind: 'mvc' | 'cf'
  hand: 'left' | 'right'
  kg: number
  wPrime?: number // W' in kg·s (nur CF-Test)
  sessionId?: string
  ref?: string // Referenz-Schlüssel (refKey), ohne Angabe = Standard (Half Crimp)
}

/** Referenzwerte eines Griffs pro Hand. */
export interface FingerRef {
  mvcL?: number
  mvcR?: number
  cfL?: number
  cfR?: number
  wL?: number
  wR?: number
  updated?: string
}

/** Aktuelle Referenzwerte für prozentuale Ziellasten (wie die FTP beim Radfahren). */
export interface FingerProfile {
  mvcL?: number
  mvcR?: number
  cfL?: number
  cfR?: number
  wL?: number // W' links (kg·s)
  wR?: number
  edgeMm?: number
  updated?: string
  history?: FingerTest[]
  refs?: Record<string, FingerRef> // weitere Griffe (z.B. Pinch), Schlüssel aus refKey()
  balance?: 'weaker' | 'own' // %-Ziele: beide Hände nach der schwächeren Hand (Standard) oder jede Hand nach eigenem Wert
}

/** Messergebnis einer Wiederholung mit dem Progressor. */
export interface FingerResult {
  block: number // Index in blocks
  set: number
  rep: number
  hand?: 'left' | 'right' | 'both'
  peakKg: number
  avgKg: number
  durationSec: number // Sekunden, in denen gezogen wurde (bis 22.12.2026: Länge des Zeitfensters)
  holdSec?: number // Sekunden im Zielbereich, ohne Anziehen
  holdKg?: number // Schnitt in der Haltephase
  curve?: number[] // auf 10 Hz verdichtete Kraftkurve in kg
}

export interface Lap {
  sec: number // Bewegungszeit
  distM: number
  avgHr?: number
  avgW?: number
}

export interface EnduranceData {
  sportType?: string // Original-Sporttyp von Strava
  distanceKm?: number
  elevationM?: number
  movingTimeMin?: number
  avgHr?: number
  maxHr?: number
  avgWatts?: number
  deviceWatts?: boolean // Watt aus einem Leistungsmesser, sonst Schätzung von Strava
  relativeEffort?: number // Strava Relative Effort
  calories?: number
  laps?: Lap[]
  stravaId?: number
  workoutType?: number // Strava workout_type (Lauf 3 / Rad 12 = Workout)
  // Aus den Sekundenwerten, gerechnet im Daten-Repo (abgleich/activity-stats.mjs)
  hrSec?: string // Sekunden je Pulsschlag-Wert: "92:4,10,0" = 4 s bei 92, 10 s bei 93 …
  hr20?: number // höchster Durchschnittspuls über 20 min
  bestW?: Record<string, number> // Dauer in s -> beste Watt
  bestRun?: Record<string, number> // Strecke in m -> schnellste Sekunden
  bestClimb?: Record<string, number> // Dauer in s -> grösster Höhengewinn in m
  downM?: number // Abstiegs- bzw. Abfahrtsmeter
  statsV?: number // Version der Auswertung
  drift?: number // Entkopplung in %, 2. gegen 1. Hälfte
}

/** Baustein einer geplanten Ausdauereinheit, z.B. 4 × 8 min Z4 mit 3 min locker dazwischen. */
export interface WorkoutStep {
  kind: 'warmup' | 'work' | 'cooldown'
  reps?: number // Wiederholungen, ohne Angabe 1
  min?: number // Dauer in Minuten …
  km?: number // … oder Strecke in km
  zone: number // Pulszone 1–5
  restMin?: number // lockere Pause (Z1) nach jeder Wiederholung
  // Leistung, nur Rad. Ohne FTP gilt weiter die Pulszone (zone)
  pct?: [number, number] // Bereich in % der FTP, z.B. [90, 95]
  ramp?: boolean // pct ist von/bis statt Bereich
  restPct?: [number, number] // Pause in % der FTP
  rpm?: [number, number] // Trittfrequenz
  watts?: number // feste Watt statt Prozent, z.B. Stufentest
  addWatts?: number // mit watts: jede Wiederholung so viel mehr
}

export type CampusStyle = 'ladder' | 'double' | 'bump' | 'max' | 'other'
export interface CampusEntry {
  seq: number[] // Sprossen, z.B. [1, 4, 7]
  style: CampusStyle
  lead?: 'L' | 'R' // Hand, die zuerst weitergreift (beide starten auf der ersten Sprosse)
  reps: number
  ok: boolean // sauber geschafft
  rung?: string // Sprossenart: Henkel, 20 mm, Sloper …
  note?: string
}
export interface CampusItem {
  seq: number[]
  style: CampusStyle
  lead: 'L' | 'R' | 'alt'
  sets: number
  reps: number
  restSec: number
  rung?: string
  note?: string
}
export interface CampusRoutine {
  id: string
  name: string
  items: CampusItem[]
}
export interface HangRoutine {
  id: string
  name: string
  blocks: FingerBlock[]
}

/** Schmerz 0–10. finger/elbow/knee: während der Einheit, knee1h: eine Stunde danach, kneeNext: am nächsten Morgen. Knie immer bei Belastung, nicht in Ruhe. */
export interface Pain {
  finger?: number
  elbow?: number
  knee?: number
  knee1h?: number
  kneeNext?: number
  start?: 'up' | 'down' | 'after' // Touren und Läufe: begann im Aufstieg, in der Abfahrt bzw. im Abstieg, oder erst danach
  parts?: Partial<Record<BodyPart, Reaction>> // alle anderen Stellen und bei Finger/Ellbogen die Zeit danach
}
export interface Reaction {
  during?: number
  h1?: number // eine Stunde danach
  next?: number // am nächsten Morgen
}

export type BodyPart = 'finger' | 'wrist' | 'elbow' | 'shoulder' | 'back' | 'hip' | 'knee' | 'ankle' | 'other'

/** Verletzung oder Schwachstelle mit eigenen Übungen und Fragen (Bereich "Verletzungen & Reha"). */
export interface Injury {
  id: string
  name: string // z.B. "Knie links"
  part: BodyPart
  since: string // YYYY-MM-DD
  healed?: string // verheilt am; dann fragt die App nicht mehr
  note?: string // Diagnose, Absprachen mit der Physio
  exercises: RehabExercise[]
  questions: InjuryQuestion[]
}
export interface RehabExercise {
  id: string
  name: string
  code?: string // id aus der Übungsbibliothek
  sets?: number
  reps?: number
  sec?: number
  kg?: number
  each?: boolean // je Seite
  note?: string
  days: number[] // Wochentage, 0 = Montag bis 6 = Sonntag
}
/** Antworten stehen im Tages-Check unter answers. better: -1 schlechter, 0 gleich, 1 besser; yesno: 1 ja, 0 nein. */
export interface InjuryQuestion {
  id: string
  text: string
  kind: 'better' | 'scale' | 'yesno' | 'number' | 'text'
  every: 'day' | 'week' | 'twoweeks'
  unit?: string // nur number
}

export interface Session {
  id: string
  date: string // YYYY-MM-DD
  time?: string // HH:MM
  section: Section
  type: SessionType
  status: Status
  title: string
  durationMin?: number
  rpe?: number // 1-10, Anstrengung (Session-RPE)
  intensity?: Intensity
  notes?: string // Plan: Zweck, Regeln, Ausführung
  comment?: string // eigene Bemerkung nach dem Training
  short?: ShortVersion // geplante Kurzfassung
  shortened?: boolean // als Kurzfassung gemacht, zählt als erledigt
  planName?: string // Name des Plans, aus dem die Einheit stammt
  planId?: string // id des Trainingsblocks (config.json planBlocks)
  noCalendar?: boolean // nicht in den Google-Kalender synchronisieren
  movedFrom?: string // ursprünglich geplanter Tag, falls verschoben
  stravaNote?: boolean // eigene Notiz (comment) zu Strava mitschicken, ohne = nein
  strava?: boolean // zu Strava hochladen: true/false übersteuert die Kategorie-Einstellung, ohne = Standard
  source?: 'app' | 'claude' | 'strava'
  location?: string
  finger?: { tool?: 'hangboard' | 'crimpblock'; warmup?: string; blocks: FingerBlock[]; results?: FingerResult[]; curves?: boolean; progress?: { done: number; total: number } }
  pain?: Pain
  adjusted?: string // auf der Seite "Heute" angepasst: was und warum
  quality?: number // Ausführung 1–5 (5 = sehr sauber)
  problems?: Problem[] // board / boulder
  campus?: { entries: CampusEntry[]; routine?: string; routineId?: string } // routineId: geplante Routine (config.json campusRoutines)
  injuryId?: string // Reha: gehört zu dieser Verletzung (config.json injuries)
  part?: BodyPart // Reha: Körperstelle; ohne Angabe gilt das Knie
  habit?: boolean // tägliche Gewohnheit (Haken statt Einheit); ohne Angabe gilt das für reine Blackroll-Einheiten
  steps?: WorkoutStep[] // Ausdauer: geplanter Ablauf, geht mit Zugang zu intervals.icu als Workout auf die Uhr
  interval?: boolean // Intervall-Einheit (Ausdauer); ohne Angabe automatisch erkannt
  board?: { name: string; angle?: number }
  exercises?: Exercise[] // technique / mobility / strength
  endurance?: EnduranceData
}

/** Gespeichertes Krafttraining: Übungen mit Sätzen, Wiederholungen und Gewicht als Vorlage. */
export interface StrengthRoutine {
  id: string
  name: string
  items: { ex: string; name?: string; sets: { kg?: number; reps?: number; sec?: number }[] }[]
}

/** FTP ab einem Datum (Rad). Es gilt der jüngste Eintrag bis heute. */
export interface FtpEntry {
  date: string
  watts: number
  note?: string
}

export interface AppConfig {
  hrEasyMax: number // Puls bis zu dem eine Einheit als "locker" zählt (Laufen, Langlauf, Berg)
  hrZones?: HrZones // Grenzen für mittel/hart und eigene Werte fürs Velo; ohne Eintrag geschätzt
  ftp?: FtpEntry[] // FTP mit Verlauf; abgleich/intervals-sync.mjs überträgt sie zu intervals.icu
  bodyKg?: number // Körpergewicht, für Fingerkraft in % davon
  readiness?: Partial<ReadinessLimits> // Grenzen der Vorschläge auf der Seite "Heute"
  injuries?: Injury[] // Verletzungen mit Übungen und Fragen
  projects?: Project[] // Boulder-Projekte
  colors?: Partial<Record<SessionType, string>> // eigene Farben je Kategorie
  groupColors?: Partial<Record<Group, string>> // Farben der Gruppen in der Alle-Ansicht
  campusRoutines?: CampusRoutine[]
  hangRoutines?: HangRoutine[]
  crimpRoutines?: HangRoutine[] // Crimpblock-Routinen (gleiches Format)
  planBlocks?: PlanBlock[]
  freeWeeks?: string[] // Montage von Wochen ohne Ausdauerplan: keine Vorschau, nur Auswertung der Aufzeichnungen
  phases?: YearPhase[] // Jahresübersicht mit groben Phasen
  gyms?: Gym[] // Boulderhallen mit Farbcode
  goals?: Goal[]
  mobilityRoutines?: TimedRoutine[] // eigene Mobilitäts-/Dehnroutinen
  strengthRoutines?: StrengthRoutine[] // gespeicherte Krafttrainings (Übungen mit Sätzen)
  finger?: FingerProfile // Maximalkraft/Critical Force pro Hand (Tindeq)
  devices?: GripDevice[] // eigene Crimpblöcke mit Griffen (zusätzlich zu src/lib/devices.ts)
  backupAt?: string // letzte Vollsicherung, YYYY-MM-DD
  strava?: StravaSettings // Upload zu Strava (liest abgleich/strava-push.mjs)
}

/** Pulszonen: Z1 bis z1, Z2 bis easy (= locker), Z3 dazwischen, Z4 ab hard (= hart) bis z4, darüber Z5. */
export interface HrZones {
  foot?: { z1?: number; easy?: number; hard?: number; z4?: number } // Laufen, Langlauf, Skitour, Berg
  ride?: { z1?: number; easy?: number; hard?: number; z4?: number }
}

export interface ReadinessLimits {
  fingerEasy: number // ab diesem Fingerschmerz: Max-Training wird leicht
  fingerStop: number // ab hier kein Fingertraining
  kneeNoRun: number // ab hier kein Laufen
  kneeStop: number // ab hier Beine pausieren
  exercise: number // ab diesem Schmerz fragt die App vor der nächsten Einheit nach der Übung
}

/** Boulder-Projekt: Versuche und Highpoint kommen aus den Einheiten (Problem.projectId). */
export interface Project {
  id: string
  name: string
  grade?: string
  color?: string
  gym?: string
  board?: string // z.B. "Tension Board 40°"
  created: string
  sent?: string // geschafft am YYYY-MM-DD
}

/** Welche Kategorien zu Strava gehen. Ohne Eintrag gilt der Standard (src/lib/strava.ts). */
export interface StravaSettings {
  types?: Partial<Record<SessionType, boolean>>
  skipBlackroll?: boolean // reine Blackroll-Einheiten nicht hochladen (Standard: ja)
}

/** Boulderhalle mit eigenem Farbcode (colors: Farb-Schlüssel von leicht nach schwer). */
export interface Gym {
  id: string
  name: string
  colors: string[]
}

/** Langzeitziel (Reiter Planung). */
export interface Goal {
  id: string
  text: string
  created: string // Eintragsdatum YYYY-MM-DD
  area?: 'climbing' | 'endurance' | 'health' // ohne = allgemein
  target?: string // Zieldatum YYYY-MM-DD (optional)
  achieved?: string // erreicht am YYYY-MM-DD
  paused?: boolean // pausiert: zählt erst wieder, wenn die Bedingung erfüllt ist
  when?: string // Bedingung zum Weitermachen, z.B. "wenn der Schnee weg ist"
  step?: string // nächster Schritt
  metric?: GoalMetric | null // Messgrösse; ohne Angabe aus dem Text erkannt, null = keine
  log?: { date: string; kg: number }[] // von Hand eingetragen (Einarmzug: Entlastung in kg)
}
export type GoalMetric =
  | { kind: 'board'; grade: string; angle?: number } // höchster geschaffter Grad am Board
  | { kind: 'ride' | 'run'; km: number } // längste Ausfahrt bzw. längster schmerzarmer Lauf
  | { kind: 'pullup' } // einarmiger Klimmzug: Entlastung in kg bis 0

/** Grobe Phase im Jahr, z.B. Winter: Grundlage und Finger. */
export interface YearPhase {
  id: string
  name: string
  from: number // erster Monat 1–12
  to: number // letzter Monat, kleiner als from = über den Jahreswechsel
  focus: string
}

/** 4-Wochen-Block: 3 Wochen Aufbau, dann Deload. Einheiten liegen in sessions/ mit planId. */
export interface PlanBlock {
  id: string
  name: string // z.B. "Block 1 · Grundlage & Finger"
  start: string // Montag, YYYY-MM-DD
  goal?: string
  focus?: string[] // Schwerpunkte, je eine Zeile
  deloadWeek?: number // 0-basiert, Standard 3 (vierte Woche); kleiner = Deload vorgezogen
  weekNotes?: string[] // Notiz pro Woche
}

/** Gruppen für die Alle-Ansicht. */
export type Group = 'climbing' | 'endurance' | 'health' | 'strength'

export const DEFAULT_CONFIG: AppConfig = { hrEasyMax: 150 }

// Einfache Strichmännchen-Skizzen für Übungen (Mobilität, Dehnen, Kraft, Rumpf).
// Koordinaten im Feld 100 × 70, Boden bei y = 64. Nahe Gliedmassen kräftig, ferne blasser.

export type P = [number, number]
export interface Pose {
  h: P // Kopf
  n: P // Schultern
  p: P // Becken
  t?: P // Kontrollpunkt für gebogenen Rumpf
  alt?: P // gestrichelter zweiter Rumpfbogen (z.B. Katze-Kuh)
  a1?: [P, P] // nahe Hand: Ellbogen, Hand
  a2?: [P, P] // ferne Hand
  l1?: [P, P] // nahes Bein: Knie, Fuss
  l2?: [P, P] // fernes Bein
  noFloor?: boolean
  mat?: 'long' | 'cross' // Yogamatte als Unterlage (Blick von oben): längs unter dem Körper oder quer im Bild
  props?: Prop[]
}

export type Prop =
  | { k: 'bar'; y: number; x1?: number; x2?: number } // Klimmzugstange
  | { k: 'plate'; x: number; y: number; r?: number } // Hantelscheibe (seitlich)
  | { k: 'db'; x: number; y: number; v?: boolean } // Kurzhantel
  | { k: 'rect'; x: number; y: number; w: number; h: number; legs?: boolean } // Bank, Box, Wand
  | { k: 'line'; d: string; dash?: boolean; accent?: boolean; hint?: boolean } // freie Linie / Pfeil (hint: nur in der stehenden Skizze)
  | { k: 'circle'; x: number; y: number; r: number; dash?: boolean; accent?: boolean }

const STAND: Pick<Pose, 'h' | 'n' | 'p' | 'l1' | 'l2'> = {
  h: [50, 11],
  n: [50, 19],
  p: [50, 39],
  l1: [[51, 51.5], [51, 64]],
  l2: [[49, 51.5], [48, 64]],
}

/** Wand hinter dem Körper: nur dünne Fugen, damit die Figur gut sichtbar bleibt. */
export const BRICKS: Prop[] = [
  ...[2, 17, 32, 47].map((y): Prop => ({ k: 'rect', x: 12, y, w: 76, h: 0.8 })),
  ...[[30, 2], [70, 2], [18, 17], [50, 17], [82, 17], [30, 32], [70, 32], [18, 47], [50, 47], [82, 47]].map(([x, y]): Prop => ({ k: 'rect', x, y, w: 0.8, h: y === 47 ? 17 : 15 })),
]

export const POSES: Record<string, Pose> = {
  // ---------- Mobilität & Dehnen ----------
  'arm-circles': {
    h: [50, 10], n: [50, 18], p: [50, 39],
    a1: [[59.5, 14], [69, 10]], a2: [[40.5, 14], [31, 10]],
    l1: [[54, 51.5], [56, 64]], l2: [[46, 51.5], [44, 64]],
    props: [{ k: 'circle', x: 69, y: 18, r: 8, dash: true, accent: true }, { k: 'circle', x: 31, y: 18, r: 8, dash: true, accent: true }],
  },
  'shoulder-cars': {
    ...STAND,
    a1: [[51, 8], [52, -2]], a2: [[49, 29], [49, 38]],
    props: [{ k: 'line', d: 'M58,-1 A20,20 0 1,1 58,38', dash: true, accent: true }],
  },
  'dislocates': {
    // Seitlich: Band vor dem Körper, gestreckt über den Kopf bis hinter den Rücken.
    ...STAND,
    a1: [[58, 26], [66, 33]], a2: [[58, 26], [66, 33]],
    props: [{ k: 'circle', x: 66, y: 33, r: 2.6, accent: true }, { k: 'line', d: 'M70,28 A22,22 0 1,0 31,30 M28,26 L31,30 L35,27', dash: true, accent: true }],
  },
  'cat-cow': {
    h: [75, 41], n: [66, 43], p: [36, 45], t: [51, 30], alt: [51, 52],
    a1: [[66, 53], [66, 64]], a2: [[68, 53], [68, 64]],
    l1: [[36, 64], [20, 64]], l2: [[38, 64], [22, 64]],
  },
  'thread-needle': {
    h: [62, 58], n: [56, 52], p: [36, 42],
    a1: [[50, 60], [38, 62]], a2: [[62, 58], [66, 64]],
    l1: [[36, 64], [20, 64]], l2: [[38, 64], [22, 64]],
    props: [{ k: 'line', d: 'M52,63 L34,63', dash: true, accent: true }],
  },
  'open-book': {
    noFloor: true, mat: 'cross',
    h: [18, 40], n: [27, 40], p: [52, 40],
    a1: [[27, 51], [27, 62]], a2: [[27, 29], [27, 18]],
    l1: [[54, 26], [68, 26]], l2: [[56, 27], [70, 27]],
    props: [{ k: 'line', d: 'M33,19 A22,22 0 0,1 33,61', dash: true, accent: true }],
  },
  'childs-lat': {
    h: [62, 58], n: [55, 56], p: [32, 54], t: [42, 48],
    a1: [[66, 61], [78, 62]], a2: [[66, 63], [80, 64]],
    l1: [[45, 63], [27, 64]], l2: [[46, 64], [28, 64]],
    props: [{ k: 'line', d: 'M84,58 L88,50', dash: true, accent: true }],
  },
  'doorway-pec': {
    h: [56, 12], n: [53, 20], p: [48, 39],
    a1: [[41, 20], [40, 9]], a2: [[51, 30], [54, 39]],
    l1: [[57, 51.5], [60, 64]], l2: [[46, 51.5], [42, 64]],
    props: [{ k: 'rect', x: 34, y: -2, w: 4, h: 66 }],
  },
  'forearm-flex': {
    h: [50, 17], n: [49, 24], p: [45, 42],
    a1: [[56, 44], [62, 63]], a2: [[58, 44], [64, 64]],
    l1: [[46, 63], [30, 64]], l2: [[48, 64], [32, 64]],
    props: [{ k: 'line', d: 'M62,64 L55,64', accent: true }, { k: 'line', d: 'M64,64 L57,64', accent: true }],
  },
  'forearm-ext': {
    h: [50, 17], n: [49, 24], p: [45, 42],
    a1: [[56, 44], [62, 62]], a2: [[58, 44], [64, 63]],
    l1: [[46, 63], [30, 64]], l2: [[48, 64], [32, 64]],
    props: [{ k: 'circle', x: 63, y: 62, r: 2.5, accent: true }],
  },
  'hip-flexor': {
    h: [46, 18], n: [46, 25], p: [44, 45],
    a1: [[47, 14], [48, 4]], a2: [[52, 35], [46, 44]],
    l1: [[34, 63], [20, 64]], l2: [[61, 46], [63, 64]],
    props: [{ k: 'line', d: 'M38,40 L32,46', dash: true, accent: true }],
  },
  'worlds-greatest': {
    h: [65, 31], n: [58, 36], p: [41, 47],
    a1: [[58, 25], [58, 14]], a2: [[61, 50], [62, 64]],
    l1: [[57, 47], [59, 64]], l2: [[27, 55], [13, 64]],
    props: [{ k: 'line', d: 'M64,13 A12,12 0 0,1 70,24', dash: true, accent: true }],
  },
  'ninety-ninety': {
    h: [46, 22], n: [46, 30], p: [48, 56],
    a1: [[56, 40], [62, 48]], a2: [[38, 40], [34, 50]],
    l1: [[68, 58], [56, 63]], l2: [[30, 60], [18, 52]],
    props: [{ k: 'line', d: 'M68,58 L56,63', accent: true }],
  },
  frog: {
    noFloor: true, mat: 'long',
    h: [50, 14], n: [50, 23], p: [50, 44],
    a1: [[58, 27], [58, 15]], a2: [[42, 27], [42, 15]],
    l1: [[71, 46], [71, 63]], l2: [[29, 46], [29, 63]],
    props: [{ k: 'line', d: 'M76,40 L84,40', dash: true, accent: true }, { k: 'line', d: 'M24,40 L16,40', dash: true, accent: true }],
  },
  pigeon: {
    h: [51, 27], n: [50, 34], p: [47, 55],
    a1: [[56, 46], [60, 63]], a2: [[44, 46], [40, 63]],
    l1: [[64, 61], [52, 63]], l2: [[31, 62], [13, 63]],
  },
  'deep-squat': {
    h: [57, 30], n: [54, 37], p: [42, 56],
    a1: [[61, 46], [64, 39]], a2: [[60, 47], [63, 40]],
    l1: [[60, 49], [56, 64]], l2: [[59, 50], [54, 64]],
  },
  pancake: {
    h: [50, 41], n: [50, 47], p: [50, 58],
    a1: [[56, 54], [60, 62]], a2: [[44, 54], [40, 62]],
    l1: [[70, 61], [90, 63]], l2: [[30, 61], [10, 63]],
    props: [{ k: 'line', d: 'M50,32 L50,38', dash: true, accent: true }],
  },
  // ---------- Vorübungen Frosch & Pancake ----------
  // Ansicht von oben (wie Frosch): ein Knie unter der Hüfte, das andere Bein gestreckt zur Seite, Gesäss schaukelt zurück.
  'adductor-rock': {
    noFloor: true, mat: 'long',
    h: [50, 12], n: [50, 21], p: [50, 42],
    a1: [[58, 25], [58, 14]], a2: [[42, 25], [42, 14]],
    l1: [[70, 43], [90, 44]], l2: [[38, 46], [38, 62]],
    props: [{ k: 'line', d: 'M50,50 L50,60 M47,57 L50,60 L53,57', accent: true, hint: true }],
  },
  // Bauchlage von oben: ein Knie seitlich auf Hüfthöhe, anderes Bein lang.
  'half-frog': {
    noFloor: true, mat: 'long',
    h: [50, 10], n: [50, 19], p: [50, 41],
    a1: [[60, 23], [60, 11]], a2: [[40, 23], [40, 11]],
    l1: [[70, 40], [71, 56]], l2: [[48, 53], [47, 64]],
    props: [{ k: 'line', d: 'M76,34 L84,34', dash: true, accent: true }],
  },
  // Frosch von oben, Becken schaukelt vor und zurück.
  'frog-rock': {
    noFloor: true, mat: 'long',
    h: [50, 12], n: [50, 21], p: [50, 42],
    a1: [[58, 25], [58, 13]], a2: [[42, 25], [42, 13]],
    l1: [[71, 44], [71, 62]], l2: [[29, 44], [29, 62]],
    props: [{ k: 'line', d: 'M50,47 L50,61 M47,50 L50,47 L53,50 M47,58 L50,61 L53,58', accent: true, hint: true }],
  },
  // Sitzend von vorn, Fusssohlen zusammen, Knie sinken nach aussen.
  butterfly: {
    h: [50, 13], n: [50, 21], p: [50, 52],
    a1: [[57, 38], [53, 59]], a2: [[43, 38], [47, 59]],
    l1: [[73, 55], [53, 61]], l2: [[27, 55], [47, 61]],
    props: [{ k: 'line', d: 'M78,47 L80,56', dash: true, accent: true }, { k: 'line', d: 'M22,47 L20,56', dash: true, accent: true }],
  },
  // Von vorn: tief auf einem Bein, das andere gestreckt zur Seite, Fussspitze oben.
  cossack: {
    h: [39, 22], n: [40, 30], p: [40, 51],
    a1: [[48, 37], [44, 41]], a2: [[33, 37], [37, 41]],
    l1: [[62, 57], [84, 62]], l2: [[24, 46], [27, 64]],
    props: [{ k: 'line', d: 'M84,62 L85,56', accent: true }, { k: 'line', d: 'M46,14 L66,14', dash: true, accent: true }],
  },
  // Schräg von vorn: breite Grätsche, Rücken gerade, aus der Hüfte nach vorn gekippt.
  'straddle-fold-flat': {
    h: [79, 40], n: [71, 37], p: [48, 30],
    a1: [[72, 47], [73, 57]], a2: [[69, 47], [69, 57]],
    l1: [[59, 47], [71, 64]], l2: [[38, 45], [28, 60]],
    props: [{ k: 'line', d: 'M74,14 A34,34 0 0,1 85,30', dash: true, accent: true }],
  },
  // Rückenlage, Gesäss an der Wand, Füsse an der Wand, Knie 90° nach aussen sinken lassen (Blick auf die Wand).
  'wall-frog': {
    noFloor: true,
    h: [50, 64], n: [50, 56], p: [50, 40],
    a1: [[60, 58], [70, 61]], a2: [[40, 58], [30, 61]],
    l1: [[72, 38], [70, 12]], l2: [[28, 38], [30, 12]],
    props: [{ k: 'line', d: 'M78,34 L86,34', dash: true, accent: true }, { k: 'line', d: 'M22,34 L14,34', dash: true, accent: true }, { k: 'line', d: 'M64,12 L76,12', accent: true }, { k: 'line', d: 'M24,12 L36,12', accent: true }],
  },
  // Rückenlage, Gesäss an der Wand, Beine als V an der Wand nach aussen sinken lassen (Blick auf die Wand).
  'wall-straddle': {
    noFloor: true,
    h: [50, 64], n: [50, 56], p: [50, 40],
    a1: [[60, 58], [70, 61]], a2: [[40, 58], [30, 61]],
    l1: [[64, 23], [78, 5]], l2: [[36, 23], [22, 5]],
    props: [{ k: 'line', d: 'M84,10 L88,18', dash: true, accent: true }, { k: 'line', d: 'M16,10 L12,18', dash: true, accent: true }],
  },
  hamstring: {
    h: [66, 24], n: [60, 28], p: [44, 39],
    a1: [[60, 38], [57, 47]], a2: [[58, 38], [55, 46]],
    l1: [[54, 51], [63, 63]], l2: [[42, 51.5], [40, 64]],
    props: [{ k: 'line', d: 'M63,63 L66,60', accent: true }],
  },
  calf: {
    h: [64, 17], n: [60, 23], p: [48, 39],
    a1: [[68, 25], [77, 22]], a2: [[67, 27], [76, 24]],
    l1: [[38, 51.5], [28, 64]], l2: [[60, 50], [60, 64]],
    props: [{ k: 'rect', x: 78, y: -2, w: 4, h: 66 }],
  },
  'quad-stretch': {
    ...STAND,
    a1: [[45, 30], [41, 41]], a2: [[57, 25], [65, 24]],
    l1: [[51, 51.5], [51, 64]], l2: [[49, 52], [40, 42]],
  },
  cobra: {
    h: [65, 35], n: [61, 43], p: [42, 60], t: [48, 56],
    a1: [[62, 54], [61, 63]], a2: [[64, 54], [63, 64]],
    l1: [[28, 62], [12, 63]], l2: [[28, 63], [12, 64]],
  },

  // ---------- Kraft ----------
  // Oberste Position: Kinn über der Stange, Ellbogen voll gebeugt.
  'weighted-pullup': {
    noFloor: true,
    h: [50, -1], n: [50, 7], p: [50, 28],
    a1: [[61, 13], [61, 4]], a2: [[39, 13], [39, 4]],
    l1: [[53, 40], [49, 50]], l2: [[47, 40], [51, 50]],
    props: [{ k: 'bar', y: 4 }, { k: 'line', d: 'M50,28 L50,34' }, { k: 'rect', x: 45, y: 34, w: 10, h: 6 }],
  },
  bench: {
    h: [69, 39], n: [61, 41], p: [39, 41],
    a1: [[61, 31], [61, 21]], a2: [[62, 31], [62, 21]],
    l1: [[27, 40], [24, 64]], l2: [[28, 41], [26, 64]],
    props: [{ k: 'rect', x: 30, y: 44, w: 44, h: 4, legs: true }, { k: 'plate', x: 61, y: 20 }],
  },
  deadlift: {
    h: [63, 20], n: [57, 25], p: [40, 36],
    a1: [[58, 35], [58, 45]], a2: [[57, 35], [57, 45]],
    l1: [[50, 50], [46, 64]], l2: [[49, 50], [45, 64]],
    props: [{ k: 'plate', x: 58, y: 48, r: 9 }],
  },
  squat: {
    h: [56, 24], n: [50, 30], p: [38, 49],
    a1: [[42, 36], [47, 28]], a2: [[43, 37], [48, 29]],
    l1: [[54, 49], [50, 64]], l2: [[53, 50], [49, 64]],
    props: [{ k: 'plate', x: 47, y: 28, r: 7 }],
  },
  'belt-squat': {
    h: [56, 24], n: [51, 30], p: [39, 48],
    a1: [[57, 37], [64, 38]], a2: [[56, 38], [63, 39]],
    l1: [[55, 48], [52, 56]], l2: [[54, 49], [51, 56]],
    props: [{ k: 'rect', x: 44, y: 56, w: 18, h: 8 }, { k: 'line', d: 'M39,48 L39,58', accent: true }, { k: 'rect', x: 32, y: 58, w: 14, h: 6 }],
  },
  'db-row': {
    h: [66, 27], n: [58, 30], p: [34, 32],
    a1: [[50, 22], [53, 34]], a2: [[58, 37], [58, 44]],
    l1: [[40, 48], [40, 64]], l2: [[33, 44], [22, 44]],
    props: [{ k: 'rect', x: 18, y: 45, w: 46, h: 4, legs: true }, { k: 'db', x: 53, y: 36, v: true }],
  },
  'side-er': {
    h: [18, 52], n: [27, 56], p: [54, 58],
    a1: [[40, 52], [40, 41]], a2: [[19, 62], [13, 58]],
    l1: [[72, 59], [90, 62]], l2: [[72, 61], [90, 64]],
    props: [{ k: 'db', x: 40, y: 39 }, { k: 'line', d: 'M50,50 A10,10 0 0,0 44,39', dash: true, accent: true }],
  },
  // Sitzend von der Seite, Rücken an der steilen Lehne, Langhantel vor dem Gesicht vorbei nach oben.
  ohp: {
    h: [41, 16], n: [40, 24], p: [44, 45],
    a1: [[46, 13.5], [47, 1.5]], a2: [[47.5, 14.5], [49, 2.5]],
    l1: [[60, 46], [60, 63]], l2: [[62, 47], [63, 64]],
    props: [{ k: 'rect', x: 37, y: 47, w: 22, h: 4, legs: true }, { k: 'line', d: 'M39,47 L34,20' }, { k: 'plate', x: 47.5, y: 1, r: 5 }],
  },
  'dips': {
    h: [60, 16], n: [57, 23], p: [50, 43],
    a1: [[42, 27], [53, 40]], a2: [[41, 27], [52, 40]],
    l1: [[46, 55], [35, 58]], l2: [[47, 56], [36, 60]],
    props: [{ k: 'rect', x: 44, y: 40, w: 26, h: 2.5 }, { k: 'rect', x: 65, y: 42, w: 2.5, h: 22 }],
  },
  pushup: {
    h: [77, 43], n: [70, 47], p: [44, 53],
    a1: [[70, 56], [70, 64]], a2: [[72, 56], [72, 64]],
    l1: [[31, 58], [17, 63]], l2: [[31, 59], [17, 64]],
  },
  'bss': {
    h: [47, 25], n: [47, 32], p: [45, 52],
    a1: [[48, 42], [48, 52]], a2: [[46, 42], [46, 52]],
    l1: [[60, 52], [60, 64]], l2: [[36, 62], [24, 47]],
    props: [{ k: 'rect', x: 12, y: 48, w: 20, h: 4, legs: true }, { k: 'db', x: 48, y: 54, v: true }],
  },
  'reverse-wrist': {
    // Sitzend, Unterarm liegt auf dem Oberschenkel, nur das Handgelenk bewegt sich.
    h: [42, 14], n: [40, 22], p: [36, 44],
    a1: [[47, 37], [60, 41]], a2: [[46, 38], [59, 42]],
    l1: [[57, 45], [57, 64]], l2: [[56, 46], [55, 64]],
    props: [{ k: 'rect', x: 24, y: 46, w: 18, h: 4, legs: true }, { k: 'line', d: 'M60,41 L66,36', accent: true }, { k: 'plate', x: 67, y: 34, r: 4 }, { k: 'line', d: 'M74,44 A10,10 0 0,0 74,32', dash: true, accent: true }],
  },
  // Von vorn, tiefste Position: Standbein auf der Box, freies Bein seitlich daneben, Ferse tippt den Boden, Becken bleibt waagrecht.
  'step-down': {
    h: [47, 13], n: [47, 21], p: [46, 40],
    a1: [[57, 30], [50, 39]], a2: [[37, 30], [42, 39]],
    l1: [[43, 48], [42, 54]], l2: [[54, 51], [57, 63]],
    props: [{ k: 'rect', x: 30, y: 54, w: 20, h: 10 }, { k: 'line', d: 'M38,40 L54,40', accent: true }, { k: 'line', d: 'M64,42 L64,54 M61,51 L64,54 L67,51', dash: true, accent: true }],
  },
  'reverse-nordic': {
    h: [34, 19], n: [37, 26], p: [44, 45],
    a1: [[44, 31], [39, 35]], a2: [[43, 32], [38, 36]],
    l1: [[52, 63], [34, 64]], l2: [[53, 64], [35, 64]],
    props: [{ k: 'line', d: 'M26,22 A26,26 0 0,0 22,38', dash: true, accent: true }],
  },

  'ankle-band-mob': {
    h: [50, 8], n: [48, 16], p: [44, 36],
    a1: [[54, 25], [60, 42]], a2: [[52, 26], [58, 43]],
    l1: [[62, 47], [56, 64]], l2: [[36, 50], [26, 63]],
    props: [
      { k: 'rect', x: 6, y: 48, w: 3, h: 16 },
      { k: 'line', d: 'M9,60 L56,61', accent: true },
      { k: 'line', d: 'M66,46 L74,46 M71,43 L74,46 L71,49', dash: true, accent: true },
    ],
  },
  'tib-raise': {
    h: [36, 10], n: [36, 18], p: [37, 38],
    a1: [[37, 28], [38, 37]], a2: [[36, 28], [37, 37]],
    l1: [[46, 51], [55, 63]], l2: [[45, 51], [54, 64]],
    props: [
      { k: 'rect', x: 30, y: -2, w: 4, h: 66 },
      { k: 'line', d: 'M55,63 L60,56', accent: true },
      { k: 'line', d: 'M63,62 A7,7 0 0,0 63,53', dash: true, accent: true },
    ],
  },

  // ---------- Rumpf ----------
  jackknife: {
    h: [30, 36], n: [35, 42], p: [47, 60],
    a1: [[46, 38], [59, 33]], a2: [[45, 39], [58, 34]],
    l1: [[57, 48], [68, 36]], l2: [[58, 49], [69, 37]],
  },
  'side-plank': {
    h: [74, 35], n: [67, 40], p: [44, 50],
    a1: [[68, 51], [69, 63]], a2: [[67, 30], [67, 19]],
    l1: [[30, 56], [16, 62]], l2: [[30, 57], [16, 63]],
    props: [{ k: 'line', d: 'M69,63 L80,63' }],
  },
  'l-sit': {
    noFloor: true,
    h: [50, 16], n: [50, 24], p: [50, 44],
    a1: [[51, 14], [52, 4]], a2: [[49, 14], [48, 4]],
    l1: [[64, 44], [78, 44]], l2: [[64, 45.5], [78, 45.5]],
    props: [{ k: 'bar', y: 4 }],
  },
  'toes-to-bar': {
    noFloor: true,
    h: [45, 18], n: [50, 24], p: [47, 44],
    a1: [[51, 14], [52, 4]], a2: [[49, 14], [50, 4]],
    l1: [[55, 25], [61, 6]], l2: [[56, 26], [62, 7]],
    props: [{ k: 'bar', y: 4 }],
  },
  swimmer: {
    h: [74, 54], n: [67, 58], p: [44, 60],
    a1: [[77, 54], [88, 50]], a2: [[77, 61], [88, 63]],
    l1: [[31, 58], [19, 54]], l2: [[31, 62], [19, 63]],
    props: [{ k: 'line', d: 'M90,45 L90,40', dash: true, accent: true }, { k: 'line', d: 'M17,49 L17,44', dash: true, accent: true }],
  },
  'mountain-climber': {
    h: [77, 41], n: [70, 46], p: [46, 51],
    a1: [[70, 55], [70, 64]], a2: [[72, 55], [72, 64]],
    l1: [[60, 56], [52, 62]], l2: [[32, 57], [18, 63]],
    props: [{ k: 'line', d: 'M40,60 L48,60', dash: true, accent: true }],
  },
  plank: {
    h: [75, 48], n: [68, 52], p: [44, 55],
    a1: [[68, 63], [79, 63]], a2: [[69, 63.5], [80, 64]],
    l1: [[31, 59], [16, 63]], l2: [[31, 60], [16, 64]],
  },
  'l-sit-floor': {
    h: [44, 22], n: [46, 30], p: [48, 50],
    a1: [[54, 39], [55, 50]], a2: [[52, 39], [53, 50]],
    l1: [[62, 50], [76, 50]], l2: [[62, 51.5], [76, 51.5]],
    props: [{ k: 'rect', x: 50, y: 50, w: 9, h: 14, legs: true }],
  },
  'reverse-crunch': {
    // Hände halten sich an etwas Festem, Becken rollt ein.
    h: [80, 61], n: [72, 61], p: [50, 50], t: [58, 63],
    a1: [[80, 54], [89, 57]], a2: [[81, 55], [89, 59]],
    l1: [[64, 42], [58, 31]], l2: [[65, 43], [59, 32]],
    props: [{ k: 'rect', x: 89, y: 46, w: 5, h: 18 }, { k: 'line', d: 'M34,48 Q36,34 48,28', dash: true, accent: true }],
  },
  'row-crunch': {
    h: [32, 35], n: [36, 42], p: [47, 60],
    a1: [[47, 42], [57, 41]], a2: [[46, 43], [56, 42]],
    l1: [[59, 50], [73, 47]], l2: [[60, 51], [74, 48]],
    props: [{ k: 'line', d: 'M64,38 L74,38', dash: true, accent: true }, { k: 'line', d: 'M71,35 L74,38 L71,41', accent: true, hint: true }],
  },
  // ---------- Ergänzungen Kraft, Hüfte, Ellbogen, Schulterblatt ----------
  'wrist-circles': {
    ...STAND,
    a1: [[55, 29], [66, 26]], a2: [[53, 30], [63, 28]],
    props: [{ k: 'line', d: 'M66,26 L73,21', accent: true }, { k: 'circle', x: 73, y: 26, r: 6, dash: true, accent: true }],
  },
  'blackroll-quad': {
    h: [80, 45], n: [73, 50], p: [48, 53],
    a1: [[73, 63], [84, 63]], a2: [[74, 63.5], [85, 64]],
    l1: [[33, 55], [16, 57]], l2: [[33, 56], [16, 58]],
    props: [{ k: 'circle', x: 39, y: 59.5, r: 4 }, { k: 'line', d: 'M28,46 L46,46', dash: true, accent: true }],
  },
  'figure-four': {
    h: [16, 60], n: [25, 61], p: [50, 61],
    a1: [[40, 53], [55, 49]], a2: [[41, 54], [56, 50]],
    l1: [[67, 54], [59, 44]], l2: [[58, 43], [74, 43]],
    props: [{ k: 'line', d: 'M66,36 L56,34 M59,31 L56,34 L59,37', dash: true, accent: true }],
  },
  // Fuss als Linie: Ballen auf der Stufe, Ferse hoch.
  // Seitlich: Fuss des freien Beins an der Kniekehle, Hände hinter dem Rücken. Der Pfeil zeigt den Kopf in den Nacken.
  'single-leg-stand': {
    h: [50, 11], n: [50, 19], p: [50, 39],
    a1: [[43, 28.5], [44, 38]], a2: [[45, 29], [45, 38.5]],
    l1: [[59, 48], [47.5, 52]], l2: [[50, 51.5], [50, 64]],
    props: [{ k: 'line', d: 'M55,1 A12,12 0 0,0 39,6 M39.5,1 L39,6 L44,6', dash: true, accent: true }],
  },
  'calf-raise': {
    h: [48, -1], n: [48, 7], p: [47, 26],
    a1: [[57, 14], [67, 12]], a2: [[56, 15], [67, 14]],
    l1: [[47, 37], [46, 48]], l2: [[46, 37], [45, 48]],
    props: [{ k: 'rect', x: 48, y: 58, w: 20, h: 6 }, { k: 'rect', x: 68, y: -2, w: 4, h: 66 }, { k: 'line', d: 'M46,48 L54,57', accent: true }, { k: 'line', d: 'M36,58 L36,48 M33,51 L36,48 L39,51', dash: true, accent: true }],
  },
  'soleus-raise': {
    h: [36, 14], n: [35, 22], p: [34, 44],
    a1: [[42, 32], [50, 36]], a2: [[41, 33], [49, 37]],
    l1: [[54, 40], [53, 55]], l2: [[53, 41], [52, 56]],
    props: [{ k: 'rect', x: 22, y: 46, w: 18, h: 4, legs: true }, { k: 'plate', x: 53, y: 34, r: 5 }, { k: 'line', d: 'M53,55 L61,63', accent: true }, { k: 'line', d: 'M70,58 L70,48 M67,51 L70,48 L73,51', dash: true, accent: true }],
  },
  'wall-sit': {
    h: [38, 17], n: [37, 25], p: [37, 45],
    a1: [[43, 35], [50, 43]], a2: [[42, 36], [49, 43]],
    l1: [[56, 45], [56, 64]], l2: [[55, 46], [55, 64]],
    props: [{ k: 'rect', x: 30, y: -2, w: 4, h: 66 }],
  },
  // Wandsitz, das nahe Bein wird nach vorn gestreckt.
  'wall-sit-extension': {
    h: [38, 17], n: [37, 25], p: [37, 45],
    a1: [[43, 35], [50, 43]], a2: [[42, 36], [49, 43]],
    l1: [[56, 44], [75, 42]], l2: [[55, 46], [55, 64]],
    props: [{ k: 'rect', x: 30, y: -2, w: 4, h: 66 }, { k: 'line', d: 'M66,60 A22,22 0 0,0 77,49 M72,50 L77,49 L78,54', dash: true, accent: true }],
  },
  // Kurze Schrittstellung, unten: vorderes Knie über den Zehen, hinteres Knie knapp über dem Boden.
  'short-step-lunge': {
    h: [50, 17], n: [49, 25], p: [48, 46],
    a1: [[42.9, 34.6], [51, 44]], a2: [[41.5, 35], [49, 45]],
    l1: [[63.8, 49.5], [57, 63]], l2: [[46, 61.5], [31, 63.5]],
    props: [{ k: 'line', d: 'M57,63 L63,64', accent: true }, { k: 'line', d: 'M74,38 L74,52 M71,49 L74,52 L77,49', dash: true, accent: true }],
  },
  // Wand neben dem Körper (im Hintergrund), nahe Hand stützt daran, Fersen hoch, Knie vorn, Knie bis Kopf eine Linie.
  'assisted-sissy-squat': {
    h: [34, 14], n: [39, 20.5], p: [53, 38],
    a1: [[46.9, 28.9], [58, 26]], a2: [[36, 32], [42, 42]],
    l1: [[63.4, 50.2], [50, 57]], l2: [[62.2, 51], [48.8, 57.8]],
    props: [...BRICKS, { k: 'line', d: 'M50,57 L57,63', accent: true }, { k: 'line', d: 'M78,44 L87,49 M82,49.5 L87,49 L85,44.5', dash: true, accent: true }],
  },
  // Einbeinig im Vierfüssler: Standknie schwebt über dem Boden, der andere Fuss liegt in seiner Kniekehle.
  'single-leg-bear-squat': {
    h: [76, 40], n: [68, 42], p: [45, 43],
    a1: [[68.3, 53.5], [73, 64]], a2: [[70, 53], [75, 64]],
    l1: [[48.4, 58.6], [34, 63]], l2: [[57, 54], [45.5, 57]],
    props: [{ k: 'line', d: 'M44,34 L42,22 M39,25.5 L42,22 L45.5,24.5', dash: true, accent: true }],
  },
  'hip-abduction': {
    h: [18, 55], n: [27, 58], p: [54, 59],
    a1: [[37, 53], [41, 63]], a2: [[19, 64], [12, 60]],
    l1: [[71, 50], [87, 41]], l2: [[72, 61], [90, 63]],
    props: [{ k: 'line', d: 'M94,56 A26,26 0 0,0 91,42', dash: true, accent: true }],
  },
  copenhagen: {
    h: [74, 35], n: [67, 40], p: [44, 45],
    a1: [[68, 51], [69, 63]], a2: [[67, 30], [67, 19]],
    l1: [[31, 46], [17, 47]], l2: [[31, 51], [18, 55]],
    props: [{ k: 'rect', x: 8, y: 49, w: 20, h: 3, legs: true }, { k: 'line', d: 'M69,63 L80,63' }],
  },
  rdl: {
    h: [69, 27], n: [62, 31], p: [38, 37],
    a1: [[62, 41], [61, 50]], a2: [[61, 41], [60, 50]],
    l1: [[46, 50], [46, 64]], l2: [[45, 50], [45, 64]],
    props: [{ k: 'plate', x: 61, y: 52, r: 7 }, { k: 'line', d: 'M34,30 L24,30 M27,27 L24,30 L27,33', dash: true, accent: true }],
  },
  'wrist-curl-ecc': {
    h: [42, 14], n: [40, 22], p: [36, 44],
    a1: [[47, 37], [60, 41]], a2: [[46, 38], [59, 42]],
    l1: [[57, 45], [57, 64]], l2: [[56, 46], [55, 64]],
    props: [{ k: 'rect', x: 24, y: 46, w: 18, h: 4, legs: true }, { k: 'line', d: 'M60,41 L66,36', accent: true }, { k: 'plate', x: 66, y: 32, r: 4 }, { k: 'line', d: 'M75,32 A10,10 0 0,1 75,46', dash: true, accent: true }],
  },
  'scap-pullup': {
    noFloor: true,
    h: [50, 11], n: [50, 20], p: [50, 41],
    a1: [[56, 12], [61, 4]], a2: [[44, 12], [39, 4]],
    l1: [[53, 53], [49, 62]], l2: [[47, 53], [51, 62]],
    props: [{ k: 'bar', y: 4 }, { k: 'line', d: 'M72,30 L72,18 M69,21 L72,18 L75,21', dash: true, accent: true }],
  },
  // Bauchlage von oben: Arme bilden Y, T und W.
  ytw: {
    noFloor: true, mat: 'long',
    h: [50, 14], n: [50, 23], p: [50, 44],
    a1: [[58, 14], [66, 5]], a2: [[42, 14], [34, 5]],
    l1: [[53, 55], [54, 65]], l2: [[47, 55], [46, 65]],
    props: [{ k: 'line', d: 'M50,23 L72,23 M50,23 L28,23', dash: true, accent: true }],
  },
  'pushup-plus': {
    h: [77, 41], n: [70, 45], p: [44, 53], t: [57, 44],
    a1: [[70, 54], [70, 64]], a2: [[72, 54], [72, 64]],
    l1: [[31, 58], [17, 63]], l2: [[31, 59], [17, 64]],
    props: [{ k: 'line', d: 'M58,38 L58,28 M55,31 L58,28 L61,31', dash: true, accent: true }],
  },
  // ---------- Hüfte aktiv, Schulter und Brustwirbelsäule ----------
  // Von vorn: Knie kreist vorn hoch, nach aussen und hinten herum.
  'hip-circles': {
    h: [50, 11], n: [50, 19], p: [50, 39],
    a1: [[59, 28], [53, 37]], a2: [[41, 25], [32, 21]],
    l1: [[64, 38], [63, 51]], l2: [[49, 51.5], [48, 64]],
    props: [{ k: 'rect', x: 27, y: -2, w: 4, h: 66 }, { k: 'line', d: 'M58,26 A14,14 0 0,1 74,50 M77.5,46.5 L74,50 L72,45.5', dash: true, accent: true }],
  },
  // Blick auf die Wand: Knie nach aussen, Fuss auf der höchsten Stelle, Strich als Höhenmarke.
  'wall-foot-raise': {
    h: [49, 11], n: [49, 19], p: [49, 39],
    a1: [[59, 25], [63, 14]], a2: [[39, 25], [35, 14]],
    l1: [[61, 31.5], [64, 44.5]], l2: [[48, 51.5], [47, 64]],
    props: [{ k: 'line', d: 'M24,64 L24,-3 L90,-3 L90,64' }, { k: 'line', d: 'M60,47 L74,47', accent: true }, { k: 'line', d: 'M80,62 L80,48 M77,51 L80,48 L83,51', dash: true, accent: true }],
  },
  'front-leg-raise': {
    h: [44, 11], n: [44, 19], p: [44, 39],
    a1: [[38, 28], [44, 37]], a2: [[40, 29], [46, 38]],
    l1: [[57, 35.5], [70, 32]], l2: [[44.5, 51.5], [43, 64]],
    props: [{ k: 'line', d: 'M62,59 A28,28 0 0,0 74,40 M70,42.5 L74,40 L76,44', dash: true, accent: true }],
  },
  'straddle-lift': {
    h: [50, 25], n: [50, 33], p: [50, 58],
    a1: [[57, 44], [57, 58]], a2: [[43, 44], [43, 58]],
    l1: [[70, 55], [90, 51]], l2: [[30, 55], [10, 51]],
    props: [{ k: 'line', d: 'M90,46 L90,38 M87,41 L90,38 L93,41', dash: true, accent: true }, { k: 'line', d: 'M10,46 L10,38 M7,41 L10,38 L13,41', dash: true, accent: true }],
  },
  'pancake-gm': {
    h: [50, 38], n: [50, 45], p: [50, 58],
    a1: [[59, 50], [54, 55]], a2: [[41, 50], [46, 55]],
    l1: [[70, 61], [90, 63]], l2: [[30, 61], [10, 63]],
    props: [{ k: 'plate', x: 50, y: 55, r: 5 }, { k: 'line', d: 'M50,18 L50,29 M47,26 L50,29 L53,26', dash: true, accent: true }],
  },
  // Von vorn auf dem Stuhl: Oberschenkel zeigen zur Kamera, ein Fuss wandert nach aussen.
  'hip-ir': {
    h: [50, 13], n: [50, 21], p: [50, 42],
    a1: [[59, 31], [58, 43]], a2: [[41, 31], [42, 43]],
    l1: [[59, 47], [71, 58]], l2: [[41, 47], [41, 63]],
    props: [{ k: 'rect', x: 36, y: 43, w: 28, h: 4, legs: true }, { k: 'line', d: 'M66,62 A18,18 0 0,0 79,51 M74.5,52 L79,51 L80,55.5', dash: true, accent: true }],
  },
  'wall-slide': {
    h: [50, 11], n: [50, 19], p: [49, 39],
    a1: [[60, 12.5], [64, 1.5]], a2: [[59, 11.5], [63.5, 0.5]],
    l1: [[50, 51.5], [49, 64]], l2: [[48, 51.5], [46, 64]],
    props: [{ k: 'rect', x: 66, y: -4, w: 4, h: 68 }, { k: 'line', d: 'M77,24 L77,8 M74,11 L77,8 L80,11', dash: true, accent: true }],
  },
  'roller-extension': {
    h: [21, 57], n: [29, 54], p: [53, 60], t: [41, 50],
    a1: [[23, 44], [17, 53]], a2: [[25, 43.5], [19, 52]],
    l1: [[65, 46], [73, 63]], l2: [[66, 47], [75, 64]],
    props: [{ k: 'circle', x: 36, y: 59.5, r: 4 }, { k: 'line', d: 'M30,33 A18,18 0 0,0 12,42 M12.5,37 L12,42 L16.5,41', dash: true, accent: true }],
  },
  'hip-flexor-edge': {
    h: [14, 38], n: [22, 41], p: [46, 41],
    a1: [[31, 35], [39, 29]], a2: [[30, 34], [38, 28]],
    l1: [[58, 48], [62, 61]], l2: [[41, 28], [52, 34]],
    props: [{ k: 'rect', x: 8, y: 44, w: 41, h: 5, legs: true }, { k: 'line', d: 'M72,46 L72,58 M69,55 L72,58 L75,55', dash: true, accent: true }],
  },
  'doorway-hamstring': {
    h: [25, 60], n: [33, 61], p: [57, 61],
    a1: [[43, 62], [54, 63]], a2: [[43, 63], [54, 64]],
    l1: [[60, 44], [62, 27]], l2: [[74, 62], [91, 63]],
    props: [{ k: 'rect', x: 64, y: -4, w: 4, h: 68 }, { k: 'line', d: 'M36,50 L48,50 M45,47 L48,50 L45,53', dash: true, accent: true }],
  },
  'chair-lat': {
    h: [66, 55], n: [59, 51], p: [40, 45],
    a1: [[69, 43], [66, 32]], a2: [[71, 43], [68, 32]],
    l1: [[39, 63], [22, 64]], l2: [[41, 63], [24, 64]],
    props: [{ k: 'rect', x: 66, y: 45, w: 22, h: 4, legs: true }, { k: 'line', d: 'M56,32 L56,43 M53,40 L56,43 L59,40', dash: true, accent: true }],
  },
  'knee-to-wall': {
    h: [67, 15], n: [65, 23], p: [63, 43],
    a1: [[70, 33], [77, 25]], a2: [[71, 32], [77, 23]],
    l1: [[77, 50], [68, 63]], l2: [[53, 53.5], [42, 64]],
    props: [{ k: 'rect', x: 78, y: -2, w: 4, h: 66 }, { k: 'line', d: 'M68,64 L75,64', accent: true }, { k: 'line', d: 'M58,56 L68,53 M64,51 L68,53 L65.5,56.5', dash: true, accent: true }],
  },
  // ---------- Kraft und Rumpf, Ergänzungen ----------
  'db-press-single': {
    h: [50, 11], n: [50, 19], p: [50, 39],
    a1: [[59, 11], [60, 0]], a2: [[41, 28], [47, 37]],
    l1: [[53, 51.5], [55, 64]], l2: [[47, 51.5], [45, 64]],
    props: [{ k: 'db', x: 60, y: -1 }, { k: 'line', d: 'M71,24 L71,8 M68,11 L71,8 L74,11', dash: true, accent: true }],
  },
  'single-leg-rdl': {
    h: [70, 29], n: [62, 32], p: [42, 38],
    a1: [[62, 43], [62, 54]], a2: [[60, 42], [56, 51]],
    l1: [[47, 50.5], [45, 64]], l2: [[28.5, 36], [15, 34]],
    props: [{ k: 'db', x: 62, y: 56, v: true }, { k: 'line', d: 'M77,14 A24,24 0 0,1 83,30 M79.5,27.5 L83,30 L85,26', dash: true, accent: true }],
  },
  'med-ball-throw': {
    h: [47, 12], n: [46, 20], p: [43, 40],
    a1: [[55, 13], [63, 6]], a2: [[54, 12], [62, 5]],
    l1: [[48, 52], [47, 64]], l2: [[39, 52], [35, 64]],
    props: [{ k: 'circle', x: 66, y: 3, r: 4.5 }, { k: 'line', d: 'M72,24 L84,12 M79,12 L84,12 L84,17', dash: true, accent: true }],
  },
  // Hände auf der Bank, im höchsten Punkt kurz in der Luft.
  'explosive-pushup': {
    h: [66, 21.5], n: [59, 27], p: [39, 44.3],
    a1: [[62.5, 35.3], [66, 42.5]], a2: [[64.5, 35], [68, 42]],
    l1: [[28.3, 53.3], [17, 63]], l2: [[28.3, 54.3], [17, 64]],
    props: [{ k: 'rect', x: 57, y: 48, w: 22, h: 4, legs: true }, { k: 'line', d: 'M86,46 L86,32 M83,35 L86,32 L89,35', dash: true, accent: true }],
  },
  'plank-march': {
    h: [75, 48], n: [68, 52], p: [44, 55],
    a1: [[68, 63], [79, 63]], a2: [[69, 63.5], [80, 64]],
    l1: [[30.5, 55], [16, 53]], l2: [[31, 60], [16, 64]],
    props: [{ k: 'line', d: 'M12,49 L12,40 M9,43 L12,40 L15,43', dash: true, accent: true }],
  },
}

/** Skizze der Finger-Sehnengleit-Übung: gestreckt, Haken, Faust. */
function TendonGlides() {
  return (
    <>
      {glideHand(22, 'flat')}
      {glideHand(50, 'hook')}
      {glideHand(78, 'fist')}
      <path d="M31,40 L39,40" className="sk-accent dash" />
      <path d="M59,40 L67,40" className="sk-accent dash" />
    </>
  )
}

/** Finger Curls an der Leiste, Seitenansicht: Fingerspitze bleibt an der Kante, der Finger krümmt sich und zieht die Hand hoch (t 0 = gestreckt, 1 = gekrümmt). */
export const fingerCurl = (t: number, hint = false) => {
  const l = (a: number, b: number) => a + (b - a) * t
  const tip = [56, 15]
  const mid = [l(54, 47), l(23, 18)]
  const base = [l(52, 48), l(31, 25)]
  const [bx, by] = base
  return (
    <g>
      <rect x={56} y={15} width={34} height={8} rx={1.5} className="sk-prop" />
      <line x1={bx - 1} y1={by + 10} x2={bx - 3} y2={64} className="sk-limb" />
      <rect x={bx - 5} y={by} width={9} height={12} rx={3} className="sk-body" />
      <path d={`M${tip.join(',')} L${mid.join(',')} L${bx},${by + 0.5}`} className="sk-limb thin sk-active" />
      {hint && <path d="M36,46 L36,34" className="sk-accent dash" />}
      {hint && <path d="M33,37 L36,33.5 L39,37" className="sk-accent" />}
    </g>
  )
}

/** Unterarmdrehung mit Hammer, Blick auf die Faust (t 0 = Stiel nach links, 1 = nach rechts). */
export const hammerTurn = (t: number, hint = false) => (
  <g>
    <g transform={`rotate(${-80 + 160 * t} 50 46)`}>
      <line x1={50} y1={52} x2={50} y2={14} className="sk-prop thick" />
      <rect x={42} y={8} width={16} height={7} rx={1.5} className="sk-prop-fill" />
    </g>
    <circle cx={50} cy={46} r={7} className="sk-body" />
    {hint && <path d="M16,34 A36,36 0 0,1 84,34" className="sk-accent dash" />}
  </g>
)

/** Kunststoffring in der Hand drücken (t 0 = offen, 1 = gedrückt). */
export const ringSqueeze = (t: number, hint = false) => {
  const ry = 11 - 6 * t
  const cy = 26 + 3 * t
  return (
    <g transform="translate(50,0)">
      <ellipse cx={0} cy={cy} rx={11 + 2 * t} ry={ry} className="sk-ring" />
      <rect x={-9} y={34} width={18} height={20} rx={5} className="sk-body" />
      <line x1={-4} y1={60} x2={-4} y2={54} className="sk-limb" />
      <line x1={4} y1={60} x2={4} y2={54} className="sk-limb" />
      {[-6, -2, 2, 6].map((f) => (
        <path key={f} d={`M${f},34 L${f},${cy - ry + 1} Q${f},${cy - ry - 4} ${f * 0.6},${cy - ry + 3}`} className="sk-limb thin" />
      ))}
      <path d="M-9,40 Q-15,32 -12,26" className="sk-limb thin" />
      {hint && <path d="M18,18 L14,23 M18,40 L14,35" className="sk-accent" />}
    </g>
  )
}

/** Drahtring wird über einen gestreckten Finger gerollt (t 0 = Fingerspitze, 1 = Fingerwurzel). */
export const wireRing = (t: number, hint = false) => {
  const y = 14 + 16 * t
  return (
    <g transform="translate(50,0)">
      <rect x={-8} y={34} width={16} height={20} rx={5} className="sk-body" />
      <rect x={-8} y={28} width={16} height={9} rx={4} className="sk-body" />
      <line x1={-4} y1={60} x2={-4} y2={54} className="sk-limb" />
      <line x1={4} y1={60} x2={4} y2={54} className="sk-limb" />
      <line x1={-4} y1={30} x2={-4} y2={10} className="sk-limb thin sk-active" />
      <path d={`M-9,${y} q1.5,-3 3,0 q1.5,3 3,0 q1.5,-3 3,0 q1.5,3 3,0 q1.5,-3 3,0`} className="sk-wire" />
      <ellipse cx={-4} cy={y} rx={5} ry={2.2} className="sk-wire thin" />
      {hint && <path d="M8,12 L8,28" className="sk-accent dash" />}
      {hint && <path d="M5,25 L8,28.5 L11,25 M5,15 L8,11.5 L11,15" className="sk-accent" />}
    </g>
  )
}

/** Eine Hand der Sehnengleit-Übung (auch für die Animation). */
export const glideHand = (x: number, kind: 'flat' | 'hook' | 'fist') => (
    <g key={kind} transform={`translate(${x},0)`}>
      <rect x={-7} y={34} width={14} height={20} rx={4} className="sk-body" />
      <line x1={-4} y1={60} x2={-4} y2={54} className="sk-limb" />
      <line x1={4} y1={60} x2={4} y2={54} className="sk-limb" />
      {kind === 'flat' && [-5, -1.7, 1.7, 5].map((f) => <line key={f} x1={f} y1={34} x2={f} y2={16} className="sk-limb thin" />)}
      {kind === 'hook' && [-5, -1.7, 1.7, 5].map((f) => <path key={f} d={`M${f},34 L${f},24 Q${f},20 ${f + 0.01},28`} className="sk-limb thin" />)}
      {kind === 'fist' && <rect x={-7} y={26} width={14} height={9} rx={4} className="sk-body" />}
      {kind === 'hook' && [-5, -1.7, 1.7, 5].map((f) => <path key={`h${f}`} d={`M${f},24 Q${f + 0.5},19 ${f},28`} className="sk-limb thin" />)}
    </g>
)

const line = (a: P, b: P, cls: string) => <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={cls} />
const limb = (from: P, seg: [P, P] | undefined, cls: string) =>
  seg && <polyline points={`${from.join(',')} ${seg[0].join(',')} ${seg[1].join(',')}`} className={cls} />

function PropEl({ pr }: { pr: Prop }) {
  switch (pr.k) {
    case 'bar':
      return line([pr.x1 ?? 24, pr.y], [pr.x2 ?? 76, pr.y], 'sk-prop thick')
    case 'plate':
      return (
        <>
          <circle cx={pr.x} cy={pr.y} r={pr.r ?? 7} className="sk-plate" />
          <circle cx={pr.x} cy={pr.y} r={1.3} className="sk-prop-fill" />
        </>
      )
    case 'db':
      return pr.v ? (
        <g>
          <rect x={pr.x - 3} y={pr.y - 5} width={6} height={3} className="sk-prop-fill" />
          <rect x={pr.x - 3} y={pr.y + 2} width={6} height={3} className="sk-prop-fill" />
          {line([pr.x, pr.y - 3], [pr.x, pr.y + 3], 'sk-prop')}
        </g>
      ) : (
        <g>
          <rect x={pr.x - 5} y={pr.y - 3} width={3} height={6} className="sk-prop-fill" />
          <rect x={pr.x + 2} y={pr.y - 3} width={3} height={6} className="sk-prop-fill" />
          {line([pr.x - 3, pr.y], [pr.x + 3, pr.y], 'sk-prop')}
        </g>
      )
    case 'rect':
      return (
        <g>
          <rect x={pr.x} y={pr.y} width={pr.w} height={pr.h} rx={1} className="sk-prop-fill" />
          {pr.legs && (
            <>
              {line([pr.x + 3, pr.y + pr.h], [pr.x + 3, 64], 'sk-prop')}
              {line([pr.x + pr.w - 3, pr.y + pr.h], [pr.x + pr.w - 3, 64], 'sk-prop')}
            </>
          )}
        </g>
      )
    case 'line':
      return <path d={pr.d} className={`${pr.accent ? 'sk-accent' : 'sk-prop'} ${pr.dash ? 'dash' : ''}`} />
    case 'circle':
      return <circle cx={pr.x} cy={pr.y} r={pr.r} className={`${pr.accent ? 'sk-accent' : 'sk-prop'} ${pr.dash ? 'dash' : ''}`} />
  }
}

/** Schmale Yogamatte von oben, Knie und Arme dürfen darüber hinausragen. */
function YogaMat({ cross }: { cross: boolean }) {
  return (
    <g className="sk-mat" transform={cross ? 'translate(0 40) rotate(-90) translate(0 50)' : 'translate(50 31.5)'}>
      <rect x={-14} y={-37} width={28} height={74} rx={2} />
      <path d="M-14,-33 H14 M-14,33 H14" />
    </g>
  )
}

/** Skizze einer Übung. `id` = Skizzen-id aus der Übungsbibliothek, `mirror` spiegelt (z.B. Seitstütz links). */
export function Sketch({
  id,
  mirror,
  size = 96,
  className = '',
  pose: override,
  hideHints,
  children,
}: {
  id: string
  mirror?: boolean
  size?: number
  className?: string
  pose?: Pose // abweichende Pose (Animation)
  hideHints?: boolean // gestrichelte Bewegungspfeile weglassen (in der Animation überflüssig)
  children?: React.ReactNode // Ersatzinhalt statt Pose (z.B. animierte Hand)
}) {
  const base = override ?? POSES[id]
  const pose = base && hideHints ? { ...base, alt: undefined, props: base.props?.filter((p) => !('dash' in p && p.dash && p.accent) && !('hint' in p && p.hint)) } : base
  return (
    <svg className={`sketch ${className}`} viewBox="0 -6 100 74" width={size} height={(size * 74) / 100} role="img" aria-hidden="true">
      <g transform={mirror ? 'translate(100,0) scale(-1,1)' : undefined}>
        {children ? (
          <>
            {line([4, 64], [96, 64], 'sk-floor')}
            {children}
          </>
        ) : id === 'finger-curls-single' ? (
          <>
            {line([4, 64], [96, 64], 'sk-floor')}
            {fingerCurl(0.35, !hideHints)}
          </>
        ) : id === 'hammer-rotation' ? (
          <>
            {line([4, 64], [96, 64], 'sk-floor')}
            {hammerTurn(0.3, !hideHints)}
          </>
        ) : id === 'grip-ring' ? (
          <>
            {line([4, 64], [96, 64], 'sk-floor')}
            {ringSqueeze(0.2, !hideHints)}
          </>
        ) : id === 'wire-ring-roll' ? (
          <>
            {line([4, 64], [96, 64], 'sk-floor')}
            {wireRing(0.4, !hideHints)}
          </>
        ) : id === 'tendon-glides' ? (
          <>
            {line([4, 64], [96, 64], 'sk-floor')}
            <TendonGlides />
          </>
        ) : pose ? (
          <>
            {pose.mat && <YogaMat cross={pose.mat === 'cross'} />}
            {!pose.noFloor && line([4, 64], [96, 64], 'sk-floor')}
            {pose.props?.filter((p) => p.k === 'rect' || p.k === 'bar').map((pr, i) => <PropEl key={`b${i}`} pr={pr} />)}
            {limb(pose.n, pose.a2, 'sk-limb far')}
            {limb(pose.p, pose.l2, 'sk-limb far')}
            {pose.alt && <path d={`M${pose.n.join(',')} Q${pose.alt.join(',')} ${pose.p.join(',')}`} className="sk-accent dash" />}
            {pose.t ? <path d={`M${pose.n.join(',')} Q${pose.t.join(',')} ${pose.p.join(',')}`} className="sk-body-line" /> : line(pose.n, pose.p, 'sk-body-line')}
            {line(pose.h, pose.n, 'sk-limb')}
            {limb(pose.p, pose.l1, 'sk-limb')}
            {limb(pose.n, pose.a1, 'sk-limb')}
            <circle cx={pose.h[0]} cy={pose.h[1]} r={5} className="sk-head" />
            {pose.props?.filter((p) => p.k !== 'rect' && p.k !== 'bar').map((pr, i) => <PropEl key={`f${i}`} pr={pr} />)}
          </>
        ) : (
          <text x={50} y={40} textAnchor="middle" className="sk-missing">
            ?
          </text>
        )}
      </g>
    </svg>
  )
}

export const SKETCH_IDS = [...Object.keys(POSES), 'tendon-glides', 'finger-curls-single', 'grip-ring', 'wire-ring-roll', 'hammer-rotation']

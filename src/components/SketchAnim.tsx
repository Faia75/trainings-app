// Animierte Strichmännchen-Skizzen: zwischen der Grundpose (Sketch.tsx) und weiteren Posen hin und her.
// Jede Pose überschreibt nur, was sich bewegt. Zahlen in Pfaden (Requisiten) werden mit interpoliert.

import { useEffect, useRef, useState } from 'react'
import { POSES, Sketch, fingerCurl, hammerTurn, glideHand, ringSqueeze, wireRing, type P, type Pose } from './Sketch'

type Frame = Partial<Pose>
interface Anim {
  frames: Frame[] // zusätzliche Posen nach der Grundpose
  loop?: boolean // im Kreis (Armkreisen) statt hin und zurück
  move?: number // Sekunden pro Bewegung
  back?: number // Sekunden für den Rückweg zur Grundpose (z.B. langsam absenken), Standard = move
  steady?: boolean // gleichmässiges Tempo statt weich an- und auslaufend (Kreise)
  flat?: boolean // Blick von vorn oder oben: Gliedmassen verkürzen sich perspektivisch, Punkte einfach überblenden
  mid?: boolean // erste Zusatzpose ist nur Durchgang, dort nicht halten
  hold?: number // Sekunden halten in der Grundpose (Dehnposition)
  holdOther?: number // Sekunden halten in den anderen Posen
}

const mx = (pts: [P, P]): [P, P] => pts.map(([x, y]) => [100 - x, y]) as [P, P]

/** Hand beschreibt neben dem Körper einen Kreis (von vorn gesehen). */
const circle = (i: number): Frame => {
  const w = (i / 8) * 2 * Math.PI
  const hand: P = [69 + 4 * Math.sin(w), 18 - 8 * Math.cos(w)]
  const elbow: P = [(50 + hand[0]) / 2, (18 + hand[1]) / 2]
  return { a1: [elbow, hand], a2: mx([elbow, hand]) }
}

export const ANIMS: Record<string, Anim> = {
  // ---------- Mobilität ----------
  'arm-circles': { loop: true, steady: true, flat: true, move: 0.32, hold: 0, holdOther: 0, frames: [1, 2, 3, 4, 5, 6, 7].map(circle) },
  'shoulder-cars': { loop: true, steady: true, move: 1.4, hold: 0, holdOther: 0, frames: [{ a1: [[40, 19], [30, 18]] }, { a1: [[50, 29], [50, 39]] }, { a1: [[60, 19], [70, 18]] }] },
  'dislocates': {
    mid: true,
    move: 1.1,
    frames: [
      { a1: [[51, 8], [52, -2]], a2: [[51, 8], [52, -2]], props: [{ k: 'circle', x: 52, y: -2, r: 2.6, accent: true }] },
      { a1: [[42, 26], [34, 33]], a2: [[42, 26], [34, 33]], props: [{ k: 'circle', x: 34, y: 33, r: 2.6, accent: true }] },
    ],
  },
  'cat-cow': { hold: 0.8, holdOther: 0.8, move: 1.6, frames: [{ t: [51, 54], h: [77, 37] }] },
  'thread-needle': { hold: 1, frames: [{ h: [64, 53], n: [57, 50], a1: [[58, 40], [60, 29]] }] },
  'open-book': { flat: true, hold: 1, frames: [{ a2: [[27, 51], [28, 61]] }] },
  'worlds-greatest': { hold: 0.8, frames: [{ h: [67, 35], n: [60, 39], a1: [[62, 46], [57, 52]] }] },
  'ninety-ninety': {
    flat: true,
    mid: true,
    move: 0.9,
    hold: 0.8,
    holdOther: 0.8,
    frames: [
      { l1: [[58, 43], [57, 63]], l2: [[38, 43], [38, 62]], props: [{ k: 'line', d: 'M58,43 L57,63', accent: true }] },
      { l1: [[32, 58], [44, 63]], l2: [[70, 60], [82, 52]], props: [{ k: 'line', d: 'M32,58 L44,63', accent: true }] },
    ],
  },
  'deep-squat': {
    hold: 1.2,
    frames: [{ h: [52, 10], n: [51, 18], p: [48, 38], a1: [[57, 25], [65, 22]], a2: [[56, 26], [64, 23]], l1: [[52, 51], [55, 64]], l2: [[51, 51], [54, 64]] }],
  },
  // Vorübungen Frosch & Pancake
  'adductor-rock': { flat: true, move: 1.4, frames: [{ h: [50, 24], n: [50, 32], p: [50, 52], a1: [[56, 23], [58, 14]], a2: [[44, 23], [42, 14]], l1: [[70, 50], [90, 46]], l2: [[39, 54], [38, 62]] }] },
  cossack: {
    flat: true,
    move: 1.3,
    frames: [
      {
        h: [50, 10], n: [50, 18], p: [50, 38],
        a1: [[56, 28], [54, 38]], a2: [[44, 28], [46, 38]],
        l1: [[64, 51], [80, 64]], l2: [[36, 51], [21, 64]],
        props: [{ k: 'line', d: 'M80,64 L81,63', accent: true }],
      },
    ],
  },
  'frog-rock': { flat: true, move: 1.4, hold: 1.2, frames: [{ h: [50, 20], n: [50, 29], p: [50, 51], a1: [[57, 22], [58, 13]], a2: [[43, 22], [42, 13]] }] },
  butterfly: { flat: true, hold: 1.2, frames: [{ l1: [[66, 45], [53, 61]], l2: [[34, 45], [47, 61]] }] },
  'half-frog': { flat: true, hold: 1.2, frames: [{ l1: [[66, 50], [67, 63]] }] },
  'straddle-fold-flat': { hold: 1.8, move: 1.4, frames: [{ h: [50, 0], n: [49, 8], a1: [[55, 18], [54, 28]], a2: [[43, 18], [44, 28]] }] },
  'wall-frog': { flat: true, hold: 1.6, frames: [{ l1: [[60, 32], [64, 12]], l2: [[40, 32], [36, 12]] }] },
  'wall-straddle': { hold: 1.6, frames: [{ l1: [[52, 18], [53, -4]], l2: [[48, 18], [47, -4]] }] },
  // ---------- Dehnen (Grundpose = gedehnt, wird länger gehalten) ----------
  'childs-lat': {
    hold: 1.8,
    frames: [{ h: [81, 42], n: [73, 44], p: [45, 45], t: [59, 44], a1: [[75.5, 53], [78, 62]], a2: [[77, 54], [80, 64]] }],
  },
  'doorway-pec': { hold: 1.8, frames: [{ h: [52, 11], n: [50, 19], p: [48, 39], a2: [[49, 29], [52, 38]] }] },
  'forearm-flex': { hold: 1.8, frames: [{ h: [58, 19], n: [56, 26], p: [52, 43], a1: [[59, 45], [62, 63]], a2: [[61, 45], [64, 64]] }] },
  'forearm-ext': { hold: 1.8, frames: [{ h: [58, 19], n: [56, 26], p: [52, 43], a1: [[59, 45], [62, 62]], a2: [[61, 45], [64, 63]] }] },
  'hip-flexor': { hold: 1.8, frames: [{ h: [42, 18], n: [42, 25], p: [40, 44], a1: [[43, 14], [44, 4]], a2: [[47, 35], [41, 43]] }] },
  frog: { flat: true, hold: 1.8, frames: [{ h: [50, 6], n: [50, 15], p: [50, 36], a1: [[58, 19], [58, 7]], a2: [[42, 19], [42, 7]] }] },
  'pigeon': { hold: 1.8, move: 1.4, frames: [{ h: [75, 52], n: [67, 50], p: [47, 55], a1: [[75, 58], [85, 63]], a2: [[74, 59], [84, 64]] }] },
  pancake: { flat: true, hold: 1.8, frames: [{ h: [50, 24], n: [50, 32], a1: [[57, 44], [60, 58]], a2: [[43, 44], [40, 58]] }] },
  hamstring: { hold: 1.8, frames: [{ h: [48, 12], n: [47, 19], a1: [[52, 30], [47, 38]], a2: [[50, 30], [46, 38]] }] },
  'quad-stretch': { hold: 1.8, frames: [{ a1: [[47, 29], [47, 39]], l2: [[49, 51.5], [48, 64]] }] },
  calf: { hold: 1.8, frames: [{ h: [61, 15], n: [57, 21], p: [46, 39], a1: [[66, 23], [77, 22]], a2: [[65, 25], [76, 24]] }] },
  cobra: {
    hold: 1.8,
    frames: [{ h: [74, 57], n: [66, 60], p: [42, 62], t: [54, 61], a1: [[60, 55], [65, 63]], a2: [[62, 55], [67, 64]] }],
  },
  // ---------- Kraft ----------
  // Grundpose = oben (Kinn über der Stange), Bewegung bis in den gestreckten Hang.
  'weighted-pullup': {
    move: 2,
    back: 1,
    hold: 0.5,
    holdOther: 0.5,
    frames: [
      {
        h: [50, 16], n: [50, 24], p: [50, 45],
        a1: [[56, 14], [61, 4]], a2: [[44, 14], [39, 4]],
        l1: [[53, 57], [49, 66]], l2: [[47, 57], [51, 66]],
        props: [{ k: 'bar', y: 4 }, { k: 'line', d: 'M50,45 L50,51' }, { k: 'rect', x: 45, y: 51, w: 10, h: 6 }],
      },
    ],
  },
  bench: { move: 1, back: 1, frames: [{ a1: [[53, 46], [54, 36]], a2: [[54, 46.5], [55, 36]], props: [{ k: 'rect', x: 30, y: 44, w: 44, h: 4, legs: true }, { k: 'plate', x: 54, y: 35 }] }] },
  deadlift: {
    move: 1,
    back: 2,
    frames: [
      {
        h: [51, 9], n: [50, 17], p: [48, 37],
        a1: [[50, 27], [50, 37]], a2: [[49, 27], [49, 37]],
        l1: [[49, 50.5], [46, 64]], l2: [[48, 51], [45, 64]],
        props: [{ k: 'plate', x: 50, y: 38, r: 9 }],
      },
    ],
  },
  squat: {
    move: 1,
    back: 2,
    frames: [
      {
        h: [51, 9], n: [48, 16], p: [46, 37],
        a1: [[42, 22], [47, 15]], a2: [[43, 23], [48, 16]],
        l1: [[48, 51], [50, 64]], l2: [[47, 51], [49, 64]],
        props: [{ k: 'plate', x: 47, y: 15, r: 7 }],
      },
    ],
  },
  'belt-squat': {
    move: 1,
    back: 2,
    frames: [
      {
        h: [52, 10], n: [50, 17], p: [45, 35],
        a1: [[55, 25], [62, 26]], a2: [[54, 26], [61, 27]],
        l1: [[50, 46], [52, 56]], l2: [[49, 47], [51, 56]],
        props: [{ k: 'rect', x: 44, y: 56, w: 18, h: 8 }, { k: 'line', d: 'M45,35 L45,45', accent: true }, { k: 'rect', x: 38, y: 45, w: 14, h: 6 }],
      },
    ],
  },
  'db-row': { frames: [{ a1: [[57, 38], [57, 48]], props: [{ k: 'rect', x: 18, y: 45, w: 46, h: 4, legs: true }, { k: 'db', x: 57, y: 50, v: true }] }] },
  'side-er': { move: 1.2, frames: [{ a1: [[40, 52], [48, 58]], props: [{ k: 'db', x: 49, y: 59 }] }] },
  ohp: {
    move: 2,
    back: 1,
    frames: [
      {
        a1: [[47, 34], [52, 23]], a2: [[48.5, 33], [53, 22]],
        props: [{ k: 'rect', x: 37, y: 47, w: 22, h: 4, legs: true }, { k: 'line', d: 'M39,47 L34,20' }, { k: 'plate', x: 52.5, y: 22, r: 5 }],
      },
    ],
  },
  'dips': { move: 1, back: 2, frames: [{ h: [54, 0], n: [52, 8], p: [50, 29], a1: [[53, 24], [53, 40]], a2: [[52, 24], [52, 40]], l1: [[47, 41], [37, 45]], l2: [[48, 42], [38, 47]] }] },
  pushup: {
    frames: [{ h: [78, 54], n: [70, 57], p: [44, 59], a1: [[63, 56], [70, 64]], a2: [[65, 57], [72, 64]], l1: [[31, 61], [17, 63]], l2: [[31, 62], [17, 64]] }],
  },
  'bss': {
    move: 1,
    back: 2.5,
    frames: [
      {
        h: [47, 9], n: [47, 16], p: [46, 36],
        a1: [[48, 26], [48, 36]], a2: [[46, 26], [46, 36]],
        l1: [[57, 48], [60, 64]], l2: [[38, 53], [24, 47]],
        props: [{ k: 'rect', x: 12, y: 48, w: 20, h: 4, legs: true }, { k: 'db', x: 48, y: 38, v: true }],
      },
    ],
  },
  'reverse-wrist': { move: 1.4, back: 0.9, frames: [{ props: [{ k: 'rect', x: 24, y: 46, w: 18, h: 4, legs: true }, { k: 'line', d: 'M60,41 L66,47', accent: true }, { k: 'plate', x: 68, y: 46, r: 4 }] }] },
  'step-down': {
    flat: true,
    move: 1,
    back: 3,
    frames: [
      {
        h: [45, 3], n: [45, 11], p: [45, 31],
        a1: [[55, 21], [49, 30]], a2: [[35, 21], [41, 30]],
        l1: [[43, 43], [42, 54]], l2: [[53, 42], [56, 53]],
        props: [{ k: 'rect', x: 30, y: 54, w: 20, h: 10 }, { k: 'line', d: 'M37,31 L53,31', accent: true }],
      },
    ],
  },
  'reverse-nordic': {
    move: 1.4,
    back: 3.5,
    frames: [{ h: [52, 17], n: [52, 25], p: [52, 45], a1: [[58, 30], [53, 34]], a2: [[57, 31], [52, 35]] }],
  },
  'ankle-band-mob': { hold: 1, frames: [{ h: [48, 8], n: [46, 16], p: [42, 36], a1: [[52, 25], [57, 42]], a2: [[50, 26], [55, 43]], l1: [[58, 47], [56, 64]] }] },
  'tib-raise': {
    move: 1.4,
    back: 0.7,
    frames: [{ props: [{ k: 'rect', x: 30, y: -2, w: 4, h: 66 }, { k: 'line', d: 'M55,63 L62,63', accent: true }] }],
  },
  // ---------- Rumpf ----------
  jackknife: {
    move: 0.8,
    frames: [{ h: [14, 60], n: [21, 61], p: [47, 61], a1: [[12, 59], [4, 58]], a2: [[12, 60], [4, 59]], l1: [[62, 62], [78, 62]], l2: [[62, 63], [78, 63]] }],
  },
  'side-plank': { hold: 1.8, frames: [{ p: [44, 57], l1: [[30, 60], [16, 62]], l2: [[30, 61], [16, 63]] }] },
  'l-sit': { hold: 1.8, frames: [{ l1: [[51, 55], [51, 66]], l2: [[49, 55], [49, 66]] }] },
  'toes-to-bar': { move: 0.9, frames: [{ h: [50, 16], p: [50, 44], l1: [[51, 55], [51, 66]], l2: [[49, 55], [49, 66]] }] },
  swimmer: { loop: true, move: 0.35, hold: 0, holdOther: 0, frames: [{ a1: [[77, 61], [88, 63]], a2: [[77, 54], [88, 50]], l1: [[31, 62], [19, 63]], l2: [[31, 58], [19, 54]] }] },
  'mountain-climber': {
    loop: true,
    move: 0.2,
    hold: 0,
    holdOther: 0,
    // In der Mitte kommt die Hüfte leicht hoch, damit beide Füsse über dem Boden bleiben.
    frames: [
      { p: [47, 48], l1: [[47, 61], [32, 62]], l2: [[46, 61], [31, 63]] },
      { l1: [[32, 57], [18, 63]], l2: [[60, 56], [52, 62]] },
      { p: [47, 48], l1: [[46, 61], [31, 62]], l2: [[47, 61], [32, 63]] },
    ],
  },
  plank: { hold: 1.8, frames: [{ p: [45, 59], l1: [[31, 61.5], [16, 63]], l2: [[31, 62], [16, 64]] }] },
  'l-sit-floor': { hold: 1.4, frames: [{ l1: [[58, 42], [64, 50]], l2: [[58, 43], [64, 51]] }] },
  'reverse-crunch': { move: 2, back: 1, frames: [{ p: [46, 61], t: [59, 62], l1: [[36, 48], [24, 61]], l2: [[37, 49], [25, 62]] }] },
  'row-crunch': { move: 0.8, frames: [{ h: [35, 32], n: [39, 40], l1: [[53, 42], [59, 52]], l2: [[54, 43], [60, 53]], a1: [[49, 40], [58, 38]], a2: [[48, 41], [57, 39]] }] },
  // ---------- Ergänzungen ----------
  'wrist-circles': {
    loop: true,
    steady: true,
    move: 0.35,
    hold: 0,
    holdOther: 0,
    frames: ['M66,26 L75,26', 'M66,26 L73,31', 'M66,26 L71,26'].map((d) => ({ props: [{ k: 'line', d, accent: true }] })),
  },
  'blackroll-quad': {
    move: 2,
    frames: [{ h: [70, 47], n: [63, 51], p: [38, 53], l1: [[23, 55], [6, 57]], l2: [[23, 56], [6, 58]], props: [{ k: 'circle', x: 34, y: 59.5, r: 4 }] }],
  },
  'figure-four': { hold: 1.8, frames: [{ a1: [[36, 60], [48, 63]], a2: [[37, 61], [49, 64]], l1: [[70, 58], [64, 46]], l2: [[64, 45], [76, 60]] }] },
  'single-leg-stand': { move: 1, hold: 1.6, holdOther: 1.8, frames: [{ h: [45.2, 12.4] }] },
  'calf-raise': {
    move: 3,
    back: 1.2,
    hold: 1,
    frames: [
      {
        h: [48, 11], n: [48, 19], p: [46, 38],
        a1: [[57, 25], [67, 20]], a2: [[56, 26], [67, 22]],
        l1: [[46, 49], [45, 60]], l2: [[45, 49], [44, 60]],
        props: [{ k: 'rect', x: 48, y: 58, w: 20, h: 6 }, { k: 'rect', x: 68, y: -2, w: 4, h: 66 }, { k: 'line', d: 'M45,60 L54,57', accent: true }],
      },
    ],
  },
  'soleus-raise': {
    move: 2.5,
    back: 1.2,
    hold: 0.8,
    frames: [{ a1: [[42, 33], [50, 41]], a2: [[41, 34], [49, 42]], l1: [[54, 45], [53, 61]], l2: [[53, 46], [52, 61]], props: [{ k: 'rect', x: 22, y: 46, w: 18, h: 4, legs: true }, { k: 'plate', x: 53, y: 39, r: 5 }, { k: 'line', d: 'M53,61 L62,63', accent: true }] }],
  },
  'wall-sit': { hold: 3, frames: [{ h: [38, 5], n: [37, 13], p: [37, 33], a1: [[42, 23], [44, 33]], a2: [[41, 24], [43, 34]], l1: [[51, 45.6], [56, 64]], l2: [[50, 46], [55, 64]] }] },
  'wall-sit-extension': { move: 2, back: 2, hold: 1, holdOther: 0.4, frames: [{ l1: [[56, 45], [56, 64]] }] },
  'short-step-lunge': {
    move: 1,
    back: 3,
    frames: [{ h: [47, 7.5], n: [46, 15.5], p: [45.5, 36.5], a1: [[41.3, 26], [49, 34.5]], a2: [[40, 26.5], [47, 35.5]], l1: [[55, 49], [57, 63]], l2: [[40.6, 51.7], [31, 63.5]] }],
  },
  'assisted-sissy-squat': {
    move: 2,
    back: 3,
    frames: [
      {
        h: [54, -1], n: [54, 7], p: [54.3, 29.7],
        a1: [[60.6, 17.0], [71, 23]], a2: [[62.2, 15.7], [71, 25]],
        l1: [[56.8, 45.5], [53, 60]], l2: [[55.5, 45.8], [51.8, 60.6]],
        props: [{ k: 'rect', x: 72, y: -2, w: 4, h: 66 }, { k: 'line', d: 'M53,60 L61,63', accent: true }],
      },
    ],
  },
  'single-leg-bear-squat': {
    move: 1,
    back: 3,
    frames: [{ h: [71.3, 46.4], n: [64, 43.2], p: [43, 34], a1: [[67.5, 53.8], [73, 64]], a2: [[69.5, 53.4], [75, 64]], l1: [[41, 49.5], [34, 63]], l2: [[51, 47.5], [38.5, 48]] }],
  },
  'hip-abduction': { move: 2, back: 1.2, hold: 0.8, frames: [{ l1: [[72, 59], [90, 61]] }] },
  copenhagen: { hold: 2, frames: [{ p: [45, 55], l1: [[31, 51], [17, 47]], l2: [[31, 59], [18, 63]] }] },
  rdl: {
    move: 1.2,
    back: 3,
    frames: [
      {
        h: [48, 9], n: [47, 17], p: [45, 38],
        a1: [[48, 27], [49, 36]], a2: [[47, 27], [48, 36]],
        l1: [[47, 51], [46, 64]], l2: [[46, 51], [45, 64]],
        props: [{ k: 'plate', x: 49, y: 38, r: 7 }],
      },
    ],
  },
  'wrist-curl-ecc': { move: 3, back: 0.8, frames: [{ props: [{ k: 'rect', x: 24, y: 46, w: 18, h: 4, legs: true }, { k: 'line', d: 'M60,41 L66,47', accent: true }, { k: 'plate', x: 69, y: 44, r: 4 }] }] },
  'scap-pullup': { move: 1.2, hold: 1, frames: [{ h: [50, 18], n: [50, 25], p: [50, 46], a1: [[55.5, 14.5], [61, 4]], a2: [[44.5, 14.5], [39, 4]], l1: [[53, 58], [49, 67]], l2: [[47, 58], [51, 67]] }] },
  ytw: {
    loop: true,
    flat: true,
    move: 0.9,
    hold: 1,
    holdOther: 1,
    frames: [
      { a1: [[61, 23], [72, 23]], a2: mx([[61, 23], [72, 23]]) },
      { a1: [[59, 29], [65, 19]], a2: mx([[59, 29], [65, 19]]) },
    ],
  },
  'pushup-plus': { move: 1.2, hold: 1, frames: [{ h: [77, 47], n: [70, 50], t: [57, 54], a1: [[70, 57], [70, 64]], a2: [[72, 57], [72, 64]] }] },
  // ---------- Hüfte aktiv, Schulter und Brustwirbelsäule ----------
  'hip-circles': { loop: true, steady: true, flat: true, move: 0.9, hold: 0, holdOther: 0, frames: [{ l1: [[61, 48], [64, 60]] }, { l1: [[52, 51.5], [53, 62]] }, { l1: [[55, 34], [55, 47]] }] },
  'wall-foot-raise': { flat: true, move: 1.6, back: 1.2, hold: 1.8, frames: [{ l1: [[54, 51], [55, 63]] }] },
  'front-leg-raise': { move: 1.6, back: 1.2, hold: 1.8, frames: [{ l1: [[45, 52.4], [46, 64]] }] },
  'straddle-lift': { flat: true, move: 1, back: 0.8, hold: 1, frames: [{ l1: [[70, 61], [90, 63]], l2: [[30, 61], [10, 63]] }] },
  'pancake-gm': {
    flat: true,
    move: 1.6,
    back: 2.6,
    hold: 1,
    frames: [{ h: [50, 24], n: [50, 32], a1: [[60, 40], [54, 45]], a2: [[40, 40], [46, 45]], props: [{ k: 'plate', x: 50, y: 45, r: 5 }] }],
  },
  'hip-ir': { move: 1.2, hold: 1.8, frames: [{ l1: [[59, 47], [59, 63]] }] },
  'wall-slide': { move: 1.6, hold: 1.2, frames: [{ a1: [[61, 23.5], [64, 12]], a2: [[60, 22.5], [63.5, 11]] }] },
  'roller-extension': {
    move: 1.6,
    hold: 1.4,
    frames: [{ h: [31, 38], n: [33, 46], t: [42, 57], a1: [[43, 41], [36, 33.5]], a2: [[44, 40], [37, 32.5]] }],
  },
  'hip-flexor-edge': { hold: 1.8, move: 1.4, frames: [{ l1: [[60, 41], [64, 54]] }] },
  'doorway-hamstring': {
    hold: 1.8,
    move: 1.4,
    frames: [{ h: [13, 60], n: [21, 61], p: [45, 61], a1: [[31, 62], [42, 63]], a2: [[31, 63], [42, 64]], l1: [[52, 45], [61, 30]], l2: [[62, 62], [79, 63]] }],
  },
  'chair-lat': { hold: 1.8, move: 1.4, frames: [{ h: [66, 37], n: [59, 41], p: [39.5, 45] }] },
  'knee-to-wall': { hold: 1.8, frames: [{ h: [59, 15], n: [57, 23], p: [55, 43], a1: [[66, 29], [77, 25]], a2: [[66, 27], [77, 23]], l1: [[70, 47.3], [68, 63]], l2: [[54, 57.5], [42, 64]] }] },
  // ---------- Kraft und Rumpf, Ergänzungen ----------
  'db-press-single': { move: 2, back: 1, frames: [{ a1: [[59, 27], [61, 16]], props: [{ k: 'db', x: 61, y: 15 }] }] },
  'single-leg-rdl': {
    move: 1.2,
    back: 3,
    frames: [
      {
        h: [48, 9], n: [46, 17], p: [45, 38],
        a1: [[48, 28], [49, 39]], a2: [[45, 28], [46, 38]],
        l1: [[47, 51], [45, 64]], l2: [[43, 51.5], [39, 63]],
        props: [{ k: 'db', x: 49, y: 41, v: true }],
      },
    ],
  },
  // Punkte einfach überblenden, sonst knicken die Knie auf dem Weg ein.
  'explosive-pushup': {
    flat: true,
    steady: true,
    move: 0.25,
    back: 0.14,
    hold: 0.12,
    holdOther: 0,
    frames: [
      { h: [69, 26], n: [62, 31], p: [40.5, 46.4], a1: [[64, 39.8], [66, 48]], a2: [[66, 39.8], [68, 48]], l1: [[29.2, 54.4], [17, 63]], l2: [[29.2, 55.4], [17, 64]], props: [{ k: 'rect', x: 57, y: 48, w: 22, h: 4, legs: true }] },
      { h: [72.8, 31.8], n: [65.7, 36.3], p: [42.3, 49.2], a1: [[59.8, 42.9], [66, 48]], a2: [[61.8, 43], [68, 48]], l1: [[30.1, 55.8], [17, 63]], l2: [[30.1, 56.8], [17, 64]], props: [{ k: 'rect', x: 57, y: 48, w: 22, h: 4, legs: true }] },
      { h: [75.5, 38], n: [68, 42], p: [43.7, 52.1], a1: [[59.2, 44], [66, 48]], a2: [[61, 44.5], [68, 48]], l1: [[30.8, 57.4], [17, 63]], l2: [[30.8, 58.4], [17, 64]], props: [{ k: 'rect', x: 57, y: 48, w: 22, h: 4, legs: true }] },
    ],
  },
  'med-ball-throw': {
    move: 1.2,
    back: 0.35,
    hold: 0.6,
    holdOther: 0.6,
    frames: [
      {
        h: [44, 15], n: [43, 23], p: [41, 43],
        a1: [[48, 33.5], [54, 25]], a2: [[47, 33], [53, 24]],
        l1: [[50, 52.5], [47, 64]], l2: [[41, 55.5], [35, 64]],
        props: [{ k: 'circle', x: 57, y: 22, r: 4.5 }],
      },
    ],
  },
  'plank-march': {
    loop: true,
    move: 0.3,
    hold: 0.3,
    holdOther: 0.2,
    frames: [{ l1: [[31, 59], [16, 63]] }, { l1: [[31, 59], [16, 63]], l2: [[30.5, 56], [16, 54]] }, { l1: [[31, 59], [16, 63]] }],
  },
}

export const hasAnim = (id: string) => id === 'tendon-glides' || id === 'finger-curls-single' || id === 'grip-ring' || id === 'wire-ring-roll' || id === 'hammer-rotation' || id in ANIMS

// ---------- Interpolation ----------

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const NUM = /-?\d+(\.\d+)?/g

function lerp(a: unknown, b: unknown, t: number): unknown {
  if (b === undefined) return a
  if (a === undefined) return t < 0.5 ? undefined : b
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t
  if (typeof a === 'string' && typeof b === 'string') {
    const nb = b.match(NUM) ?? []
    const na = a.match(NUM) ?? []
    if (na.length !== nb.length) return t < 0.5 ? a : b
    let i = 0
    return a.replace(NUM, (m) => String(+(+m + (+nb[i++] - +m) * t).toFixed(2)))
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => lerp(x, b[i], t))
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const o: Record<string, unknown> = {}
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = lerp((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], t)
    return o
  }
  return t < 0.5 ? a : b
}

// Gelenke statt Punkte bewegen: Rumpf und Gliedmassen drehen sich und behalten ihre Länge, feste Hände und Füsse bleiben stehen.
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const dist = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1])
const angle = (a: P, b: P) => Math.atan2(b[1] - a[1], b[0] - a[0])

/** Endpunkt des Segments a0→a1, das sich auf kürzestem Weg zu b0→b1 dreht, angesetzt bei `root`. */
function swing(root: P, a0: P, a1: P, b0: P, b1: P, t: number): P {
  const from = angle(a0, a1)
  const turn = Math.atan2(Math.sin(angle(b0, b1) - from), Math.cos(angle(b0, b1) - from))
  const len = mix(dist(a0, a1), dist(b0, b1), t)
  return [root[0] + len * Math.cos(from + turn * t), root[1] + len * Math.sin(from + turn * t)]
}

/** Mittelgelenk, wenn Anfang und Ende feststehen. `side` = Richtung, in die Knie oder Ellbogen zeigen. */
function bend(root: P, end: P, upper: number, lower: number, side: number): P {
  const d = Math.max(0.01, dist(root, end))
  const u: P = [(end[0] - root[0]) / d, (end[1] - root[1]) / d]
  const x = d >= upper + lower ? (d * upper) / (upper + lower) : (upper ** 2 - lower ** 2 + d ** 2) / (2 * d)
  const y = Math.sqrt(Math.max(0, upper ** 2 - x ** 2)) * (d >= upper + lower ? 0 : side)
  return [root[0] + u[0] * x - u[1] * y, root[1] + u[1] * x + u[0] * y]
}

type Limb = [P, P]
function limbAt(root: P, a0: P, a: Limb, b0: P, b: Limb, t: number): Limb {
  if (dist(a[1], b[1]) < 1.5) {
    const cross = (r: P, l: Limb) => (l[1][0] - r[0]) * (l[0][1] - r[1]) - (l[1][1] - r[1]) * (l[0][0] - r[0])
    const ca = cross(a0, a)
    const cb = cross(b0, b)
    const end: P = [mix(a[1][0], b[1][0], t), mix(a[1][1], b[1][1], t)]
    return [bend(root, end, mix(dist(a0, a[0]), dist(b0, b[0]), t), mix(dist(...a), dist(...b), t), Math.sign(Math.abs(ca) > Math.abs(cb) ? ca : cb)), end]
  }
  const joint = swing(root, a0, a[0], b0, b[0], t)
  return [joint, swing(joint, a[0], a[1], b[0], b[1], t)]
}

/** Pose zwischen zwei Posen. */
export function between(a: Pose, b: Pose, t: number, flat?: boolean): Pose {
  const o = lerp(a, b, t) as Pose
  if (flat || t <= 0 || t >= 1) return o
  o.n = swing(o.p, a.p, a.n, b.p, b.n, t)
  o.h = swing(o.n, a.n, a.h, b.n, b.h, t)
  for (const k of ['a1', 'a2', 'l1', 'l2'] as const) {
    const root = k[0] === 'a' ? 'n' : 'p'
    if (a[k] && b[k]) o[k] = limbAt(o[root], a[root], a[k], b[root], b[k], t)
  }
  // Gewichte und Band bleiben in der Hand.
  o.props = o.props?.map((x, i) => {
    const pa = a.props?.[i]
    const pb = b.props?.[i]
    if (!pa || !pb || !a.a1 || !b.a1 || !o.a1) return x
    if (!(x.k === 'plate' || x.k === 'db' || x.k === 'circle') || pa.k !== x.k || pb.k !== x.k) return x
    // Zwei Hanteln: jede gehört zur näheren Hand.
    const key = a.a2 && b.a2 && o.a2 && dist([pa.x, pa.y], a.a2[1]) < dist([pa.x, pa.y], a.a1[1]) ? 'a2' : 'a1'
    const ha = a[key]![1]
    const hb = b[key]![1]
    if (dist([pa.x, pa.y], ha) > 6 || dist([pb.x, pb.y], hb) > 6) return x
    const hand = o[key]![1]
    return { ...x, x: hand[0] + mix(pa.x - ha[0], pb.x - hb[0], t), y: hand[1] + mix(pa.y - ha[1], pb.y - hb[1], t) }
  })
  return o
}

/** Zeitplan einer Animation: Liste von (Pose, Haltezeit), Bewegungszeit dazwischen. */
export function timeline(id: string) {
  const a = ANIMS[id]
  const base = POSES[id]
  // Hinweispfeile fallen weg, damit bewegte Requisiten in allen Posen an der gleichen Stelle der Liste stehen.
  const still = (p: Pose): Pose => ({ ...p, props: p.props?.filter((x) => !('dash' in x && x.dash && x.accent) && !('hint' in x && x.hint)) })
  const poses: Pose[] = [base, ...a.frames.map((f) => ({ ...base, ...f }))].map(still)
  const holds = [a.hold ?? 0.5, ...a.frames.map((_, i) => (a.mid && i === 0 ? 0 : (a.holdOther ?? 0.4)))]
  // Hin und zurück: 0,1,…,n,…,1 (als Kreis gelesen)
  const order = a.loop ? poses.map((_, i) => i) : [...poses.map((_, i) => i), ...poses.map((_, i) => i).slice(1, -1).reverse()]
  const move = a.move ?? 1
  // Sekunden von Schritt k zum nächsten: vorwärts `move`, zurück Richtung Grundpose `back`.
  const moves = order.map((i, k) => (!a.loop && order[(k + 1) % order.length] < i ? (a.back ?? move) : move))
  const total = order.reduce((s, i, k) => s + holds[i] + moves[k], 0)
  return { poses, holds, order, moves, total, flat: a.flat, steady: a.steady }
}

export function poseAt(id: string, sec: number): Pose {
  const { poses, holds, order, moves, total, flat, steady } = timeline(id)
  let t = sec % total
  for (let k = 0; k < order.length; k++) {
    const i = order[k]
    if (t < holds[i]) return poses[i]
    t -= holds[i]
    if (t < moves[k]) return between(poses[i], poses[order[(k + 1) % order.length]], steady ? t / moves[k] : ease(t / moves[k]), flat)
    t -= moves[k]
  }
  return poses[0]
}

/** Strichmännchen in Bewegung. Antippen hält an bzw. spielt weiter. */
/** Mit `still` steht zuerst nur das Bild da: Antippen startet die Animation, nochmals Antippen zeigt wieder das Bild. */
export function AnimatedSketch({ id, mirror, size = 260, speed = 1, still, className = '' }: { id: string; mirror?: boolean; size?: number; speed?: number; still?: boolean; className?: string }) {
  const [sec, setSec] = useState(0)
  const [playing, setPlaying] = useState(!still)
  const last = useRef<number | null>(null)
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const tick = (now: number) => {
      if (last.current != null) setSec((s) => s + ((now - last.current!) / 1000) * speed)
      last.current = now
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      last.current = null
    }
  }, [playing, speed])

  const cls = `anim ${className}`
  let content
  if (still && !playing) content = <Sketch id={id} mirror={mirror} size={size} className={cls} />
  else if (id === 'tendon-glides') {
    const steps = [['flat', 'gestreckt'], ['hook', 'Haken'], ['flat', 'gestreckt'], ['fist', 'Faust']] as const
    const [kind, label] = steps[Math.floor(sec / 2) % steps.length]
    content = (
      <Sketch id={id} size={size} className={cls}>
        {glideHand(50, kind)}
        <text x={50} y={6} textAnchor="middle" className="sk-label">
          {label}
        </text>
      </Sketch>
    )
  } else if (id === 'finger-curls-single') {
    const c = (sec % 3) / 3
    content = <Sketch id={id} size={size} className={cls}>{fingerCurl(c < 0.5 ? c * 2 : 2 - c * 2)}</Sketch>
  } else if (id === 'hammer-rotation') {
    content = <Sketch id={id} mirror={mirror} size={size} className={cls}>{hammerTurn((1 - Math.cos((sec / 5) * 2 * Math.PI)) / 2)}</Sketch>
  } else if (id === 'grip-ring') {
    const c = (sec % 1.1) / 1.1
    content = <Sketch id={id} size={size} className={cls}>{ringSqueeze(c < 0.5 ? c * 2 : 2 - c * 2)}</Sketch>
  } else if (id === 'wire-ring-roll') {
    const c = (sec % 1.4) / 1.4
    content = <Sketch id={id} size={size} className={cls}>{wireRing(c < 0.5 ? c * 2 : 2 - c * 2)}</Sketch>
  } else if (ANIMS[id]) content = <Sketch id={id} mirror={mirror} size={size} className={cls} pose={poseAt(id, sec)} hideHints />
  else content = <Sketch id={id} mirror={mirror} size={size} className={cls} />

  return (
    <button
      type="button"
      className="anim-wrap"
      onClick={() => {
        if (still) setSec(0)
        setPlaying((p) => !p)
      }}
      aria-label={playing ? 'Animation anhalten' : 'Animation abspielen'}
    >
      {content}
      <span className="anim-state">{playing ? '❚❚' : '▶'}</span>
    </button>
  )
}

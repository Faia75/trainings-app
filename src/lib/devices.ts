// Griffgeräte (Crimpblöcke) mit ihren Griffen, für Skizzen im Training und Referenzwerte pro Griff.
// Koordinaten in mm auf der Vorderseite (x nach rechts, y nach unten).
import type { Grip } from './types'

export type HoldKind = 'edge' | 'pocket' | 'pinch'
export interface Hold {
  id: string
  name: string
  kind: HoldKind
  sizeMm?: number // Tiefe der Leiste / des Lochs bzw. Breite des Pinch
  fingers?: number
  grip: Grip // übliche Griffart
  primary?: boolean // Half Crimp auf diesem Griff = Standard-Referenz im Fingerkraft-Profil
  shape:
    | { t: 'rect'; x: number; y: number; w: number; h: number }
    | { t: 'circle'; cx: number; cy: number; r: number }
    | { t: 'edge'; side: 'top' | 'bottom' | 'left' | 'right' } // Pinch über eine Aussenkante
    | { t: 'span'; x1: number; y1: number; x2: number; y2: number } // Pinch zwischen zwei Punkten
  hint?: string
}
export interface GripDevice {
  id: string
  name: string
  w: number
  h: number
  depth: number
  holds: Hold[]
  note?: string
}

export const DEVICES: GripDevice[] = [
  {
    id: 'lb-cube',
    name: 'Linebreaker Cube',
    w: 101,
    h: 138,
    depth: 35,
    note: 'Gegriffene Seite zeigt nach oben, Zug über die Schlinge zum Bodenanker (Tindeq).',
    holds: [
      { id: 'p25', name: 'Loch 25 mm · 4 Finger', kind: 'pocket', sizeMm: 25, fingers: 4, grip: 'open hand', shape: { t: 'rect', x: 13.5, y: 12, w: 74, h: 23 } },
      { id: 'p29', name: 'Einfingerloch 29 mm', kind: 'pocket', sizeMm: 29, fingers: 1, grip: 'pocket', shape: { t: 'circle', cx: 27, cy: 63, r: 13 } },
      { id: 'p25-2', name: 'Zweifingerloch 25 mm', kind: 'pocket', sizeMm: 25, fingers: 2, grip: 'pocket', shape: { t: 'rect', x: 63, y: 45, w: 21, h: 40 } },
      { id: 'e15', name: 'Leiste 15 mm · 4 Finger', kind: 'edge', sizeMm: 15, fingers: 4, grip: 'half crimp', primary: true, shape: { t: 'rect', x: 13.5, y: 103, w: 74, h: 23 } },
      { id: 'pinch-w', name: 'Pinch schmal, quer (Kante 10 cm)', kind: 'pinch', sizeMm: 35, grip: 'pinch', shape: { t: 'edge', side: 'bottom' }, hint: 'Daumen vorne, Finger hinten über die 3,5 cm Dicke' },
      { id: 'pinch-l', name: 'Pinch schmal, längs (Kante 14 cm)', kind: 'pinch', sizeMm: 35, grip: 'pinch', shape: { t: 'edge', side: 'left' }, hint: 'Lange Seitenkante, Daumen vorne, Finger hinten' },
      { id: 'pinch-hole', name: 'Pinch Steg (Daumen im 29er-Loch)', kind: 'pinch', grip: 'pinch', shape: { t: 'span', x1: 0, y1: 63, x2: 14, y2: 63 }, hint: 'Daumen im Einfingerloch, Finger an der Seitenkante' },
      { id: 'pinch-mid', name: 'Pinch Mitte (29er- bis 2F-Loch)', kind: 'pinch', grip: 'pinch', shape: { t: 'span', x1: 40, y1: 65, x2: 63, y2: 65 }, hint: 'Daumen im Einfingerloch, Finger im Zweifingerloch' },
    ],
  },
  {
    id: 'cff-pocket-plus',
    name: 'Captain Fingerfood POCKET+',
    w: 110,
    h: 66,
    depth: 35,
    note: 'Ansicht von oben auf die Seite mit der grossen Mulde. Leisten an den 4 Längskanten: Block so drehen, dass die gewünschte Kante oben ist.',
    holds: [
      { id: 'e20', name: 'Leiste 20 mm', kind: 'edge', sizeMm: 20, fingers: 4, grip: 'half crimp', shape: { t: 'edge', side: 'top' }, hint: 'Block drehen, bis die 20-mm-Kante oben ist' },
      { id: 'e15', name: 'Leiste 15 mm', kind: 'edge', sizeMm: 15, fingers: 4, grip: 'half crimp', shape: { t: 'edge', side: 'top' }, hint: 'Block drehen, bis die 15-mm-Kante oben ist' },
      { id: 'e10', name: 'Leiste 10 mm', kind: 'edge', sizeMm: 10, fingers: 4, grip: 'half crimp', shape: { t: 'edge', side: 'top' }, hint: 'Block drehen, bis die 10-mm-Kante oben ist' },
      { id: 'e6', name: 'Leiste 6 mm', kind: 'edge', sizeMm: 6, fingers: 4, grip: 'half crimp', shape: { t: 'edge', side: 'top' }, hint: 'Block drehen, bis die 6-mm-Kante oben ist' },
      { id: 'pinch-open', name: 'Zange offen', kind: 'pinch', sizeMm: 66, grip: 'pinch', shape: { t: 'span', x1: 55, y1: 0, x2: 55, y2: 66 }, hint: 'Von oben greifen, Daumen vorne, Finger hinten über die volle Breite' },
      { id: 'pinch-incut', name: 'Zange hinterschnitten', kind: 'pinch', grip: 'pinch', shape: { t: 'span', x1: 40, y1: 13, x2: 40, y2: 53 }, hint: 'Daumen und Finger in die Mulde, hinterschnittene Ränder' },
      { id: 'jug', name: 'Jug (Mulde)', kind: 'pocket', fingers: 4, grip: 'open hand', shape: { t: 'rect', x: 12, y: 10, w: 86, h: 46 }, hint: 'Ganze Hand in die grosse Mulde, offen oder hinterschnitten' },
      { id: 'p2-6', name: '2-Finger-Loch 6/10 mm', kind: 'pocket', sizeMm: 6, fingers: 2, grip: 'pocket', shape: { t: 'rect', x: 12, y: 10, w: 14, h: 46 }, hint: 'Ende der Mulde, Block senkrecht' },
      { id: 'p2-15', name: '2-Finger-Loch 15/20 mm', kind: 'pocket', sizeMm: 15, fingers: 2, grip: 'pocket', shape: { t: 'rect', x: 84, y: 10, w: 14, h: 46 }, hint: 'Anderes Ende der Mulde, Block senkrecht' },
    ],
  },
]

// Eigene Crimpblöcke aus config.json (devices), vom Store bei jedem Laden gesetzt
let custom: GripDevice[] = []
export const setCustomDevices = (list?: GripDevice[]) => {
  custom = list ?? []
}
export const allDevices = () => [...DEVICES, ...custom.filter((c) => !DEVICES.some((d) => d.id === c.id))]
export const isBuiltIn = (id: string) => DEVICES.some((d) => d.id === id)
export const deviceById = (id?: string) => allDevices().find((d) => d.id === id)
export const holdOf = (device?: string, hold?: string) => deviceById(device)?.holds.find((h) => h.id === hold)
export const holdLabel = (device?: string, hold?: string) => {
  const d = deviceById(device)
  const h = holdOf(device, hold)
  return h ? `${d!.name}: ${h.name}` : undefined
}

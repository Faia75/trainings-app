// Linien-Symbole im gleichen Stil wie die Übungsskizzen: 24er-Raster, eine Strichstärke, keine Flächen.
import type { SessionType } from '../lib/types'

const PATHS = {
  today: 'M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  calendar: 'M4 6h16v14H4ZM4 10h16M8 3v4M16 3v4',
  record: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
  plan: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 1.6-2M4 12l1 1 1.6-2M4 18l1 1 1.6-2',
  chart: 'M4 20h16M7 20v-6M12 20V5M17 20v-9',
  compass: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM15.5 8.5l-2 5-5 2 2-5Z',
  boulder: 'M3 20h18L18 9l-6-5-6 4ZM12 4l1 7-7-3M13 11l5-2M13 11l-1 9',
  board: 'M7 3h11l-3 18H4ZM10 8h.01M14 7h.01M9 13h.01M13 12h.01M8 17h.01M12 17h.01',
  rope: 'M9 3h5.500A4.500 4.500 0 0 1 19 7.500c0 1-.3 1.800-.8 2.600l-4.400 8.300A4.700 4.700 0 0 1 5 16.200V7a4 4 0 0 1 4-4M5 8l3 7.500',
  campus: 'M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10',
  hand: 'M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8c0 4-2 7-5.5 7-3 0-4.300-1.500-7-6.500a1.500 1.500 0 0 1 2.500-1.500L8 14',
  block: 'M3 9h18v9H3ZM12 9V6a2 2 0 1 0-2-2M6 13.500h12',
  gauge: 'M4 18a9 9 0 1 1 16 0M12 14l4-5M12 14h.01',
  strength: 'M3 12h2M19 12h2M5 8v8M8 6v12M16 6v12M19 8v8M8 12h8',
  core: 'M3 18h18M5 15l3-3 8-1 4 4M8 12l-1 3M18.500 8.500a1.500 1.500 0 1 0 .01 0',
  mobility: 'M12 3.500a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600ZM12 9v6M12 11l-6 3M12 11l6 3M12 15l-7 4h14Z',
  stretch: 'M6 5a1.700 1.700 0 1 1 0 3.400A1.700 1.700 0 0 1 6 5ZM7 10l5 5 8 3M7 10l-1 8h6M7 10l7 2',
  book: 'M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2ZM12 6v14',
  technique: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16ZM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM12 12h.01',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6Z',
  physio: 'M12 4v16M4 12h16M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Z',
  rehab: 'M4.500 14.500l10-10a3.500 3.500 0 0 1 5 5l-10 10a3.500 3.500 0 0 1-5-5ZM9.500 9.500l5 5M12 12h.01',
  ride: 'M6 13a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM18 13a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM6 17l4-8h6l2 8M10 9l3 8h-7M16 9l-1-3h3',
  run: 'M15 3a1.700 1.700 0 1 1 0 3.400A1.700 1.700 0 0 1 15 3ZM13 8l-3 6 4 2 1 5M10 14l-2 4H4M13 8l-5 1-2 3M13 8l3 4h3',
  ski: 'M3 20l18-4M14 4a1.700 1.700 0 1 1 0 3.400A1.700 1.700 0 0 1 14 4ZM12 8l-3 4 4 2-1 4M12 8l4 3h3M17 8l3 9',
  mountain: 'M2 20h20L15 6l-4 7-2-3ZM13 10l2 2 2-2',
  dot: 'M12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z',
} as const
export type IconName = keyof typeof PATHS

export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg className="icon-line" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
)

const TYPE_ICON: Record<SessionType, IconName> = {
  boulder: 'boulder', board: 'board', finger: 'hand', technique: 'technique', rope: 'rope', strength: 'strength', campus: 'campus',
  mobility: 'mobility', stretch: 'stretch', prevention: 'shield', physio: 'physio', rehab: 'rehab',
  ride: 'ride', run: 'run', xcski: 'ski', skitour: 'ski', piste: 'ski', hike: 'mountain', other: 'dot',
}
export const TypeIcon = ({ type, size = 18 }: { type: SessionType; size?: number }) => <Icon name={TYPE_ICON[type] ?? 'dot'} size={size} />

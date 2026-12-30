// Schlichte Linien-Symbole der Menüleiste: 24er-Raster, eine Strichstärke, keine Flächen.

const PATHS = {
  today: 'M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  calendar: 'M4 6h16v14H4ZM4 10h16M8 3v4M16 3v4',
  record: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
  plan: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 1.6-2M4 12l1 1 1.6-2M4 18l1 1 1.6-2',
  chart: 'M4 20h16M7 20v-6M12 20V5M17 20v-9',
  compass: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM15.5 8.5l-2 5-5 2 2-5Z',
} as const
export type IconName = keyof typeof PATHS

export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg className="icon-line" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
)

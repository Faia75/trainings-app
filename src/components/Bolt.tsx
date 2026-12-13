/** Rotes Power-Symbol für Intervall-Einheiten. */
export function Bolt({ size = 14 }: { size?: number }) {
  return (
    <svg className="bolt" width={size} height={size} viewBox="0 0 24 24" aria-label="Intervall" role="img">
      <path d="M13.5 1 4 13.5h6.5L9 23l10-13h-6.8L13.5 1Z" fill="#ef4444" />
    </svg>
  )
}

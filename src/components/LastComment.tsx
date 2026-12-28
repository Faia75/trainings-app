import { shortDate } from '../lib/dates'

/** Eigene Notiz vom letzten Training dieser Art. */
export const LastComment = ({ c }: { c?: { text: string; date: string } }) =>
  c ? (
    <p className="last-comment">
      <b>Letztes Mal ({shortDate(c.date)}):</b> {c.text}
    </p>
  ) : null

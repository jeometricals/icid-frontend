import { Route } from 'lucide-react'
import CurbPickers from './CurbPickers'
import { LINE_BUTTON, TOOL_LINE } from './toolStyles'

export const CURB_HINT = 'Click along the curb. Enter or double-click to finish, Esc to cancel.'

/**
 * The toolbar's second line while a curb is drawn: its type and pay item (still to be changed), how many points so far, and
 * Finish (two points or more, as Enter) and Cancel (as Esc) at its right end, always in view.
 * Props: points (drawn so far), busy, onFinish, onCancel, and CurbPickers' type, onType, payItemId, onPayItem, lfItems.
 */
export default function CurbBar({ points, busy, onFinish, onCancel, ...pickers }) {
  return (
    <div data-testid="curb-drawing" className={`${TOOL_LINE} flex-nowrap border-gray-300 bg-gray-50`}>
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-medium" title={CURB_HINT}>
        <Route className="h-4 w-4" />Drawing a curb
      </span>
      <CurbPickers {...pickers} disabled={busy} compact />
      <span className="shrink-0 whitespace-nowrap text-xs text-gray-700" aria-live="polite">
        {points.length} point{points.length === 1 ? '' : 's'}
      </span>
      <span className="min-w-0 flex-1 truncate text-gray-600" title={CURB_HINT}>{CURB_HINT}</span>
      <button type="button" onClick={onFinish} disabled={busy || points.length < 2} className={`btn-primary shrink-0 ${LINE_BUTTON}`}>
        {busy ? 'Saving...' : 'Finish'}
      </button>
      <button type="button" onClick={onCancel} disabled={busy} className={`btn-secondary shrink-0 ${LINE_BUTTON}`}>Cancel</button>
    </div>
  )
}

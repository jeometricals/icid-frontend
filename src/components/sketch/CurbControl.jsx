import { useState } from 'react'
import { ChevronDown, Route } from 'lucide-react'
import CurbPickers from './CurbPickers'
import { TOOL_BUTTON } from './toolStyles'
import useDropdown from './useDropdown'

export const CURB_NO_ROLE = 'Only the project\'s members draw curbs (not demo users).'
export const CURB_NO_SCALE = "Set this page's scale to draw curbs."
export const CURB_TITLE = 'Draw curb (C): click along the curb'

/**
 * The sketch toolbar's curb tool (Slice Y4a): "Draw curb" starts drawing with the type and pay item last picked, and the
 * arrow beside it opens those two to change first. While drawing, CurbBar takes the toolbar's second line. Disabled, with
 * its reason as a tooltip, for anyone who may not draw or on a page without a scale.
 * Props: drawing, canDraw, disabledReason, busy, onStart, and CurbPickers' type, onType, payItemId, onPayItem, lfItems.
 */
export default function CurbControl({ drawing, canDraw, disabledReason, busy, onStart, ...pickers }) {
  const [open, setOpen] = useState(false)
  const { box, trigger } = useDropdown(open, () => setOpen(false))
  const off = !canDraw || busy || drawing
  const title = canDraw || drawing ? CURB_TITLE : disabledReason
  const start = () => { setOpen(false); onStart() }
  return (
    <div ref={box} className="relative inline-flex">
      <span title={title} className="inline-flex">
        <button type="button" onClick={start} disabled={off} aria-pressed={drawing} title={title}
          className={`${TOOL_BUTTON} rounded-r-none ${drawing ? 'ring-2 ring-gray-700' : ''}`}>
          <Route className="h-4 w-4" /><span>Draw curb</span>
        </button>
      </span>
      <button ref={trigger} type="button" onClick={() => setOpen(current => !current)} disabled={off} aria-expanded={open}
        aria-label="Curb type and pay item" title="The curb's type and pay item"
        className={`${TOOL_BUTTON} -ml-px rounded-l-none px-1`}>
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div role="group" aria-label="Curb" className="absolute right-0 top-full z-30 mt-1 w-72 space-y-2 rounded-md border border-gray-200 bg-white p-3 shadow-lg">
          <CurbPickers {...pickers} />
          <button type="button" onClick={start} className="btn-primary w-full text-sm">Start drawing</button>
        </div>
      )}
    </div>
  )
}

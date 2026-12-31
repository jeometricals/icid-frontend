import { useState } from 'react'
import SketchPopover from './SketchPopover'

/**
 * The distance an arrow measured on site (Simplified Smart PIR), in feet to the hundredth, with what the page's scale
 * makes of it to catch a slip.
 * Props: at ({x, y} in the window), title, drawn (feet by the page's scale), start (what the box holds to begin with),
 * onSave(feet), onClose.
 */
export default function ArrowPopover({ at, title, drawn, start = '', onSave, onClose }) {
  const [typed, setTyped] = useState(start)
  const valid = /^\d*\.?\d{1,2}$/.test(typed.trim()) && Number(typed) > 0
  return (
    <SketchPopover at={at} title={title} onClose={onClose} onSubmit={() => { if (valid) onSave(Number(typed)) }}>
      <label className="block text-xs text-gray-600">Measured distance (ft)
        <input type="number" min="0" step="any" autoFocus onFocus={(e) => e.target.select()} value={typed} onChange={(e) => setTyped(e.target.value)}
          className="input-field mt-1 w-full" />
      </label>
      <p className="text-xs text-gray-600">About {drawn.toFixed(2)} ft by the page's scale.</p>
      <div className="flex gap-2">
        <button type="submit" disabled={!valid} className="btn-primary text-sm">Save</button>
        <button type="button" onClick={onClose} className="btn-secondary text-sm">Cancel</button>
      </div>
    </SketchPopover>
  )
}

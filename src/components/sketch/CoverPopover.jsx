import { useState } from 'react'
import { COVER_TYPES, coverEffect, coverSize } from '../../lib/covers'
import SketchPopover from './SketchPopover'

/** A cover's size fields: circle or rectangle, then a diameter or a length and width, blank for none. */
export function CoverSizeFields({ value, onChange, disabled = false }) {
  const field = (key, label) => (
    <label key={key} className="block flex-1 text-xs text-gray-600">{label}
      <input type="number" min="0" step="any" value={value[key]} disabled={disabled}
        onChange={(e) => onChange({ ...value, [key]: e.target.value })} className="input-field mt-1 w-full" />
    </label>
  )
  return (
    <div className="space-y-2">
      <div className="flex gap-4">
        {[['circle', 'Circle'], ['rectangle', 'Rectangle']].map(([shape, label]) => (
          <label key={shape} className="inline-flex items-center gap-1.5">
            <input type="radio" name="cover-shape" value={shape} checked={value.shape === shape} disabled={disabled}
              onChange={() => onChange({ ...value, shape })} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        {value.shape === 'circle' ? field('diameter', 'Diameter (ft)')
          : [field('length', 'Length (ft)'), field('width', 'Width (ft)')]}
      </div>
    </div>
  )
}

/**
 * A cover being placed (Simplified Smart PIR): what it is, its shape and its size (optional). It says what saving does:
 * a cover with a size on a flag comes off that flag, anything else is a marker.
 * Props: at ({x, y} in the window), flag (the one clicked, or null), busy, onSave(type, size or null), onClose.
 */
export default function CoverPopover({ at, flag, busy, onSave, onClose }) {
  const [type, setType] = useState(COVER_TYPES[0].value)
  const [typed, setTyped] = useState({ shape: 'circle', diameter: '', length: '', width: '' })
  const { size, problem } = coverSize(typed)
  return (
    <SketchPopover at={at} title={flag ? `Cover on flag #${flag.display_order}` : 'Cover'} onClose={onClose}
      onSubmit={() => { if (!problem && !busy) onSave(type, size) }}>
      <label className="block text-xs text-gray-600">Type
        <select value={type} onChange={(e) => setType(e.target.value)} className="input-field mt-1 w-full">
          {COVER_TYPES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <CoverSizeFields value={typed} onChange={setTyped} />
      <p className="text-xs text-gray-700" data-testid="cover-effect">{problem ?? coverEffect(flag, size)}</p>
      <div className="flex gap-2">
        <button type="submit" disabled={busy || Boolean(problem)} className="btn-primary text-sm">{busy ? 'Placing...' : 'Place cover'}</button>
        <button type="button" onClick={onClose} disabled={busy} className="btn-secondary text-sm">Cancel</button>
      </div>
    </SketchPopover>
  )
}

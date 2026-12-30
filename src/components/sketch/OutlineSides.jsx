import { useState } from 'react'
import { sideFeet, withBulge, withSideTurned } from '../../lib/polygonOutline'

/**
 * A drawn outline's sides, one a row (Phase 2b): its length, whether it is a line or an arc (a button turns it into the
 * other), and an arc's height over its chord in feet, typed (Enter or leaving the box sets it; kept to 0.01 to 0.50 of the
 * side, what the coefficient table takes).
 * Props: outline, scale (px/ft), onChange(outline), disabled.
 */
export default function OutlineSides({ outline, scale, onChange, disabled = false }) {
  const [typed, setTyped] = useState({}) // {side index: text} while a height is being typed
  const setHeight = (index) => {
    if (typed[index] === undefined) return
    const feet = Number(typed[index])
    setTyped(({ [index]: _, ...rest }) => rest)
    if (feet > 0) onChange(withBulge(outline, index, feet * scale))
  }
  return (
    <ul data-testid="outline-sides" className="mt-1 max-h-60 space-y-1 overflow-y-auto pr-1 text-sm text-gray-700">
      {outline.segments.map(({ kind, bulge }, index) => (
        <li key={index} className="flex items-center gap-2 tabular-nums">
          <span className="shrink-0 whitespace-nowrap text-gray-500">Side {index + 1}</span>
          <span className="shrink-0 whitespace-nowrap">{sideFeet(outline, index, scale).toFixed(2)} ft</span>
          {kind === 'arc' && bulge < 0 && <span>inward arc {(-bulge / scale).toFixed(2)} ft</span>}
          {kind === 'arc' && bulge > 0 && (
            <label className="flex items-center gap-1 text-xs text-gray-600">arc
              <input type="number" min="0" step="0.01" disabled={disabled} aria-label={`Side ${index + 1} arc height (ft)`}
                value={typed[index] ?? (bulge / scale).toFixed(2)}
                onChange={(e) => setTyped(current => ({ ...current, [index]: e.target.value }))}
                onBlur={() => setHeight(index)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  e.preventDefault()
                  setHeight(index)
                }}
                className="input-field w-16 px-1 py-0.5 text-sm" />
            </label>
          )}
          <span className="flex-1" />
          <button type="button" disabled={disabled} onClick={() => onChange(withSideTurned(outline, index))}
            aria-label={`Make side ${index + 1} ${kind === 'arc' ? 'a line' : 'an arc'}`}
            className="shrink-0 whitespace-nowrap text-xs font-medium text-construction-700 hover:underline disabled:text-gray-400">
            {kind === 'arc' ? 'To line' : 'To arc'}
          </button>
        </li>
      ))}
    </ul>
  )
}

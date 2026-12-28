import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { CORNER_QUADRANT_FIELDS, autoChord, checkCornerQuadrant } from '../../lib/cornerQuadrant'

// How long the preview waits for the next keystroke before it works the figures out again
export const PREVIEW_DELAY_MS = 150

// The inputs by row of the OE sheet: the arc, the triangle, the correction rectangle
const ROWS = [['Arc', ['H', 'C']], ['Triangle', ['R1', 'R2']], ['Correction', ['A', 'B']]]
const LABELS = Object.fromEntries(CORNER_QUADRANT_FIELDS.map(([key, label]) => [key, label]))

const feet = (value) => Number(value).toFixed(2)

/**
 * What typing one field does to the card's values (D1): C typed is the inspector's own (manual); R1 or R2 typed while C
 * is auto works C out again from them (left as it is while either leg isn't a length yet). Takes the values (text, and
 * autoC), the field and what was typed. Returns the new values.
 */
export function typedField(typed, field, value) {
  const next = { ...typed, [field]: value }
  if (field === 'C') return { ...next, autoC: false }
  if ((field === 'R1' || field === 'R2') && typed.autoC) {
    const auto = autoChord(next.R1, next.R2)
    if (auto !== null) next.C = String(auto)
  }
  return next
}

/** The card's values with C back on auto: worked out from R1 and R2 (as it is while they aren't lengths yet). */
export function backToAuto(typed) {
  const auto = autoChord(typed.R1, typed.R2)
  return { ...typed, autoC: true, ...(auto !== null ? { C: String(auto) } : {}) }
}

/**
 * The OE sheet's corner-quadrant diagram, inline: the right triangle (legs R₁ and R₂), the arc segment A1 over its
 * hypotenuse (height H on chord C), and the correction rectangle A × B at its inner corner.
 */
export function CornerQuadrantDiagram() {
  return (
    <svg viewBox="0 0 220 150" role="img" aria-label="Corner quadrant: arc segment A1 (H, C), triangle legs R1 and R2, correction rectangle A by B"
      data-testid="corner-quadrant-diagram" className="w-full max-w-xs text-gray-700">
      <path d="M30 20 V100 H62 V130 H150 A105 105 0 0 0 30 20 Z" fill="#eff6ff" stroke="currentColor" strokeWidth="1.5" />
      <line x1="30" y1="20" x2="150" y2="130" stroke="currentColor" strokeWidth="1" strokeDasharray="4 3" />
      <line x1="90" y1="75" x2="122" y2="44" stroke="#2563eb" strokeWidth="1" />
      <rect x="30" y="100" width="32" height="30" fill="#fee2e2" stroke="#dc2626" strokeWidth="1" />
      <g fontSize="11" fontFamily="Arial, sans-serif" fill="currentColor">
        <text x="112" y="58" fontWeight="700">A1</text>
        <text x="96" y="66" fill="#2563eb">H</text>
        <text x="76" y="88" textAnchor="middle">C</text>
        <text x="100" y="144" textAnchor="middle">R₁</text>
        <text x="16" y="64">R₂</text>
        <text x="46" y="144" textAnchor="middle" fill="#dc2626">A</text>
        <text x="66" y="118" fill="#dc2626">B</text>
      </g>
    </svg>
  )
}

/**
 * A corner-quadrant flag's measure (Slice Y5): the OE sheet's diagram, its six inputs in a two-column grid (H and C,
 * the arc; R1 and R2, the triangle; A and B, the correction rectangle, "Enter 0 if none"), each checked as it is typed
 * (feet to two places; above 0, or 0 or more for A and B), and the working underneath, worked out again PREVIEW_DELAY_MS
 * after the last keystroke: H/C, its coefficient, the arc segment, the triangle and the correction (each cut to the cent,
 * as the OE sheet prints them) and the outer area (the exact sum, halves up). "Save measurement" stays off until all six
 * are right and the area comes to more than 0. Under the working, "Non-assessable (automatic)": a corner quadrant's
 * classification is the backend's, so the panel offers it no thickness or assessable controls (pilot sweep #3).
 * C (D1) is auto, √(R1² + R2²) in grey, worked out again as R1 or R2 is typed, until the inspector types one of their own
 * (black, kept whatever the legs do); the ↻ button beside it puts it back on auto.
 * Props: typed ({H, C, R1, R2, A, B} as text, and autoC), onChange(typed), onSave(dimensions), disabled, saving.
 */
export default function CornerQuadrantCard({ typed, onChange, onSave, disabled = false, saving = false }) {
  const now = checkCornerQuadrant(typed)
  const [preview, setPreview] = useState(now)

  const key = CORNER_QUADRANT_FIELDS.map(([field]) => typed[field]).join('|')
  useEffect(() => {
    const timer = setTimeout(() => setPreview(checkCornerQuadrant(typed)), PREVIEW_DELAY_MS)
    return () => clearTimeout(timer)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  const canSave = !disabled && !saving && now.worked !== null && !now.worked.error
  const worked = preview.worked && !preview.worked.error ? preview.worked : null

  return (
    <div className="space-y-3" data-testid="corner-quadrant-card">
      <CornerQuadrantDiagram />
      <div className="space-y-2">
        {ROWS.map(([row, keys]) => (
          <div key={row}>
            <p className="text-xs font-medium text-gray-700">
              {row}{row === 'Correction' && <span className="font-normal text-gray-500"> · Enter 0 if none</span>}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {keys.map(field => (
                <div key={field}>
                  <label htmlFor={`cq-${field}`} className="text-xs text-gray-600">{LABELS[field]}</label>
                  <div className="flex items-center gap-1">
                    <input
                      id={`cq-${field}`}
                      type="text"
                      inputMode="decimal"
                      className={`input-field ${field === 'C' ? (typed.autoC ? 'text-gray-400' : 'text-gray-900') : ''}`}
                      value={typed[field]}
                      disabled={disabled}
                      aria-invalid={Boolean(now.problems[field])}
                      aria-describedby={field === 'C' ? 'cq-C-state' : undefined}
                      onChange={(e) => onChange(typedField(typed, field, e.target.value))}
                    />
                    {field === 'C' && !typed.autoC && !disabled && (
                      <button type="button" onClick={() => onChange(backToAuto(typed))}
                        title="Work C out from R1 and R2 again" aria-label="Set C back to auto"
                        className="shrink-0 rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-800">
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {field === 'C' && (
                    <p id="cq-C-state" className="text-[11px] text-gray-500 mt-0.5" data-testid="cq-c-state">
                      {typed.autoC ? 'Auto: √(R1² + R2²)' : 'Typed'}
                    </p>
                  )}
                  {now.problems[field] && (
                    <p role="alert" className="text-xs text-red-600 mt-1">{now.problems[field]}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {now.worked?.error && <p role="alert" className="text-xs text-red-600">{now.worked.error}</p>}

      <dl data-testid="corner-quadrant-preview" aria-live="polite"
        className="grid grid-cols-[auto_1fr_auto] gap-x-2 gap-y-0.5 whitespace-nowrap rounded-md bg-gray-50 px-2 py-2 text-[11px] tabular-nums text-gray-700">
        {worked ? (
          <>
            <dt>H / C</dt><dd>{feet(typed.H)} / {feet(typed.C)}</dd><dd className="text-right">{worked.ratio.toFixed(2)}</dd>
            <dt>Coef ({worked.ratio.toFixed(2)})</dt><dd /><dd className="text-right">{worked.coef.toFixed(4)}</dd>
            <dt>Arc segment</dt><dd>{worked.coef.toFixed(4)} × {feet(typed.C)} × {feet(typed.H)}</dd>
            <dd className="text-right">{worked.rows.arc.toFixed(2)}</dd>
            <dt>Triangle</dt><dd>0.5 × {feet(typed.R1)} × {feet(typed.R2)}</dd>
            <dd className="text-right">{worked.rows.triangle.toFixed(2)}</dd>
            <dt>Correction</dt><dd>{feet(typed.A)} × {feet(typed.B)}</dd>
            <dd className="text-right">−{worked.rows.correction.toFixed(2)}</dd>
            <dt className="col-span-2 border-t border-gray-300 pt-1 font-semibold">Outer area</dt>
            <dd className="border-t border-gray-300 pt-1 text-right font-semibold" data-testid="corner-quadrant-area">
              {worked.area.toFixed(2)} sq ft
            </dd>
          </>
        ) : (
          <dt className="col-span-3 text-gray-500">Enter all six to work out the area.</dt>
        )}
      </dl>
      <p className="text-xs text-gray-600" data-testid="corner-quadrant-automatic">Non-assessable (automatic)</p>

      {!disabled && (
        <button type="button" className="btn-primary text-sm" disabled={!canSave} onClick={() => onSave(now.dimensions)}>
          {saving ? 'Saving...' : 'Save measurement'}
        </button>
      )}
    </div>
  )
}

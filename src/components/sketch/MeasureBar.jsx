import { outerArea } from '../../lib/bundleGeometry'
import { rectanglesFrom } from '../../lib/measureArrows'

/**
 * The Measure tool's line under the toolbar (Simplified Smart PIR), while it is on or has arrows: what to do next, the
 * rectangles measured so far with their total, Undo, Clear, and "Bundle" with them once the selected flags can be
 * bundled. The arrows aren't saved: they fill in the bundle's outline.
 * Props: arrows, count (flags selected), bundleReason (why they can't be bundled, or undefined), canBundle, onUndo,
 * onClear, onBundle, onDone (leaves the tool).
 */
export default function MeasureBar({ arrows, count, canBundle, bundleReason, onUndo, onClear, onBundle, onDone }) {
  const rectangles = rectanglesFrom(arrows)
  const half = arrows.length % 2 === 1
  const next = half ? 'Now drag the width, across the length.'
    : rectangles.length === 0 ? 'Drag from one flag corner to another for the length. Shift places an end freely; Ctrl-click selects flags.'
      : rectangles.length < 3 ? 'Drag another length for an L or a T, or bundle.' : ''
  const off = half ? 'Finish this rectangle first' : rectangles.length === 0 ? 'Measure a rectangle first' : canBundle ? undefined : bundleReason
  return (
    <div data-testid="measure-bar" className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-gray-800">
      {rectangles.length > 0 && (
        <span className="font-medium tabular-nums">
          {rectangles.map(({ L, W }) => `${L} × ${W} ft`).join(' + ')} = {outerArea(rectangles).toFixed(2)} SF
        </span>
      )}
      {next && <span>{next}</span>}
      <span className="flex-1" />
      <button type="button" onClick={onUndo} disabled={arrows.length === 0} className="btn-secondary px-2 py-1 text-sm">Undo</button>
      <button type="button" onClick={onClear} disabled={arrows.length === 0} className="btn-secondary px-2 py-1 text-sm">Clear arrows</button>
      <span title={off} className="inline-flex">
        <button type="button" onClick={onBundle} disabled={Boolean(off)} className="btn-primary px-2 py-1 text-sm">
          Bundle{count >= 2 ? ` ${count} flags` : ''} with these
        </button>
      </span>
      <button type="button" onClick={onDone} className="btn-secondary px-2 py-1 text-sm">Done</button>
    </div>
  )
}

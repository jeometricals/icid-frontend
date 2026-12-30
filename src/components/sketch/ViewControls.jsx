import { Minus, Plus } from 'lucide-react'
import { MAX_ZOOM, MIN_ZOOM } from '../../lib/sketchView'

const BUTTON = 'px-2 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40'

/**
 * How the sketch is seen (Simplified Smart PIR), at the right of the toolbar: field or office mode, and the zoom of every
 * page: − and +, the percentage, Fit (a whole page in the window) and 100% (a page as wide as its column).
 * Props: mode ('field' | 'office'), onMode(mode), zoom (1 is 100%), onZoomOut, onZoomIn, onFit, onReset.
 */
export default function ViewControls({ mode, onMode, zoom, onZoomOut, onZoomIn, onFit, onReset }) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <div role="group" aria-label="Mode" className="inline-flex overflow-hidden rounded-md border border-gray-300">
        {[['field', 'Field', 'Classification, sizes, bundles and covers'],
          ['office', 'Office', 'Everything: assessability, the property line, overrides and added flags to confirm']].map(([value, label, title]) => (
            <button key={value} type="button" aria-pressed={mode === value} title={title} onClick={() => onMode(value)}
              className={`px-2.5 py-1.5 text-sm font-medium ${mode === value ? 'bg-construction-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
              {label}
            </button>
        ))}
      </div>
      <div role="group" aria-label="Zoom" className="inline-flex items-center divide-x divide-gray-300 overflow-hidden rounded-md border border-gray-300 bg-white">
        <button type="button" aria-label="Zoom out" title="Zoom out (Ctrl −)" disabled={zoom <= MIN_ZOOM} onClick={onZoomOut} className={BUTTON}>
          <Minus className="h-4 w-4" />
        </button>
        <span aria-live="polite" data-testid="zoom-level" className="w-14 py-1.5 text-center text-sm tabular-nums text-gray-900">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Zoom in" title="Zoom in (Ctrl +)" disabled={zoom >= MAX_ZOOM} onClick={onZoomIn} className={BUTTON}>
          <Plus className="h-4 w-4" />
        </button>
        <button type="button" title="See the whole page (Ctrl 0)" onClick={onFit} className={BUTTON}>Fit</button>
        <button type="button" title="As wide as the column" onClick={onReset} className={BUTTON}>100%</button>
      </div>
    </div>
  )
}

import { Minus, Plus, RotateCcw } from 'lucide-react'
import { MAX_ZOOM, MIN_ZOOM } from '../../lib/sketchView'

const BUTTON = 'px-2 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40'

/**
 * The zoom of every page, over the bottom right corner of the sketch: −, the percentage, +, Fit (a whole page in the
 * window) and Reset (100%: a page as wide as its column). It stays in the window's bottom corner while the pages are, over
 * the legend when the two meet.
 * Props: zoom (1 is 100%), onZoomOut, onZoomIn, onFit, onReset.
 */
export default function ZoomControls({ zoom, onZoomOut, onZoomIn, onFit, onReset }) {
  return (
    <div data-testid="zoom-overlay" className="pointer-events-none sticky bottom-4 z-[15] h-0">
      <div role="group" aria-label="Zoom"
        className="pointer-events-auto absolute bottom-0 right-3 inline-flex items-center divide-x divide-gray-300 overflow-hidden rounded-md border border-gray-300 bg-white shadow-md">
        <button type="button" aria-label="Zoom out" title="Zoom out (−)" disabled={zoom <= MIN_ZOOM} onClick={onZoomOut} className={BUTTON}>
          <Minus className="h-4 w-4" />
        </button>
        <span aria-live="polite" data-testid="zoom-level" className="w-14 py-1.5 text-center text-sm tabular-nums text-gray-900">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Zoom in" title="Zoom in (+)" disabled={zoom >= MAX_ZOOM} onClick={onZoomIn} className={BUTTON}>
          <Plus className="h-4 w-4" />
        </button>
        <button type="button" title="See the whole page (Ctrl 0)" onClick={onFit} className={BUTTON}>Fit</button>
        <button type="button" aria-label="Reset the zoom" title="Reset to 100%, as wide as the column (0)" onClick={onReset} className={BUTTON}>
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

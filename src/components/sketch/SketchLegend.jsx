import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, GripVertical, RotateCcw } from 'lucide-react'
import { CLASSIFICATIONS } from '../../lib/classification'
import { legendFits, placeLegend, storedLegend, storeLegend } from '../../lib/sketchView'
import SketchPatterns, { FLAG_NUMBER_COLOR, NON_ASSESSABLE_INK, SKETCH_FILLS, fillUrl } from './SketchPatterns'
import { GlyphMark } from './FeatureGlyph'

const PREFIX = 'sketch-legend'
const FILL_OF = { constructed_4: 'stipple', constructed_7: 'tan', existing: 'white', tree: 'tree' }
const MARGIN = 12

// One line of the key: a 14 x 14 swatch, drawn in its own svg, and its words
function Entry({ label, children }) {
  return (
    <li className="flex items-center gap-1.5">
      <svg viewBox="0 0 14 14" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">{children}</svg>
      <span>{label}</span>
    </li>
  )
}

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight })

/**
 * The sketch's key (Simplified Smart PIR): one for every page, over the window rather than on a page, so neither scrolling
 * nor zooming moves or scales it. It starts at the top right of the pages; its title bar drags it anywhere in the
 * window, onto an edge within 20 px of it, and it is remembered per user and PIR (a place no longer in the window is
 * forgotten). The arrow puts it back, the chevron folds it. It hides while no page is in the window. Office mode adds
 * what it alone draws (assessability, the sidewalk strip).
 * Props: userId, pirId, stackRef (the pages' element), topRef (the sticky toolbar's), office.
 */
export default function SketchLegend({ userId, pirId, stackRef, topRef, office }) {
  const box = useRef(null)
  const [at, setAt] = useState(null) // {x, y} in the window; null before it is first placed
  const [moved, setMoved] = useState(() => storedLegend(userId, pirId) !== null)
  const [drag, setDrag] = useState(null) // {dx, dy}: where in the legend it is held
  const [folded, setFolded] = useState(false)
  const [away, setAway] = useState(false) // no page in the window

  // The top right of the pages, under the toolbar
  const home = useCallback(() => {
    const pages = stackRef.current?.getBoundingClientRect()
    const size = box.current?.getBoundingClientRect()
    const toolbar = topRef.current?.getBoundingClientRect()
    return {
      x: Math.max(0, (pages?.right ?? window.innerWidth) - (size?.width ?? 0) - MARGIN),
      y: Math.max(0, Math.max(toolbar?.bottom ?? 0, Math.min(pages?.top ?? 0, window.innerHeight / 2)) + MARGIN),
    }
  }, [stackRef, topRef])

  const settle = useCallback(() => {
    const stored = storedLegend(userId, pirId)
    const size = box.current.getBoundingClientRect()
    const kept = stored && legendFits(stored, size, viewport())
    setMoved(Boolean(kept))
    setAt(kept ? stored : home())
  }, [userId, pirId, home])

  useLayoutEffect(settle, [settle])
  useEffect(() => {
    window.addEventListener('resize', settle)
    const onScroll = () => {
      const pages = stackRef.current?.getBoundingClientRect()
      setAway(Boolean(pages) && pages.height > 0 && (pages.bottom < 80 || pages.top > window.innerHeight))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('resize', settle)
      window.removeEventListener('scroll', onScroll)
    }
  }, [settle, stackRef])

  const placed = (e) => placeLegend({ x: e.clientX - drag.dx, y: e.clientY - drag.dy }, box.current.getBoundingClientRect(), viewport())
  const reset = () => {
    storeLegend(userId, pirId, null)
    setMoved(false)
    setAt(home())
  }

  return (
    <div
      ref={box}
      aria-label="Sketch legend"
      role="note"
      style={{ left: at?.x ?? 0, top: at?.y ?? 0, visibility: at && !away ? 'visible' : 'hidden' }}
      className="fixed z-10 select-none rounded border border-gray-300 bg-white/95 text-[11px] leading-tight text-gray-700 shadow-md"
    >
      <div
        data-testid="legend-grip"
        title="Drag to move the legend"
        className={`flex touch-none items-center gap-1 rounded-t border-b border-gray-200 bg-gray-100 px-1 py-0.5 ${drag ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={(e) => {
          if (e.button !== undefined && e.button !== 0) return
          const rect = box.current.getBoundingClientRect()
          setDrag({ dx: e.clientX - rect.left, dy: e.clientY - rect.top })
          e.currentTarget.setPointerCapture?.(e.pointerId)
        }}
        onPointerMove={(e) => { if (drag) setAt(placed(e)) }}
        onPointerUp={(e) => {
          if (!drag) return
          const next = placed(e)
          setDrag(null)
          setAt(next)
          setMoved(true)
          storeLegend(userId, pirId, next)
        }}
        onPointerCancel={() => setDrag(null)}
      >
        <GripVertical className="h-3.5 w-3.5 text-gray-500" aria-hidden="true" />
        <span className="flex-1 pr-3 font-semibold text-gray-900">Legend</span>
        {moved && (
          <button type="button" aria-label="Reset the legend's position" title="Reset position" onClick={reset}
            onPointerDown={(e) => e.stopPropagation()} className="rounded p-0.5 text-gray-600 hover:bg-gray-200">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
        <button type="button" aria-label={folded ? 'Open the legend' : 'Fold the legend'} aria-expanded={!folded}
          onClick={() => setFolded(current => !current)} onPointerDown={(e) => e.stopPropagation()}
          className="rounded p-0.5 text-gray-600 hover:bg-gray-200">
          {folded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>
      </div>
      {!folded && (
        <>
          <svg width="0" height="0" className="absolute" aria-hidden="true"><SketchPatterns prefix={PREFIX} unit={4} /></svg>
          <ul className="space-y-0.5 px-2 py-1.5">
            {CLASSIFICATIONS.map(({ value, label, color }) => (
              <Entry key={value} label={label}>
                <rect x="1" y="1" width="12" height="12" fill={fillUrl(PREFIX, FILL_OF[value])} stroke={color} strokeWidth="1.5" />
              </Entry>
            ))}
            {office && (
              <Entry label="Not assessable">
                <path d="M3 3 L11 11 M11 3 L3 11" stroke={NON_ASSESSABLE_INK} strokeWidth="1.5" />
              </Entry>
            )}
            <Entry label="Part of a flag not assessed (A1, A2)">
              <rect x="1" y="1" width="12" height="12" fill={fillUrl(PREFIX, 'stripes')} stroke={SKETCH_FILLS.stripes.ink} />
            </Entry>
            <Entry label="Corner quadrant">
              <path d="M1.5 12.5 H12.5 A11 11 0 0 0 1.5 1.5 Z" fill="#ffffff" stroke={NON_ASSESSABLE_INK} strokeDasharray="2.5 1.5" />
            </Entry>
            <Entry label="Claimed by a corner quadrant">
              <rect x="1" y="1" width="12" height="12" fill={`url(#${PREFIX}-cq-claim)`} stroke="#9ca3af" />
            </Entry>
            <Entry label="Added, not confirmed yet">
              <rect x="1.5" y="1.5" width="11" height="11" fill="none" stroke="#374151" strokeWidth="1.5" strokeDasharray="2 2" />
            </Entry>
            <Entry label="Detectable warning unit">
              <GlyphMark type="detectable_warning" x={7} y={7} size={14} />
            </Entry>
            <Entry label="Utility cover">
              <GlyphMark type="utility_cover" x={7} y={7} size={16} />
            </Entry>
            {office && (
              <Entry label="Sidewalk strip, property line heavier">
                <path d="M1 3 H13" stroke="#dc2626" strokeWidth="2.5" /><path d="M1 3 V12 H13 V3" fill="none" stroke="#dc2626" />
              </Entry>
            )}
            <Entry label="Flag number">
              <circle cx="7" cy="7" r="6" fill={FLAG_NUMBER_COLOR} />
              <text x="7" y="7.5" textAnchor="middle" dominantBaseline="central" fontSize="8" fill="#ffffff">1</text>
            </Entry>
          </ul>
        </>
      )}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { svgPoints } from '../../lib/flagGeometry'
import {
  apexOf, bulgeAt, drawnOutline, drawnSide, outlineArea, outlineProblem, sideFeet, withBulge, withSideTurned, withVertex,
} from '../../lib/polygonOutline'

// How far (screen pixels) a handle must be dragged before it counts as a drag
const DRAG_SCREEN_PX = 4

/**
 * A bundle's drawn outline on the page (Phase 2b), in page pixels: its sides (lines and arcs) 2 px wide, dashed while the
 * bundle needs re-measuring. While it can be changed (`editable`) each corner has a round handle and each arc one at its
 * top; dragging one shows the outline and its area as the pointer has them, letting go hands the new outline to onChange
 * (or, a closed one that can't be a bundle's, the reason to onRefused), Esc puts it back. Shift-click on a side turns it
 * into an arc, or back. Each side's length (and an arc's height) is written at its middle while `measured`.
 * `open` is an outline still being drawn: its closing side is thin and dotted and takes no Shift-click, nothing is refused,
 * and a click on its first corner is onFirstCorner.
 * Props: outline ({vertices, segments}), scale (px/ft), ink, text (lettering, page pixels), onScreen (screen pixels per page
 * pixel), handleRadius(r), native(e) (a pointer event's place on the page), snap(point, e), stale, picked, editable, open,
 * measured, onChange(outline), onRefused(message), onFirstCorner.
 */
export default function OutlineLayer({
  outline: saved, scale, ink, text, onScreen, handleRadius, native, snap = (point) => point, stale = false, picked = false,
  editable = false, open = false, measured = false, onChange, onRefused, onFirstCorner,
}) {
  const [drag, showDrag] = useState(null) // {kind ('corner' | 'arc'), index, pressed, live, outline}
  // The same, at once: a quick drag's release comes before its move is drawn
  const held = useRef(null)
  const setDrag = (next) => {
    held.current = next
    showDrag(next)
  }
  const outline = drag?.outline ?? saved
  const last = outline.vertices.length - 1
  const sides = outline.segments.map((_, index) => index).filter(index => !(open && index === last))
  const size = text * 0.7

  useEffect(() => {
    if (!drag) return undefined
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setDrag(null)
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [drag])

  const hand = (next) => {
    const problem = open ? null : outlineProblem(next, scale)
    if (problem) onRefused?.(problem)
    else onChange?.(next)
  }

  const handleProps = (kind, index) => ({
    onPointerDown: (e) => {
      e.stopPropagation()
      if (e.button) return
      setDrag({ kind, index, pressed: { x: e.clientX, y: e.clientY }, live: false, outline: saved })
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    onPointerMove: (e) => {
      const now = held.current
      if (!now) return
      e.stopPropagation()
      if (!now.live && Math.hypot(e.clientX - now.pressed.x, e.clientY - now.pressed.y) < DRAG_SCREEN_PX) return
      const point = native(e)
      setDrag({
        ...now, live: true,
        outline: kind === 'corner' ? withVertex(saved, index, snap(point, e)) : withBulge(saved, index, bulgeAt(saved, index, point)),
      })
    },
    onPointerUp: (e) => {
      const now = held.current
      if (!now) return
      e.stopPropagation()
      setDrag(null)
      if (now.live) hand(now.outline)
      else if (kind === 'corner' && index === 0) onFirstCorner?.()
    },
    onPointerCancel: () => setDrag(null),
  })

  const label = (at, words, height = size) => {
    const width = words.length * height * 0.58 + height * 0.6
    return (
      <>
        <rect x={at.x - width / 2} y={at.y - height * 0.7} width={width} height={height * 1.4} rx={height * 0.7}
          fill="#ffffff" fillOpacity="0.9" />
        <text x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize={height} fontWeight="600"
          fill={ink}>{words}</text>
      </>
    )
  }
  const area = drag?.live && outline.vertices.length >= 3 ? outlineArea(outline, scale) : null
  const handleAt = drag && (drag.kind === 'corner' ? outline.vertices[drag.index] : apexOf(outline, drag.index))

  return (
    <g data-testid="outline-layer" data-stale={stale || undefined} className="select-none">
      {open ? (
        <>
          {sides.map(index => (
            <polyline key={index} points={svgPoints(drawnSide(outline, index))} fill="none" stroke={ink} strokeWidth="2"
              strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="pointer-events-none" />
          ))}
          {outline.vertices.length >= 3 && (
            <polyline points={svgPoints(drawnSide(outline, last))} fill="none" stroke={ink} strokeWidth="1" strokeDasharray="2 4"
              vectorEffect="non-scaling-stroke" className="pointer-events-none" />
          )}
        </>
      ) : (
        <polygon data-testid="bundle-outline" points={svgPoints(drawnOutline(outline))} fill={ink} fillOpacity={picked ? 0.08 : 0}
          stroke={ink} strokeWidth="2" strokeDasharray={stale ? '8 5' : undefined} strokeLinejoin="round"
          vectorEffect="non-scaling-stroke" className="pointer-events-none" />
      )}
      {measured && (
        <g data-testid="outline-measures" className="pointer-events-none">
          {sides.map(index => {
            const { kind, bulge } = outline.segments[index]
            const words = `${sideFeet(outline, index, scale).toFixed(2)}'${kind === 'arc' ? ` arc ${(bulge / scale).toFixed(2)}'` : ''}`
            // An arc's clears its own handle, which sits at its top
            const at = apexOf({ ...outline, segments: outline.segments.map(side => ({ ...side, bulge: 0 })) }, index)
            return <g key={index} data-side-measure={index}>{label(at, words)}</g>
          })}
        </g>
      )}
      {editable && (
        <>
          {outline.vertices.length >= 3 && sides.map(index => (
            <polyline key={index} data-side={index} points={svgPoints(drawnSide(outline, index))} fill="none" stroke="transparent"
              strokeWidth="12" vectorEffect="non-scaling-stroke"
              onPointerDown={(e) => {
                if (e.shiftKey) {
                  e.stopPropagation()
                  hand(withSideTurned(saved, index))
                } else if (!open) e.stopPropagation()
              }}>
              <title>Shift-click: a line into an arc, or back</title>
            </polyline>
          ))}
          {outline.segments.map(({ kind }, index) => {
            if (kind !== 'arc') return null
            const at = apexOf(outline, index)
            return (
              <circle key={index} role="button" aria-label={`Drag the arc of side ${index + 1}`} data-arc-handle={index}
                cx={at.x} cy={at.y} r={handleRadius(size * 0.45)} fill={ink} stroke="#ffffff" strokeWidth="2"
                vectorEffect="non-scaling-stroke" className="cursor-grab" {...handleProps('arc', index)} />
            )
          })}
          {outline.vertices.map((at, index) => (
            <circle key={index} role="button" aria-label={`Drag corner ${index + 1}`} data-corner-handle={index}
              cx={at.x} cy={at.y} r={handleRadius(size * 0.45)} fill="#ffffff" stroke={ink} strokeWidth="2"
              vectorEffect="non-scaling-stroke" className="cursor-grab" {...handleProps('corner', index)} />
          ))}
        </>
      )}
      {area !== null && (
        <g data-testid="outline-live-area" className="pointer-events-none">
          {label({ x: handleAt.x, y: handleAt.y - 24 / onScreen }, `${area.toFixed(2)} SF`, 12 / onScreen)}
        </g>
      )}
    </g>
  )
}

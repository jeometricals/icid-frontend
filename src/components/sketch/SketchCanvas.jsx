import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import RotatedPage from './RotatedPage'
import FeatureGlyph from './FeatureGlyph'
import SketchPatterns, { FLAG_NUMBER_COLOR, NON_ASSESSABLE_INK, fillUrl } from './SketchPatterns'
import { boundsOf, centreOf, flagOutline, svgPoints } from '../../lib/flagGeometry'
import { crossedOut, flagFill, labelSize, labelledAreas, thicknessRuns } from '../../lib/flagGroups'
import { awaitsConfirmation, classificationColor } from '../../lib/classification'
import { isCover } from '../../lib/covers'
import { MIN_ARROW_SCREEN_PX, OUTLINE_SNAP_MAX_FT, arrowLabel, cornersOf, snapDistance, snapToCorner } from '../../lib/measureArrows'
import { captionPlacement } from '../../lib/matchLines'
import { bearingOf, dwuHandle, dwuLabel, isDwu, normalDegrees } from '../../lib/dwu'
import { rotatedSize, toNativeCoords } from '../../lib/pageGeometry'
import { polygonArea } from '../../lib/flagArea'
import { overlapArea } from '../../lib/stripGeometry'
import EyeToggle from './EyeToggle'
import OutlineLayer from './OutlineLayer'
import { LAY_SNAP_FT, snapToOutlines, squared } from '../../lib/layFlags'
import { labelPoint, membersLabelPoint, outlineArea, outlineOf } from '../../lib/polygonOutline'
import {
  SNAP_FT, claimedFlagIds, dragDimensions, framePlacement, handlePoints, isCornerQuadrant, measurementLines,
  placementAfter, reshapeProblem, snapOutline,
} from '../../lib/cornerQuadrantBoundary'
import { areaReasonLabel, featureTypeLabel, segmentTypeLabel } from '../../data/flagEnums'

// How far (screen pixels, at any zoom) a pointer must travel before a press counts as a drag rather than a click
export const DRAG_SCREEN_PX = 4
// The smallest a handle is drawn (its radius, screen pixels), so it can be grabbed on a page zoomed out
export const MIN_HANDLE_PX = 7
// Two clicks closer than this (screen pixels) are one point of a line being drawn
const SAME_POINT_SCREEN_PX = 3
// The Measure tool's ink
export const MEASURE_INK = '#be123c'

// How a curb run is stroked, by its segment type (screen pixels: the strokes don't scale with the page)
export const SEGMENT_STYLES = {
  curb_concrete: { stroke: '#374151', width: 2.5, dash: undefined },
  curb_concrete_depressed: { stroke: '#374151', width: 2.5, dash: '8 4' },
  curb_steel_faced: { stroke: '#1e3a8a', width: 3.5, dash: undefined },
  curb_steel_faced_corner: { stroke: '#1e3a8a', width: 3.5, dash: '12 3 2 3' },
  curb_granite: { stroke: '#78716c', width: 3.5, dash: '2 3' },
  other: { stroke: '#9ca3af', width: 2, dash: '4 4' },
}
const segmentStyle = (type) => SEGMENT_STYLES[type] ?? SEGMENT_STYLES.other

// A selected flag's outline (Slice Bulk Measurement A): a bright blue rim drawn behind its own stroke, about 2 px each side
export const SELECTION_INK = '#0ea5e9'
// The ink of the area outlines and their labels
const AREA_INK = '#a16207'
// The fill of the badge on a flag an approved IDR claimed (constructed)
const CLAIM_INK = '#047857'
// The sidewalk strip's ink (Slice Y1.5), and the tint of a flag the strip being drawn would mark non-assessable
export const STRIP_INK = '#dc2626'
// A bundle's ink (Slice Y4a): its members' shared outline and its M label
export const BUNDLE_INK = '#7c3aed'
// A selected curb run's halo, and a curb being drawn (Slice Y4a)
const SEGMENT_SELECTED_INK = '#f59e0b'
// A match line's ink, and its caption's when it has just been scrolled to (Slice Y4b)
export const MATCH_LINE_INK = '#111827'
export const MATCH_LINE_LIT = '#d97706'
const CURB_DRAW_INK = '#374151'
// A row or an area being laid, and the flags it would add (Slice Bulk Measurement B)
export const LAY_INK = '#0369a1'

/** What a claimed flag's badge reads: "IDR #042" (or "IDR" for one without a number). */
export const claimBadgeText = (flag) => (flag.claimed_by_idr_number ? `IDR #${flag.claimed_by_idr_number}` : 'IDR')

/**
 * One PIR page with its sketch: the page's image (RotatedPage) and an SVG overlay over it in the page's native
 * pixels (viewBox 0 0 width height), turned with it, so a flag's stored place (sketch_x / sketch_y) is right at every
 * rotation. Drawn as the DOT Construction Report draws it, bottom to top:
 * - segments (curb runs), each a polyline stroked by its type (SEGMENT_STYLES);
 * - flags: each its outline (lib/flagGeometry.js) stroked and filled by its classification (lib/classification.js,
 *   lib/flagGroups.js `flagFill`; SketchPatterns), with a cross in office mode when it isn't assessable (`crossedOut`);
 *   the selected one heavier and dashed; one added in the field and not confirmed yet in a dotted outline;
 * - non-assessable areas, in yellow stripes, labelled A1, A2, ... at render time (`labelledAreas`);
 * - features, by their key symbols (FeatureGlyph); a detectable warning unit (pilot sweep #3 D') takes clicks
 *   (onSelectFeature) when nothing is being drawn or placed, as does a utility cover (lib/covers.js), the selected one (selectedFeatureId) with an amber halo.
 *   For a writer (with onChangeFeature) a press on a DWU selects it and dragging moves it, its outline following the
 *   pointer; the selected one has a round rotation handle above the middle of its top edge, and dragging it turns the
 *   DWU about its centre. Letting go hands the change to onChangeFeature(id, {sketch_x, sketch_y} or {rotation});
 *   Esc while dragging puts it back. A cover isn't dragged. Other features take no clicks;
 * - each flag's number in an orange circle at its top-left;
 * - "4\" Conc." / "7\" Conc." on each run of consecutive same-thickness flags that touch, and "Existing", "Tree"
 *   or "Corner Qd" in the middle of such a flag (`thicknessRuns`);
 * - on a flag an approved IDR claimed (R1f), an "IDR #042" badge at its top-right, which opens that IDR (onOpenIdr).
 * Everything is drawn in page pixels, so it zooms with the page (zoom: RotatedPage); a drag starts after DRAG_SCREEN_PX and
 * handles are never drawn smaller than MIN_HANDLE_PX, both on the screen, whatever the zoom.
 * - A click on empty page: places the armed shape there (onPlace), else a calibration point while calibrating
 *   (onCalibratePoint), else clears the selection (onSelect(null)).
 * - With 'add' or 'cover' armed a click anywhere, a flag included, goes to onPlace(point, {x, y (in the window), flag:
 *   the flag there or null}).
 * - Measuring (Simplified Smart PIR), a drag draws an arrow, each end pulled onto the nearest flag corner (lib/
 *   measureArrows.js; not with Shift held), handed to onArrow({from, to}, {x, y}); Ctrl- or Cmd-click still selects. The
 *   arrows measured so far are drawn with their labels.
 * - A click on a flag selects it (while calibrating it is a calibration point instead), armed shape or not. For a
 *   writer, dragging an already selected flag moves it, even with a shape armed: the overlay alone follows the
 *   pointer, and letting go hands the new place to onMove; Esc while dragging puts it back.
 * - While calibrating, the points picked so far are marked and joined by a thin line.
 * - The page's sidewalk strip (Slice Y1.5), when shown: a red outline with a faint fill, its first edge (the property
 *   line) heavier. While drawing one (drawingStrip), a click anywhere, a flag included, adds a point (onStripPoint) and
 *   a double-click finishes it (onStripFinish); the points so far are joined by a dashed red line, on to the pointer,
 *   and the flags it would mark non-assessable (tintedIds) are tinted red.
 * - Bundles (Slice Y4a): each member's outline is stroked in violet over its own, and an "M1" label sits in the middle
 *   of the members' box; clicking the label opens the bundle (onSelectBundle). One whose outline was drawn (Phase 2b: its
 *   `outline`) shows that instead (OutlineLayer), dashed while `stale`, its label inside it (lib/polygonOutline.js
 *   labelPoint) and never under 11 px on the screen; the selected one, unless frozen, can be changed (onChangeOutline(id,
 *   outline)), its sides' lengths written along it unless its eye hides them.
 * - While an outline is drawn (tracing), a click anywhere is a corner, pulled onto the nearest flag corner (not with
 *   Shift held), handed to onTracePoint({point, snapped}, {x, y}); the outline so far (traceOutline) can be adjusted
 *   (onTraceChange) and a click on its first corner finishes it (onTraceFinish). The length and area on to the pointer show beside it.
 * - The Row tool (Slice Bulk Measurement B; layingRow): a drag anywhere is a run, its start and end pulled onto a flag's
 *   corner or edge within half a foot (not with Shift held), handed to onRow({from, to}, {x, y}); while it is dragged
 *   rowPreview({from, to}) says what it would add ({outlines, text}), drawn at once. The Area tool (layingArea): a click
 *   anywhere is a corner, pulled onto a flag's corner, else level or plumb with its neighbours (not with Shift held), handed
 *   to onAreaPoint(point, same, {x, y}); a double-click or a click on the first corner finishes it (onAreaFinish). `laid` is the
 *   outlines of the flags about to be added, numbered as they will be from laidFrom.
 * - Ctrl- or Cmd-click on a flag adds it to the selection, or takes it out (onToggleSelect); Shift-click adds the flags
 *   from the last clicked to this one (onRangeSelect); a plain click selects it alone. Selected flags have a bright blue
 *   rim (SELECTION_INK). Every flag in selectedIds is drawn selected; only a single selected flag (selectedId) is dragged.
 * - Curb runs take clicks (onSelectSegment) when nothing is being drawn; the selected one (selectedSegmentId) has an
 *   amber halo. While drawing a curb (drawingCurb), a click anywhere adds a point (onCurbPoint), a double-click
 *   finishes it (onCurbFinish), and the points so far are joined by a dashed line on to the pointer.
 * - Match lines (Slice Y4b; R1h.1a's): a heavy dashed line, a circled letter at each end, and its caption beside its
 *   middle (MATCH LINE "A" — SEE PAGE 2); a caption with a partner is a button (onMatchLineClick(line, partner)), drawn
 *   amber while it is highlightedLineId.
 * Pointer positions are turned into page pixels with toNativeCoords against the page's on-screen box.
 * Props: layingRow, rowPreview, onRow, layingArea, areaPoints, onAreaPoint, onAreaFinish, laid, laidFrom; matchLines ([{line, caption, partner}], this page's), highlightedLineId, onMatchLineClick; page, flags, areas,
 * features and segments (this page's), selectedId, selectedIds, bundles ([{id, number,
 * flagIds, outline, stale, frozen}]), selectedBundleId, selectedSegmentId, drawingCurb, curbPoints, onCurbPoint, onCurbFinish,
 * onToggleSelect(id), onRangeSelect(id), onSelectBundle(id), onSelectSegment(id), selectedFeatureId, onSelectFeature(id),
 * onChangeFeature(id, changes), activeShape, calibrating,
 * calibratePoints ([{x, y}]), writer, strip (the saved strip's points, or null), stripShown, drawingStrip,
 * stripPoints ([{x, y}]), tintedIds (flag ids), onStripPoint({x, y}), onStripFinish(),
 * onPlace({x, y}), onSelect(id or null), onMove(id, {x, y}), onCalibratePoint({x, y}), onOpenIdr(flag), onImageError, zoom, office (crosses shown),
 * measuring, arrows, onArrow, showCorners
 * (marks the overlay's corners (0, 0) and (width, height), to check its alignment by eye).
 */
export default function SketchCanvas({
  page, flags, areas = [], features = [], segments = [], selectedId = null, activeShape = null, calibrating = false, calibratePoints = [], writer = false,
  strip = null, stripShown = true, drawingStrip = false, stripPoints = [], tintedIds = [], onStripPoint, onStripFinish,
  onPlace, onSelect, onMove, onCalibratePoint, onOpenIdr, onImageError, showCorners = false,
  selectedIds = null, bundles = [], selectedBundleId = null, selectedSegmentId = null, drawingCurb = false, curbPoints = [],
  onCurbPoint, onCurbFinish, onToggleSelect, onRangeSelect, onSelectBundle, onSelectSegment, selectedFeatureId = null, onSelectFeature,
  onChangeFeature, matchLines = [], highlightedLineId = null, onMatchLineClick, onReshapeQuadrant, onReshapeRefused,
  zoom = 1, office = true, measuring = false, arrows = [], onArrow,
  layingRow = false, rowPreview, onRow, layingArea = false, areaPoints = [], onAreaPoint, onAreaFinish, laid = [], laidFrom = 1,
  tracing = false, traceOutline = null, onTracePoint, onTraceChange, onTraceFinish, onChangeOutline, onOutlineRefused,
}) {
  const boxRef = useRef(null)
  const [drag, setDrag] = useState(null) // {id, start, origin, at}: a selected flag being moved
  const [hover, setHover] = useState(null) // where the pointer is while drawing the strip
  // A DWU being moved or turned: {id, mode ('move' | 'rotate'), start, origin, at, bearing, from, rotation}
  const [dwuDrag, setDwuDrag] = useState(null)
  // A corner quadrant's handle being dragged: {id, handle, flag (as it was), dimensions (as the pointer has them)}
  const [cqDrag, setCqDrag] = useState(null)
  const [arrowDrag, setArrowDrag] = useState(null) // {from, to}: an arrow being drawn
  const [rowDrag, setRowDrag] = useState(null) // {from, to}: a row being dragged
  const [onScreen, setOnScreen] = useState(1) // how many screen pixels a page pixel is
  const [hiddenMeasures, setHiddenMeasures] = useState([]) // corner quadrants and bundles whose measurement overlay is hidden
  const tinted = new Set(tintedIds)
  const chosen = new Set(selectedIds ?? (selectedId ? [selectedId] : []))
  const drawingLine = drawingStrip || drawingCurb
  const scale = page.scale_px_per_ft
  const patterns = `sketch-${useId().replace(/:/g, '')}`

  // The page's size on the screen, read again at every zoom and whenever the column changes: what keeps handles grabbable
  const shownWidth = rotatedSize(page).width
  useLayoutEffect(() => {
    const box = boxRef.current
    if (!box) return undefined
    const measure = () => {
      const { width } = box.getBoundingClientRect()
      if (width > 0) setOnScreen(width / shownWidth)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [zoom, shownWidth])
  const handleRadius = (r) => Math.max(r, MIN_HANDLE_PX / onScreen)

  // Whether a drag has begun: its pointer has left the spot it was pressed at
  const begun = (current, e) => current.live
    || Math.hypot(e.clientX - current.pressed.x, e.clientY - current.pressed.y) >= DRAG_SCREEN_PX
  const pressedAt = (e) => ({ x: e.clientX, y: e.clientY })

  const overAll = measuring || tracing || layingRow || layingArea || activeShape === 'add' || activeShape === 'cover'
  // The flag a point of the page is on, the one drawn last when they overlap; null for none
  const flagAt = (point) => {
    const spot = [{ x: -0.5, y: -0.5 }, { x: 0.5, y: -0.5 }, { x: 0, y: 0.5 }].map(({ x, y }) => ({ x: point.x + x, y: point.y + y }))
    return flags.filter(flag => {
      const outline = flagOutline(flag, scale)
      return outline.length >= 3 && overlapArea(spot, outline) > 0
    }).at(-1) ?? null
  }
  // An arrow's end or an outline's corner: pulled onto the nearest flag corner, unless Shift is held
  const arrowEnd = (point, e, maxFt) => (e.shiftKey || !scale ? point
    : snapToCorner(point, cornersOf(flags, scale), snapDistance(scale, 1 / onScreen, maxFt)))
  const outlineCorner = (point, e) => arrowEnd(point, e, OUTLINE_SNAP_MAX_FT)
  // A row's end, and an area's corner: a flag's corner first, else level or plumb with the corners it joins
  const rowEnd = (point, e) => (e.shiftKey || !scale ? point
    : snapToOutlines(point, flags.map(flag => flagOutline(flag, scale)).filter(outline => outline.length > 0), LAY_SNAP_FT * scale))
  const areaCorner = (point, e) => {
    if (e.shiftKey) return point
    const at = outlineCorner(point, e)
    return at === point ? squared(point, areaPoints) : at
  }

  const native = (e) => toNativeCoords(e, boxRef.current.getBoundingClientRect(), page)

  // Esc puts a dragged flag back where it was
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

  // Esc puts a moved or turned DWU back as it was
  useEffect(() => {
    if (!dwuDrag) return undefined
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setDwuDrag(null)
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [dwuDrag])

  // Esc puts a reshaped corner quadrant back as it was
  useEffect(() => {
    if (!cqDrag) return undefined
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setCqDrag(null)
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [cqDrag])

  // A press on one of a selected corner quadrant's handles: starts reshaping it
  const pressHandle = (e, flag, handle) => {
    e.stopPropagation()
    if (e.button !== undefined && e.button !== 0) return
    setCqDrag({ id: flag.id, handle, flag, pressed: pressedAt(e), dimensions: flag.dimensions })
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  // A press on a DWU (mode 'move') or on its rotation handle ('rotate'): selects it, and for a writer starts the drag
  const pressDwu = (e, feature, mode) => {
    e.stopPropagation()
    if (e.button !== undefined && e.button !== 0) return
    onSelectFeature?.(feature.feature_id)
    if (!writer || !onChangeFeature || !isDwu(feature)) return
    const start = native(e)
    const origin = { x: feature.sketch_x, y: feature.sketch_y }
    const from = feature.rotation ?? 0
    setDwuDrag({ id: feature.feature_id, mode, pressed: pressedAt(e), start, origin, at: origin, bearing: bearingOf(origin, start), from, rotation: from })
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const pressPage = (e) => {
    if (e.button !== undefined && e.button !== 0) return
    const point = native(e)
    if (measuring) {
      if (e.ctrlKey || e.metaKey) {
        const on = flagAt(point)
        if (on) onToggleSelect?.(on.id)
        return
      }
      const from = arrowEnd(point, e)
      setArrowDrag({ from, to: from })
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }
    if (tracing) {
      const at = outlineCorner(point, e)
      const from = traceOutline?.vertices.at(-1)
      if (from && Math.hypot(at.x - from.x, at.y - from.y) * onScreen < SAME_POINT_SCREEN_PX) return
      onTracePoint?.({ point: at, snapped: cornersOf(flags, scale).some(corner => corner.x === at.x && corner.y === at.y) }, pressedAt(e))
      return
    }
    if (layingRow) {
      const from = rowEnd(point, e)
      setRowDrag({ from, to: from })
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }
    if (layingArea) {
      const [start] = areaPoints
      if (areaPoints.length >= 3 && Math.hypot(point.x - start.x, point.y - start.y) * onScreen <= MIN_HANDLE_PX) onAreaFinish?.()
      else onAreaPoint?.(areaCorner(point, e), SAME_POINT_SCREEN_PX / onScreen, pressedAt(e))
      return
    }
    if (drawingStrip) onStripPoint?.(point, SAME_POINT_SCREEN_PX / onScreen)
    else if (drawingCurb) onCurbPoint?.(point, SAME_POINT_SCREEN_PX / onScreen)
    else if (calibrating) onCalibratePoint?.(point)
    else if (activeShape === 'add' || activeShape === 'cover') onPlace?.(point, { ...pressedAt(e), flag: flagAt(point) })
    else if (activeShape) onPlace?.(point)
    else onSelect?.(null)
  }

  const pressFlag = (e, flag) => {
    // The page takes it: a calibration, strip or curb point, an arrow's end, or a place for a flag or a cover
    if (calibrating || drawingLine || overAll) return
    e.stopPropagation()
    if (e.button !== undefined && e.button !== 0) return
    if ((e.ctrlKey || e.metaKey) && onToggleSelect) {
      onToggleSelect(flag.id)
      return
    }
    if (e.shiftKey && onRangeSelect) {
      onRangeSelect(flag.id)
      return
    }
    const wasSelected = flag.id === selectedId
    onSelect?.(flag.id)
    if (!writer || !wasSelected) return
    const start = native(e)
    const origin = { x: flag.sketch_x, y: flag.sketch_y }
    setDrag({ id: flag.id, pressed: pressedAt(e), start, origin, at: origin })
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const movePointer = (e) => {
    if (drawingLine) setHover(native(e))
    else if (tracing) setHover(outlineCorner(native(e), e))
    else if (layingArea) setHover(areaCorner(native(e), e))
    if (rowDrag) {
      const to = rowEnd(native(e), e)
      setRowDrag(current => current && { ...current, to })
      return
    }
    if (arrowDrag) {
      const to = arrowEnd(native(e), e)
      setArrowDrag(current => current && { ...current, to })
      return
    }
    if (cqDrag) {
      if (!begun(cqDrag, e)) return
      const point = framePlacement(cqDrag.flag, scale).toFrame(native(e))
      setCqDrag(current => current && { ...current, live: true, dimensions: dragDimensions(current.flag.dimensions, current.handle, point) })
      return
    }
    if (dwuDrag) {
      if (!begun(dwuDrag, e)) return
      const point = native(e)
      setDwuDrag(current => current && (current.mode === 'move'
        ? { ...current, live: true, at: { x: current.origin.x + point.x - current.start.x, y: current.origin.y + point.y - current.start.y } }
        : { ...current, live: true, rotation: normalDegrees(current.from + bearingOf(current.origin, point) - current.bearing) }))
      return
    }
    if (!drag || !begun(drag, e)) return
    const point = native(e)
    setDrag(current => current && {
      ...current,
      live: true,
      at: { x: current.origin.x + point.x - current.start.x, y: current.origin.y + point.y - current.start.y },
    })
  }

  const release = (e) => {
    if (rowDrag) {
      // Where it was let go, which a quick drag reaches before its last move is drawn
      const { from } = rowDrag
      const to = rowEnd(native(e), e)
      setRowDrag(null)
      if (Math.hypot(to.x - from.x, to.y - from.y) * onScreen >= MIN_ARROW_SCREEN_PX) onRow?.({ from, to }, pressedAt(e))
      return
    }
    if (arrowDrag) {
      const { from, to } = arrowDrag
      setArrowDrag(null)
      if (Math.hypot(to.x - from.x, to.y - from.y) * onScreen >= MIN_ARROW_SCREEN_PX) onArrow?.({ from, to }, pressedAt(e))
      return
    }
    if (cqDrag) {
      const { id, flag, dimensions } = cqDrag
      setCqDrag(null)
      if (JSON.stringify(dimensions) === JSON.stringify(flag.dimensions)) return
      const problem = reshapeProblem(dimensions)
      if (problem) onReshapeRefused?.(`Flag #${flag.display_order} can't take that shape: ${problem}`)
      else onReshapeQuadrant?.(id, { dimensions, ...placementAfter(flag, scale, dimensions) })
      return
    }
    if (dwuDrag) {
      const { id, mode, at, from, rotation, live } = dwuDrag
      setDwuDrag(null)
      if (!live) return
      if (mode === 'move') {
        onChangeFeature?.(id, { sketch_x: Math.round(at.x * 100) / 100, sketch_y: Math.round(at.y * 100) / 100 })
      } else if (rotation !== normalDegrees(from)) {
        onChangeFeature?.(id, { rotation })
      }
      return
    }
    if (!drag) return
    const { id, at, live } = drag
    setDrag(null)
    if (live) {
      onMove?.(id, { x: Math.round(at.x * 100) / 100, y: Math.round(at.y * 100) / 100 })
    }
  }

  const toggleMeasures = (id) => setHiddenMeasures(current => (current.includes(id)
    ? current.filter(found => found !== id) : [...current, id]))

  const crosshair = activeShape || calibrating || drawingLine || measuring || tracing || layingRow || layingArea
  const dragged = rowDrag ? rowPreview?.(rowDrag) : null
  const beside = 12 / onScreen // a live figure's size and distance from the pointer
  const text = labelSize(scale)
  // A match line's letters and caption: at least a fiftieth of the page across, so a caption reads (and clicks) at a
  // page's fitted size
  const lineText = Math.max(text, (page.width_px ?? 0) / 50)
  // This page's flags as drawn: a dragged one at the pointer, and none that can't be drawn (no scale, no place)
  const drawn = flags
    .map(flag => {
      let moved = drag?.id === flag.id ? { ...flag, sketch_x: drag.at.x, sketch_y: drag.at.y } : flag
      // A corner quadrant being reshaped: its new shape, its right angle where it was
      if (cqDrag?.id === flag.id) {
        moved = { ...flag, dimensions: cqDrag.dimensions, ...placementAfter(cqDrag.flag, scale, cqDrag.dimensions) }
      }
      return { flag: moved, outline: flagOutline(moved, scale) }
    })
    .filter(({ outline }) => outline.length > 0)
  // Corner quadrants (Slice Corner Quadrant Refinements): the flags each claims (striped), and its outline as drawn, its
  // corners snapped onto the neighbours' edges they nearly touch
  const quadrants = drawn.filter(({ flag }) => isCornerQuadrant(flag))
  const claimed = new Set(quadrants.flatMap(({ flag }) => claimedFlagIds(flag, drawn.map(item => item.flag), scale)))
  const others = drawn.filter(({ flag }) => !isCornerQuadrant(flag)).map(({ outline }) => outline)
  const snapped = new Map(quadrants.map(({ flag, outline }) => [flag.id, snapOutline(outline, others, SNAP_FT * scale)]))
  const crisp = (flag) => (isCornerQuadrant(flag) || claimed.has(flag.id) ? 'crispEdges' : undefined)
  const [first, second] = calibratePoints

  return (
    <RotatedPage ref={boxRef} page={page} onImageError={onImageError} zoom={zoom}>
      <svg
        data-testid="sketch-overlay"
        viewBox={`0 0 ${page.width_px} ${page.height_px}`}
        preserveAspectRatio="none"
        className={`absolute inset-0 h-full w-full touch-none ${crosshair ? 'cursor-crosshair' : ''}`}
        onPointerDown={pressPage}
        onPointerMove={movePointer}
        onPointerUp={release}
        onPointerCancel={() => { setDrag(null); setDwuDrag(null); setCqDrag(null); setArrowDrag(null); setRowDrag(null) }}
        onDoubleClick={() => {
          if (drawingStrip) onStripFinish?.()
          else if (drawingCurb) onCurbFinish?.()
          else if (layingArea) onAreaFinish?.()
        }}
      >
        <SketchPatterns prefix={patterns} unit={Math.max(4, (scale ?? 10) * 0.6)} />

        <g data-testid="segments" className={onSelectSegment && !drawingLine && !calibrating ? undefined : 'pointer-events-none'}>
          {segments.map(segment => {
            const style = segmentStyle(segment.segment_type)
            const picked = segment.segment_id === selectedSegmentId
            const line = (
              <polyline
                key={segment.segment_id}
                data-segment-type={segment.segment_type}
                points={svgPoints(segment.points)}
                fill="none"
                stroke={style.stroke}
                strokeWidth={style.width}
                strokeDasharray={style.dash}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              >
                <title>{segmentTypeLabel(segment.segment_type)}</title>
              </polyline>
            )
            // Without curb selection a run is drawn as it always was: one polyline
            if (!onSelectSegment) return line
            return (
              <g
                key={segment.segment_id}
                role="button"
                aria-label={`Curb: ${segmentTypeLabel(segment.segment_type)}`}
                aria-pressed={picked}
                data-segment-id={segment.segment_id}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  if (drawingLine || calibrating) return
                  e.stopPropagation()
                  onSelectSegment(segment.segment_id)
                }}
              >
                {picked && (
                  <polyline points={svgPoints(segment.points)} fill="none" stroke={SEGMENT_SELECTED_INK} strokeOpacity="0.6"
                    strokeWidth={style.width + 6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                )}
                {line}
                <polyline points={svgPoints(segment.points)} fill="none" stroke="transparent" strokeWidth="12"
                  vectorEffect="non-scaling-stroke" />
              </g>
            )
          })}
        </g>

        {drawn.map(({ flag, outline: own }) => {
          const outline = snapped.get(flag.id) ?? own
          const selected = chosen.has(flag.id)
          const color = classificationColor(flag)
          const waiting = awaitsConfirmation(flag)
          const box = boundsOf(outline)
          const centre = centreOf(outline)
          const arm = Math.min(box.maxX - box.minX, box.maxY - box.minY) * 0.3
          const fill = flagFill(flag)
          return (
            <g
              key={flag.id}
              role="button"
              aria-label={`Flag #${flag.display_order}`}
              aria-pressed={selected}
              data-flag-id={flag.id}
              data-fill={fill}
              data-awaits-confirmation={waiting || undefined}
              data-would-flip={tinted.has(flag.id) || undefined}
              className={writer && selected && !calibrating ? 'cursor-move' : 'cursor-pointer'}
              onPointerDown={(e) => pressFlag(e, flag)}
            >
              {selected && (
                <polygon
                  data-testid="selection-outline"
                  points={svgPoints(outline)}
                  fill="none"
                  stroke={SELECTION_INK}
                  strokeWidth="7"
                  vectorEffect="non-scaling-stroke"
                  className="pointer-events-none"
                />
              )}
              <polygon
                points={svgPoints(outline)}
                fill={fillUrl(patterns, fill)}
                fillOpacity={selected ? 0.75 : 0.55}
                shapeRendering={crisp(flag)}
                stroke={color}
                strokeWidth={selected ? 3 : waiting ? 2.5 : 1.5}
                strokeDasharray={waiting ? '3 4' : selected ? '6 3' : undefined}
                vectorEffect="non-scaling-stroke"
              />
              {claimed.has(flag.id) && (
                <polygon
                  data-testid="cq-claimed"
                  points={svgPoints(outline)}
                  fill={`url(#${patterns}-cq-claim)`}
                  stroke="none"
                  className="pointer-events-none"
                />
              )}
              {tinted.has(flag.id) && (
                <polygon
                  points={svgPoints(outline)}
                  fill={STRIP_INK}
                  fillOpacity="0.35"
                  stroke={STRIP_INK}
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                  className="pointer-events-none"
                />
              )}
              {office && crossedOut(flag) && (
                <path
                  data-testid="non-assessable-cross"
                  d={`M${centre.x - arm} ${centre.y - arm} L${centre.x + arm} ${centre.y + arm} M${centre.x + arm} ${centre.y - arm} L${centre.x - arm} ${centre.y + arm}`}
                  stroke={NON_ASSESSABLE_INK}
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                  className="pointer-events-none"
                />
              )}
            </g>
          )
        })}

        <g data-testid="non-assessable-areas" className="pointer-events-none">
          {labelledAreas(areas, drawn.map(({ flag }) => flag)).map(({ area, label }) => {
            const outline = flagOutline(area, scale)
            if (outline.length === 0) return null
            const centre = centreOf(outline)
            return (
              <g key={area.non_assessable_area_id} data-area-label={label}>
                <title>{`${label}: ${areaReasonLabel(area.reason)}`}</title>
                <polygon
                  points={svgPoints(outline)}
                  fill={fillUrl(patterns, 'stripes')}
                  fillOpacity="0.8"
                  stroke={AREA_INK}
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={centre.x}
                  y={centre.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={text * 0.8}
                  fontWeight="700"
                  fill={AREA_INK}
                  stroke="#ffffff"
                  strokeWidth={text / 8}
                  paintOrder="stroke"
                >
                  {label}
                </text>
              </g>
            )
          })}
        </g>

        <g data-testid="features">
          {features.map(stored => {
            // A DWU being dragged is drawn where the pointer has it
            const dragged = dwuDrag?.id === stored.feature_id
            const feature = dragged
              ? { ...stored, sketch_x: dwuDrag.at.x, sketch_y: dwuDrag.at.y, rotation: dwuDrag.rotation }
              : stored
            const glyph = <FeatureGlyph key={feature.feature_id} feature={feature} scale={scale} size={text * 1.4} />
            const outline = feature.shape && scale ? flagOutline(feature, scale) : []
            // A DWU or a cover is picked by its outline (a cover without a size by its symbol), unless something is being
            // drawn or placed
            const dwu = isDwu(feature)
            if (!onSelectFeature || !(dwu ? outline.length > 0 : isCover(feature))) return glyph
            const picked = feature.feature_id === selectedFeatureId
            const busy = drawingLine || calibrating || activeShape
            const movable = dwu && writer && Boolean(onChangeFeature)
            const handle = picked && movable && !busy ? dwuHandle(feature, scale, Math.max(text * 1.6, (MIN_HANDLE_PX * 2) / onScreen)) : null
            return (
              <g key={feature.feature_id} data-dwu={dwu ? feature.feature_id : undefined}>
                <g
                  role="button"
                  aria-label={dwu ? `Detectable warning unit: ${dwuLabel(feature)}` : featureTypeLabel(feature.feature_type)}
                  aria-pressed={picked}
                  data-feature-id={feature.feature_id}
                  data-dragging={dragged && dwuDrag.mode === 'move' ? 'true' : undefined}
                  className={busy ? 'pointer-events-none' : movable ? 'cursor-move' : 'cursor-pointer'}
                  onPointerDown={(e) => { if (!busy) pressDwu(e, stored, 'move') }}
                >
                  {picked && (
                    <polygon points={svgPoints(outline)} fill="none" stroke={SEGMENT_SELECTED_INK} strokeOpacity="0.6"
                      strokeWidth="6" vectorEffect="non-scaling-stroke" />
                  )}
                  {glyph}
                  {outline.length > 0 ? (
                    <polygon points={svgPoints(outline)} fill="transparent" stroke="transparent" strokeWidth="8"
                      vectorEffect="non-scaling-stroke" />
                  ) : (
                    <circle cx={feature.sketch_x} cy={feature.sketch_y} r={handleRadius(text * 0.6)} fill="transparent"
                      stroke={picked ? SEGMENT_SELECTED_INK : 'transparent'} strokeWidth="3" vectorEffect="non-scaling-stroke" />
                  )}
                </g>
                {handle && (
                  <g
                    role="button"
                    aria-label="Rotate DWU"
                    data-testid="dwu-rotate-handle"
                    data-rotating={dragged && dwuDrag.mode === 'rotate' ? 'true' : undefined}
                    className="cursor-grab"
                    onPointerDown={(e) => pressDwu(e, stored, 'rotate')}
                  >
                    <line x1={handle.edge.x} y1={handle.edge.y} x2={handle.x} y2={handle.y} stroke={SEGMENT_SELECTED_INK}
                      strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                    <circle cx={handle.x} cy={handle.y} r={handleRadius(text * 0.45)} fill="#ffffff" stroke={SEGMENT_SELECTED_INK}
                      strokeWidth="2" vectorEffect="non-scaling-stroke" />
                  </g>
                )}
              </g>
            )
          })}
        </g>

        <g data-testid="flag-marks" className="pointer-events-none select-none">
          {drawn.map(({ flag, outline }) => {
            const box = boundsOf(outline)
            const r = text * 0.7
            return (
              <g key={flag.id} data-flag-marks={flag.id}>
                <circle cx={box.minX + r} cy={box.minY + r} r={r} fill={FLAG_NUMBER_COLOR} stroke="#ffffff" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                <text
                  x={box.minX + r}
                  y={box.minY + r}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={r * 1.15}
                  fontWeight="700"
                  fill="#ffffff"
                >
                  {flag.display_order}
                </text>
              </g>
            )
          })}
        </g>

        <g data-testid="group-labels" className="pointer-events-none select-none">
          {thicknessRuns(drawn.map(({ flag }) => flag), scale).map(run => (
            <text
              key={run.flagIds.join()}
              data-run={run.flagIds.join()}
              x={run.x}
              y={run.y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={text}
              fontStyle="italic"
              fontWeight="600"
              fill="#111827"
              stroke="#ffffff"
              strokeWidth={text / 6}
              paintOrder="stroke"
            >
              {run.label}
            </text>
          ))}
        </g>

        <g data-testid="corner-quadrants" className="select-none">
          {quadrants.map(({ flag }) => {
            const outline = snapped.get(flag.id)
            const place = framePlacement(flag, scale)
            const toPage = place.toPage
            const offset = (text * 1.1) / scale
            const { lines, c } = measurementLines(flag.dimensions, offset)
            const shown = !hiddenMeasures.includes(flag.id)
            const size = text * 0.7
            const tick = text * 0.3
            const handles = writer && onReshapeQuadrant && flag.id === selectedId && !calibrating && !drawingLine
              ? handlePoints(flag.dimensions) : null
            const eye = toPage({ x: -2 * offset, y: flag.dimensions.R2 + 2 * offset })
            const pill = (label, at) => {
              const width = label.length * size * 0.58 + size * 0.6
              return (
                <>
                  <rect x={at.x - width / 2} y={at.y - size * 0.7} width={width} height={size * 1.4} rx={size * 0.7}
                    fill="#ffffff" fillOpacity="0.9" />
                  <text x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize={size}
                    fontWeight="500" fill="#111827">{label}</text>
                </>
              )
            }
            return (
              <g key={flag.id} data-quadrant-id={flag.id}>
                <polygon data-testid="cq-boundary" points={svgPoints(outline)} fill="none" stroke={NON_ASSESSABLE_INK}
                  strokeWidth="1.5" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" className="pointer-events-none" />
                {shown && (
                  <g data-testid="cq-measurements" className="pointer-events-none">
                    {lines.map(({ key, from, to, label }) => {
                      const a = toPage(from)
                      const b = toPage(to)
                      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
                      const [nx, ny] = [-(b.y - a.y) / length * tick, (b.x - a.x) / length * tick]
                      return (
                        <g key={key} data-dimension={key}>
                          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={NON_ASSESSABLE_INK} strokeWidth="1"
                            vectorEffect="non-scaling-stroke" />
                          {[a, b].map((end, i) => (
                            <line key={i} x1={end.x - nx} y1={end.y - ny} x2={end.x + nx} y2={end.y + ny}
                              stroke={NON_ASSESSABLE_INK} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                          ))}
                          {pill(label, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })}
                        </g>
                      )
                    })}
                    <g data-dimension="C">{pill(c.label, toPage(c.at))}</g>
                  </g>
                )}
                <EyeToggle at={eye} size={size} radius={handleRadius(size * 0.9)} shown={shown}
                  label={`flag #${flag.display_order}`} onToggle={() => toggleMeasures(flag.id)} />
                {handles && Object.entries(handles).map(([key, at]) => {
                  const point = toPage(at)
                  return (
                    <circle key={key} role="button" aria-label={`Drag ${key === 'AB' ? 'A and B' : key} of flag #${flag.display_order}`}
                      data-handle={key} cx={point.x} cy={point.y} r={handleRadius(size * 0.55)} fill="#ffffff" stroke={NON_ASSESSABLE_INK}
                      strokeWidth="2" vectorEffect="non-scaling-stroke" className="cursor-grab"
                      onPointerDown={(e) => pressHandle(e, flag, key)} />
                  )
                })}
              </g>
            )
          })}
        </g>

        <g data-testid="claim-badges" className="select-none">
          {drawn.filter(({ flag }) => flag.claimed_by_idr_id).map(({ flag, outline }) => {
            const box = boundsOf(outline)
            const label = claimBadgeText(flag)
            const size = text * 0.75
            const width = label.length * size * 0.62 + size
            const height = size * 1.5
            const open = () => onOpenIdr?.(flag)
            return (
              <g
                key={flag.id}
                role="link"
                tabIndex={0}
                aria-label={`Open ${label.replace('#', '')}, which claimed flag #${flag.display_order}`}
                data-claim-badge={flag.id}
                className="cursor-pointer"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={open}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  e.preventDefault()
                  open()
                }}
              >
                <title>{`${label}: constructed${flag.constructed_on ? ` ${flag.constructed_on}` : ''}`}</title>
                <rect x={box.maxX - width} y={box.minY - height / 2} width={width} height={height} rx={height / 2} fill={CLAIM_INK} />
                <text
                  x={box.maxX - width / 2}
                  y={box.minY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={size}
                  fontWeight="700"
                  fill="#ffffff"
                >
                  {label}
                </text>
              </g>
            )
          })}
        </g>

        <g data-testid="bundles" className="select-none">
          {bundles.map(bundle => {
            const members = drawn.filter(({ flag }) => bundle.flagIds.includes(flag.id))
            if (members.length === 0) return null
            const picked = bundle.id === selectedBundleId
            // A drawn outline (Phase 2b) stands for its members' rings. Its label, and one of rectangles' (Phase 2c), stays
            // inside the bundle, and readable
            const traced = scale ? bundle.outline : null
            const size = Math.max(text * 0.9, 11 / onScreen)
            const spot = traced ? labelPoint(traced) : membersLabelPoint(members.map(({ outline }) => outline), scale)
            const label = `M${bundle.number}`
            const open = picked && !overAll && !drawingLine && !calibrating
            const measured = open && !hiddenMeasures.includes(bundle.id)
            return (
              <g key={bundle.id} data-bundle-id={bundle.id}>
                {traced && (
                  <OutlineLayer key={JSON.stringify(traced)} outline={traced} scale={scale} ink={BUNDLE_INK} text={text}
                    onScreen={onScreen} handleRadius={handleRadius} native={native} snap={outlineCorner} stale={bundle.stale}
                    picked={picked} editable={open && !bundle.frozen && Boolean(onChangeOutline)} measured={measured}
                    onChange={(next) => onChangeOutline(bundle.id, next)} onRefused={onOutlineRefused} />
                )}
                {!traced && members.map(({ flag, outline }) => (
                  <polygon key={flag.id} points={svgPoints(outline)} fill="none" stroke={BUNDLE_INK}
                    strokeWidth={picked ? 4 : 2.5} strokeOpacity="0.85" vectorEffect="non-scaling-stroke"
                    className="pointer-events-none" />
                ))}
                <g
                  role={onSelectBundle ? 'button' : undefined}
                  aria-label={`Bundle ${label}`}
                  tabIndex={onSelectBundle ? 0 : undefined}
                  className={onSelectBundle ? 'cursor-pointer' : undefined}
                  onPointerDown={(e) => {
                    if (!onSelectBundle || drawingLine || calibrating) return
                    e.stopPropagation()
                    onSelectBundle(bundle.id)
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || !onSelectBundle) return
                    e.preventDefault()
                    onSelectBundle(bundle.id)
                  }}
                >
                  <title>{`Bundle ${label}: ${members.length} flags`}</title>
                  <rect x={spot.x - size * 1.3} y={spot.y - size * 0.8}
                    width={size * 2.6} height={size * 1.6} rx={size * 0.4} fill={BUNDLE_INK}
                    stroke="#ffffff" strokeWidth={picked ? 2 : 1} vectorEffect="non-scaling-stroke" />
                  <text x={spot.x} y={spot.y} textAnchor="middle"
                    dominantBaseline="central" fontSize={size} fontWeight="700" fill="#ffffff">{label}</text>
                </g>
                {traced && open && (
                  <EyeToggle at={{ x: spot.x + size * 2.4, y: spot.y }} size={size} radius={handleRadius(size * 0.8)} shown={measured}
                    label={`bundle ${label}`} onToggle={() => toggleMeasures(bundle.id)} />
                )}
              </g>
            )
          })}
        </g>

        {drawingCurb && curbPoints.length > 0 && (
          <g data-testid="curb-drawing-preview" className="pointer-events-none">
            <polyline points={svgPoints(hover ? [...curbPoints, hover] : curbPoints)} fill="none" stroke={CURB_DRAW_INK}
              strokeWidth="2.5" strokeDasharray="8 4" vectorEffect="non-scaling-stroke" />
            {curbPoints.map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r="4" fill={CURB_DRAW_INK} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
        )}

        <g data-testid="match-lines" className="select-none">
          {matchLines.map(({ line, caption, partner }) => {
            const r = lineText * 0.6
            // The caption beside the line's middle, along it (a vertical one's reading bottom to top) and on the page
            const placed = captionPlacement(line, caption, page, lineText * 0.85, lineText * 1.3)
            const lit = line.match_line_id === highlightedLineId
            const go = partner ? () => onMatchLineClick?.(line, partner) : null
            return (
              <g key={line.match_line_id} data-match-line-id={line.match_line_id}>
                <line x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} stroke={MATCH_LINE_INK} strokeWidth="2.5"
                  strokeDasharray="10 5" vectorEffect="non-scaling-stroke" className="pointer-events-none" />
                {[[line.x1, line.y1], [line.x2, line.y2]].map(([x, y]) => (
                  <g key={`${x},${y}`} className="pointer-events-none">
                    <circle cx={x} cy={y} r={r} fill="#ffffff" stroke={MATCH_LINE_INK} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={r * 1.2} fontWeight="700"
                      fill={MATCH_LINE_INK}>{line.label}</text>
                  </g>
                ))}
                <g
                  data-match-caption={line.match_line_id}
                  role={go ? 'button' : undefined}
                  tabIndex={go ? 0 : undefined}
                  aria-label={go ? `${caption}: go to page ${partner.page_number}` : undefined}
                  className={go ? 'cursor-pointer' : 'pointer-events-none'}
                  onPointerDown={(e) => { if (go) e.stopPropagation() }}
                  onClick={(e) => {
                    if (!go) return
                    e.stopPropagation()
                    go()
                  }}
                  onKeyDown={(e) => {
                    if (!go || (e.key !== 'Enter' && e.key !== ' ')) return
                    e.preventDefault()
                    go()
                  }}
                >
                  <text x={placed.x} y={placed.y} transform={`rotate(${placed.angle} ${placed.x} ${placed.y})`}
                    textAnchor="middle" dominantBaseline="central" fontSize={placed.fontSize} fontWeight="700" fill={lit ? MATCH_LINE_LIT : MATCH_LINE_INK} stroke="#ffffff" strokeWidth={lineText / 6}
                    paintOrder="stroke" textDecoration={go ? 'underline' : undefined}>
                    {caption}
                  </text>
                </g>
              </g>
            )
          })}
        </g>

        {strip && stripShown && !drawingStrip && strip.length >= 3 && (
          <g data-testid="sidewalk-strip" className="pointer-events-none">
            <title>Sidewalk strip</title>
            <polygon points={svgPoints(strip)} fill={STRIP_INK} fillOpacity="0.06" stroke={STRIP_INK} strokeWidth="2"
              vectorEffect="non-scaling-stroke" />
            <line data-testid="property-line" x1={strip[0].x} y1={strip[0].y} x2={strip[1].x} y2={strip[1].y}
              stroke={STRIP_INK} strokeWidth="4" vectorEffect="non-scaling-stroke" />
          </g>
        )}

        {drawingStrip && stripPoints.length > 0 && (
          <g data-testid="strip-drawing-preview" className="pointer-events-none">
            <polyline
              points={svgPoints(hover ? [...stripPoints, hover] : stripPoints)}
              fill="none"
              stroke={STRIP_INK}
              strokeWidth="2"
              strokeDasharray="8 4"
              vectorEffect="non-scaling-stroke"
            />
            {stripPoints.length >= 2 && (
              <line x1={stripPoints[0].x} y1={stripPoints[0].y} x2={stripPoints[1].x} y2={stripPoints[1].y}
                stroke={STRIP_INK} strokeWidth="4" vectorEffect="non-scaling-stroke" />
            )}
            {stripPoints.map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r="4" fill={STRIP_INK} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
        )}

        {(arrows.length > 0 || arrowDrag) && (
          <g data-testid="measure-arrows" className="pointer-events-none select-none">
            {[...arrows, ...(arrowDrag ? [arrowDrag] : [])].map((arrow, index) => {
              const { from, to, feet } = arrow
              const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
              const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length]
              const head = Math.min(9 / onScreen, length / 3)
              const tip = (end, way) => `M${end.x - way * head * ux - head * 0.5 * uy} ${end.y - way * head * uy + head * 0.5 * ux} `
                + `L${end.x} ${end.y} L${end.x - way * head * ux + head * 0.5 * uy} ${end.y - way * head * uy - head * 0.5 * ux}`
              const size = Math.max(text * 0.8, 11 / onScreen)
              return (
                <g key={index} data-arrow={index}>
                  <path d={`M${from.x} ${from.y} L${to.x} ${to.y} ${tip(to, 1)} ${tip(from, -1)}`} fill="none" stroke={MEASURE_INK}
                    strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  {feet !== undefined && (
                    <text x={(from.x + to.x) / 2} y={(from.y + to.y) / 2} textAnchor="middle" dominantBaseline="central"
                      fontSize={size} fontWeight="700" fill={MEASURE_INK} stroke="#ffffff" strokeWidth={size / 4} paintOrder="stroke">
                      {arrowLabel(arrow, index)}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
        )}

        {(dragged || laid.length > 0) && (
          <g data-testid="laid-flags" className="pointer-events-none select-none">
            {(dragged?.outlines ?? laid).map((outline, index) => {
              const centre = centreOf(outline)
              return (
                <g key={index}>
                  <polygon points={svgPoints(outline)} fill={LAY_INK} fillOpacity="0.15" stroke={LAY_INK} strokeWidth="2"
                    vectorEffect="non-scaling-stroke" />
                  <text x={centre.x} y={centre.y} textAnchor="middle" dominantBaseline="central" fontSize={text} fontWeight="700"
                    fill={LAY_INK} stroke="#ffffff" strokeWidth={text / 6} paintOrder="stroke">{laidFrom + index}</text>
                </g>
              )
            })}
          </g>
        )}
        {rowDrag && (
          <g data-testid="row-drag" className="pointer-events-none select-none">
            <rect x={Math.min(rowDrag.from.x, rowDrag.to.x)} y={Math.min(rowDrag.from.y, rowDrag.to.y)}
              width={Math.abs(rowDrag.to.x - rowDrag.from.x)} height={Math.abs(rowDrag.to.y - rowDrag.from.y)} fill="none"
              stroke={LAY_INK} strokeWidth="1" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
            {dragged && (
              <text data-testid="row-live" x={rowDrag.to.x + beside} y={rowDrag.to.y - beside} fontSize={beside} fontWeight="700"
                fill={LAY_INK} stroke="#ffffff" strokeWidth={beside / 4} paintOrder="stroke">{dragged.text}</text>
            )}
          </g>
        )}
        {layingArea && areaPoints.length > 0 && (
          <g data-testid="area-drawing" className="pointer-events-none select-none">
            <polygon points={svgPoints(hover ? [...areaPoints, hover] : areaPoints)} fill={LAY_INK} fillOpacity="0.1" stroke={LAY_INK}
              strokeWidth="2" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
            {areaPoints.map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r={index === 0 && areaPoints.length >= 3 ? handleRadius(4) : 4 / onScreen}
                fill={index === 0 ? '#ffffff' : LAY_INK} stroke={LAY_INK} strokeWidth="2" vectorEffect="non-scaling-stroke" />
            ))}
            {hover && scale && (
              <text x={hover.x + beside} y={hover.y - beside} fontSize={beside} fontWeight="700" fill={LAY_INK} stroke="#ffffff"
                strokeWidth={beside / 4} paintOrder="stroke">
                {`${(Math.hypot(hover.x - areaPoints.at(-1).x, hover.y - areaPoints.at(-1).y) / scale).toFixed(2)} ft`
                  + (areaPoints.length >= 2 ? ` · ${(polygonArea([...areaPoints, hover]) / (scale * scale)).toFixed(2)} SF` : '')}
              </text>
            )}
          </g>
        )}

        {/* Over everything while a row, an area, an arrow, an added flag or a cover is placed: a badge or a label takes no click then */}
        {overAll && (
          <rect data-testid="capture" x="0" y="0" width={page.width_px} height={page.height_px} fill="transparent" />
        )}

        {tracing && traceOutline && (
          <g data-testid="outline-drawing">
            <OutlineLayer outline={traceOutline} scale={scale} ink={BUNDLE_INK} text={text} onScreen={onScreen} open editable measured
              handleRadius={handleRadius} native={native} snap={outlineCorner} onChange={onTraceChange} onFirstCorner={onTraceFinish} />
            {hover && (() => {
              const from = traceOutline.vertices.at(-1)
              const ahead = outlineOf([...traceOutline.vertices, hover],
                Object.fromEntries(traceOutline.segments.flatMap(({ bulge }, index) => (bulge ? [[index, bulge]] : []))))
              const area = ahead.vertices.length >= 3 ? outlineArea(ahead, scale) : null
              const size = 12 / onScreen
              return (
                <g className="pointer-events-none">
                  <line x1={from.x} y1={from.y} x2={hover.x} y2={hover.y} stroke={BUNDLE_INK} strokeWidth="2" strokeDasharray="6 4"
                    vectorEffect="non-scaling-stroke" />
                  <text data-testid="outline-live" x={hover.x + size} y={hover.y - size} fontSize={size} fontWeight="700" fill={BUNDLE_INK}
                    stroke="#ffffff" strokeWidth={size / 4} paintOrder="stroke">
                    {`${(Math.hypot(hover.x - from.x, hover.y - from.y) / scale).toFixed(2)} ft${area === null ? '' : ` · ${area.toFixed(2)} SF`}`}
                  </text>
                </g>
              )
            })()}
          </g>
        )}

        {calibrating && first && (
          <g data-testid="calibration" className="pointer-events-none">
            {second && (
              <line x1={first.x} y1={first.y} x2={second.x} y2={second.y} stroke="#e47a0f" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            )}
            {[first, second].filter(Boolean).map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r="4" fill="#e47a0f" vectorEffect="non-scaling-stroke" />
            ))}
          </g>
        )}

        {showCorners && (
          <g data-testid="corner-marks" stroke="#dc2626" strokeWidth="2" vectorEffect="non-scaling-stroke" className="pointer-events-none">
            {[[0, 0], [page.width_px, page.height_px]].map(([x, y]) => (
              <g key={`${x},${y}`} data-corner={`${x},${y}`}>
                <line x1={x - 20} y1={y} x2={x + 20} y2={y} vectorEffect="non-scaling-stroke" />
                <line x1={x} y1={y - 20} x2={x} y2={y + 20} vectorEffect="non-scaling-stroke" />
              </g>
            ))}
          </g>
        )}
      </svg>
    </RotatedPage>
  )
}

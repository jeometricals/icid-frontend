// A corner quadrant on its page (Slice Corner Quadrant Refinements): the polygon it covers, the flags it claims, the
// measurement overlay's lines, and the handles that reshape it. Its frame is lib/cornerQuadrant.js's (feet, x right,
// y down): the right angle (the inner corner) at (0, R2), leg R1 along the bottom to (R1, R2), leg R2 up to (0, 0), the
// arc of height H out of the hypotenuse, the A x B notch at the right angle. Only R1, R2, H, A and B are distances on
// the sketch; C is a factor of the area formula and is never drawn. A C that is auto (D1, the legs' hypotenuse) follows
// R1 and R2 when a handle changes them; a C the inspector typed is never changed here.

import { autoChord, cornerQuadrant, cornerQuadrantOutline, isAutoChord } from './cornerQuadrant'
import { boundsOf, flagOutline } from './flagGeometry'
import { overlapArea } from './stripGeometry'

// A flag is claimed by a corner quadrant when at least this share of its area lies inside the quadrant's polygon
export const CLAIM_SHARE = 0.5
// How close (feet) a quadrant's corner must be to a neighbour's edge to be drawn on it (the slabs' tolerance)
export const SNAP_FT = 0.1
// The physical dimensions, which the sketch shows and the handles change
export const PHYSICAL_DIMENSIONS = ['R1', 'R2', 'H', 'A', 'B']

export const isCornerQuadrant = (flag) => flag?.shape === 'corner_quadrant'

const round2 = (value) => Math.round(value * 100) / 100

/** A polygon's area (shoelace), in its units squared. */
export function polygonArea(points) {
  let twice = 0
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    twice += p.x * q.y - q.x * p.y
  })
  return Math.abs(twice) / 2
}

/** A corner quadrant's polygon in its own frame, in feet, from its physical dimensions (C plays no part). */
export const polygonFromDimensions = (dimensions) => cornerQuadrantOutline(dimensions)

/**
 * The physical dimensions read back off a polygon polygonFromDimensions drew (its own frame, feet): {R1, R2, H, A, B},
 * each to two places. H is the arc's furthest point from the hypotenuse.
 */
export function dimensionsFromPolygon(points) {
  const [top, p1, p2, p3, p4] = points
  const notched = p1.x === top.x && p2.y === p1.y && p3.x === p2.x && p2.x > top.x
  const corner = notched ? { x: top.x, y: p3.y } : p1
  const leg1End = notched ? p4 : p2
  const R1 = leg1End.x - corner.x
  const R2 = corner.y - top.y
  const chord = Math.hypot(R1, R2)
  const arc = points.slice(notched ? 5 : 3)
  // Distance out of the hypotenuse (leg1End -> top), away from the right angle
  const H = Math.max(...arc.map(p => ((p.x - top.x) * R2 - (p.y - top.y) * R1) / chord))
  return {
    R1: round2(R1), R2: round2(R2), H: round2(H),
    A: notched ? round2(p2.x - top.x) : 0, B: notched ? round2(p3.y - p1.y) : 0,
  }
}

/**
 * How a flag's own frame (feet) sits on its page, as lib/flagGeometry.js's flagOutline places it: `toPage` takes a
 * frame point to native page pixels, `toFrame` the other way. Takes the flag and the page's px/ft; null without either.
 */
export function framePlacement(flag, scale) {
  if (!scale || flag.sketch_x == null || flag.sketch_y == null) return null
  const outline = polygonFromDimensions(flag.dimensions)
  const box = boundsOf(outline)
  const cx = (box.minX + box.maxX) / 2
  const cy = (box.minY + box.maxY) / 2
  const turn = ((flag.rotation ?? 0) * Math.PI) / 180
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  return {
    toPage: ({ x, y }) => {
      const dx = (x - cx) * scale
      const dy = (y - cy) * scale
      return { x: flag.sketch_x + dx * cos - dy * sin, y: flag.sketch_y + dx * sin + dy * cos }
    },
    toFrame: ({ x, y }) => {
      const dx = x - flag.sketch_x
      const dy = y - flag.sketch_y
      return { x: cx + (dx * cos + dy * sin) / scale, y: cy + (-dx * sin + dy * cos) / scale }
    },
  }
}

// The hypotenuse's middle and the unit normal out of it (away from the right angle), in the frame
function hypotenuse({ R1, R2 }) {
  const chord = Math.hypot(R1, R2)
  return { mid: { x: R1 / 2, y: R2 / 2 }, normal: { x: R2 / chord, y: -R1 / chord } }
}

/** The handles of a corner quadrant, in its frame (feet): {R1, R2, H, AB}, each a point. */
export function handlePoints(dimensions) {
  const { R1, R2, H, A, B } = dimensions
  const { mid, normal } = hypotenuse(dimensions)
  return {
    R1: { x: R1, y: R2 },
    R2: { x: 0, y: 0 },
    H: { x: mid.x + normal.x * H, y: mid.y + normal.y * H },
    AB: { x: Math.min(A, R1), y: R2 - Math.min(B, R2) },
  }
}

/**
 * The dimensions after a handle is dragged to a frame point (the frame of the dimensions before the drag, whose right
 * angle stays put): R1 or R2 the leg's new length, H the arc's new height (kept to 0.01-0.50 of C, the formula's range),
 * AB the notch's corner (A and B 0 or more, within the legs). The dimensions the handle doesn't name pass through, and so
 * does C, unless it is auto (isAutoChord) and R1 or R2 changed: then it is the new legs' hypotenuse.
 * Each to two places, the lengths at least 0.01.
 */
export function dragDimensions(dimensions, handle, point) {
  const { R2, C } = dimensions
  const next = { ...dimensions }
  if (handle === 'R1') next.R1 = Math.max(0.01, round2(point.x))
  else if (handle === 'R2') next.R2 = Math.max(0.01, round2(R2 - point.y))
  else if (handle === 'H') {
    const { mid, normal } = hypotenuse(dimensions)
    const height = (point.x - mid.x) * normal.x + (point.y - mid.y) * normal.y
    next.H = round2(Math.min(Math.max(height, C * 0.01, 0.01), C * 0.5))
  } else if (handle === 'AB') {
    next.A = round2(Math.min(Math.max(point.x, 0), dimensions.R1))
    next.B = round2(Math.min(Math.max(R2 - point.y, 0), R2))
  }
  if ((handle === 'R1' || handle === 'R2') && isAutoChord(dimensions)) next.C = autoChord(next.R1, next.R2)
  return next
}

/**
 * Where a reshaped corner quadrant's centre goes so its right angle stays where it was on the page: {sketch_x,
 * sketch_y}, to the hundredth of a pixel. Takes the flag as it was, the page's px/ft and the new dimensions.
 */
export function placementAfter(flag, scale, dimensions) {
  const before = framePlacement(flag, scale)
  const corner = before.toPage({ x: 0, y: flag.dimensions.R2 })
  // The new frame placed at the old centre, then moved by however far its right angle lands from the old one
  const moved = framePlacement({ ...flag, dimensions }, scale).toPage({ x: 0, y: dimensions.R2 })
  return {
    sketch_x: round2(flag.sketch_x + corner.x - moved.x),
    sketch_y: round2(flag.sketch_y + corner.y - moved.y),
  }
}

/** Why a reshaped quadrant can't be saved (the area formula's refusal), or null. */
export const reshapeProblem = (dimensions) => cornerQuadrant(dimensions).error ?? null

/**
 * The flags a corner quadrant claims (Refinement 1): the page's other flags, none a corner quadrant, with at least
 * CLAIM_SHARE of their area inside its polygon. Takes the quadrant, the page's flags and its px/ft. Returns their ids.
 */
export function claimedFlagIds(quadrant, flags, scale) {
  const polygon = flagOutline(quadrant, scale)
  if (polygon.length < 3) return []
  return flags
    .filter(flag => flag.id !== quadrant.id && !isCornerQuadrant(flag))
    .filter(flag => {
      const outline = flagOutline(flag, scale)
      const area = outline.length >= 3 ? polygonArea(outline) : 0
      return area > 0 && overlapArea(outline, polygon) / area >= CLAIM_SHARE
    })
    .map(flag => flag.id)
}

// The nearest point to p on the segment a-b
function nearestOnSegment(p, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length))
  return { x: a.x + t * dx, y: a.y + t * dy }
}

/**
 * A quadrant's outline as drawn, its corners within `tolerance` (page pixels) of a neighbour's edge moved onto it, so
 * the two meet with no sliver of page between them (Refinement 3). For drawing only: the stored shape is unchanged.
 * Takes the outline, the neighbours' outlines and the tolerance.
 */
export function snapOutline(outline, neighbours, tolerance) {
  return outline.map(point => {
    let best = null
    let bestDistance = tolerance
    for (const other of neighbours) {
      other.forEach((a, i) => {
        const near = nearestOnSegment(point, a, other[(i + 1) % other.length])
        const distance = Math.hypot(near.x - point.x, near.y - point.y)
        if (distance <= bestDistance) {
          best = near
          bestDistance = distance
        }
      })
    }
    return best ?? point
  })
}

/**
 * The measurement overlay of a corner quadrant (Refinement 2), in its frame (feet): a dimension line per physical
 * dimension, {key, from, to, label}, R1 below its leg and R2 beside its leg (`offset` feet out), H from the hypotenuse to
 * the arc, A and B along the notch (only when the notch is there); and C's label alone, with no line, `{label, at}`.
 */
export function measurementLines(dimensions, offset) {
  const { R1, R2, H, A, B, C } = dimensions
  const { mid, normal } = hypotenuse(dimensions)
  const ft = (value) => `${Number(value)} ft`
  const lines = [
    { key: 'R1', from: { x: 0, y: R2 + offset }, to: { x: R1, y: R2 + offset }, label: `R1 = ${ft(R1)}` },
    { key: 'R2', from: { x: -offset, y: R2 }, to: { x: -offset, y: 0 }, label: `R2 = ${ft(R2)}` },
    { key: 'H', from: mid, to: { x: mid.x + normal.x * H, y: mid.y + normal.y * H }, label: `H = ${ft(H)}` },
  ]
  if (A > 0 && B > 0) {
    const a = Math.min(A, R1)
    const b = Math.min(B, R2)
    lines.push(
      { key: 'A', from: { x: 0, y: R2 - b }, to: { x: a, y: R2 - b }, label: `A = ${ft(A)}` },
      { key: 'B', from: { x: a, y: R2 - b }, to: { x: a, y: R2 }, label: `B = ${ft(B)}` },
    )
  }
  return { lines, c: { label: `C = ${ft(C)}`, at: { x: R1 * 0.25, y: R2 * 0.4 } } }
}

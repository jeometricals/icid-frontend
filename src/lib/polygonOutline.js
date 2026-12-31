// A bundle's outline drawn on the page (Phase 2b): {vertices: [{x, y}], segments: [{from, to, kind, bulge}]}, the
// vertices in the page's native pixels, a side from each to the next and back to the first, each a line or an arc over
// its chord. An arc's bulge is its height above the chord, in page pixels too, positive out of the polygon. The same
// checks and area as the backend's api/services/polygon_outline.py (both test suites share polygonOutlines.json): the
// vertices' shoelace area plus each arc's segment by the OE sheet's coefficients, at the page's px/ft.

import { SLAB_TOLERANCE_FT } from './bundleGeometry'
import { COEF_TABLE } from './cornerQuadrant'
import { boundsOf, flagOutline } from './flagGeometry'
import { overlapArea, segmentsMeet, signedArea } from './stripGeometry'

export const POLYGON = 'polygon_with_arcs'
export const MIN_VERTICES = 3
export const MAX_VERTICES = 50
const MIN_SIDE_FT = 0.01
// A side made an arc starts this high, as a part of its chord
const FIRST_BULGE = 0.1
// Steps an arc is checked in (the backend's), and drawn in
const CHECK_STEPS = 16
const DRAW_STEPS = 48
// Points along each side of a flag that stand for it, when a bundle's edge is worked out
const RIM_STEPS = 8
// Less of a flag than this inside the outline, and the bundle's window says so
const COVERED = 0.99

const places = (value) => Math.round(value * 10000) / 10000
const cents = (value) => Math.round(value * 100 + 1e-6) / 100

/** Whether a measurement's outline is a drawn polygon. */
export const isPolygon = (measurement) => measurement?.outer_shape === POLYGON

/** An outline as the API takes it: rectangles [{L, W}], or a drawn one {vertices, segments}. */
export const outlineBody = (outline) => (Array.isArray(outline)
  ? { outer_dimensions: { rectangles: outline } } : { outer_shape: POLYGON, outer_dimensions: outline })

/** An outline from its corners, in order, and its arcs ({side index: bulge}). */
export const outlineOf = (points, arcs = {}) => ({
  vertices: points.map(({ x, y }) => ({ x: places(x), y: places(y) })),
  segments: points.map((_, index) => ({
    from: index, to: (index + 1) % points.length,
    ...(arcs[index] ? { kind: 'arc', bulge: places(arcs[index]) } : { kind: 'line' }),
  })),
})

/** A side's ends, {a, b}, in page pixels. */
export const sideEnds = ({ vertices }, index) => ({ a: vertices[index], b: vertices[(index + 1) % vertices.length] })

const chordOf = ({ a, b }) => Math.hypot(b.x - a.x, b.y - a.y)

/** A side's length (an arc's chord) in feet, to the hundredth. */
export const sideFeet = (outline, index, scale) => cents(chordOf(sideEnds(outline, index)) / scale)

// The direction out of the polygon across a side, one page pixel long; {x: 0, y: 0} for a side of no length
function outwardOf(outline, index) {
  const { a, b } = sideEnds(outline, index)
  const chord = chordOf({ a, b })
  if (chord === 0) return { x: 0, y: 0 }
  const way = signedArea(outline.vertices) > 0 ? -1 : 1
  return { x: (-(b.y - a.y) / chord) * way, y: ((b.x - a.x) / chord) * way }
}

/** The top of a side's arc (a line's middle), in page pixels. */
export function apexOf(outline, index) {
  const { a, b } = sideEnds(outline, index)
  const out = outwardOf(outline, index)
  const bulge = outline.segments[index].bulge ?? 0
  return { x: (a.x + b.x) / 2 + out.x * bulge, y: (a.y + b.y) / 2 + out.y * bulge }
}

// A side as it runs on the page: a line's two ends, an arc in steps
function sidePath(outline, index, steps) {
  const { a, b } = sideEnds(outline, index)
  const { kind, bulge } = outline.segments[index]
  const chord = chordOf({ a, b })
  if (kind !== 'arc' || !bulge || chord === 0) return [a, b]
  const out = outwardOf(outline, index)
  const way = Math.sign(bulge)
  const n = { x: out.x * way, y: out.y * way }
  const u = { x: (b.x - a.x) / chord, y: (b.y - a.y) / chord }
  const height = Math.abs(bulge)
  const radius = (chord * chord / 4 + height * height) / (2 * height)
  const half = Math.atan2(chord / 2, radius - height)
  const centre = { x: (a.x + b.x) / 2 - n.x * (radius - height), y: (a.y + b.y) / 2 - n.y * (radius - height) }
  const inner = Array.from({ length: steps - 1 }, (_, step) => {
    const angle = -half + (2 * half * (step + 1)) / steps
    return {
      x: centre.x + radius * (n.x * Math.cos(angle) + u.x * Math.sin(angle)),
      y: centre.y + radius * (n.y * Math.cos(angle) + u.y * Math.sin(angle)),
    }
  })
  return [a, ...inner, b]
}

/** A side's points for drawing, both ends included. */
export const drawnSide = (outline, index) => sidePath(outline, index, DRAW_STEPS)

/** The whole outline's points for drawing, each corner once. */
export const drawnOutline = (outline) => outline.vertices.flatMap((_, index) => drawnSide(outline, index).slice(0, -1))

// H/C to the hundredth (halves up) as the coefficient table's place, 1 to 50 when it has one
const ratioOf = (bulge, chord) => Math.floor((Math.abs(bulge) / chord) * 100 + 0.5 + 1e-9)

/** An outline's area in square feet, to the cent; null when an arc is off the coefficient table. */
export function outlineArea(outline, scale) {
  let caps = 0
  for (let index = 0; index < outline.segments.length; index += 1) {
    const { kind, bulge } = outline.segments[index]
    if (kind !== 'arc') continue
    const chord = chordOf(sideEnds(outline, index))
    const coef = COEF_TABLE[ratioOf(bulge, chord) - 1]
    if (!coef) return null
    caps += coef * bulge * chord
  }
  return cents((Math.abs(signedArea(outline.vertices)) + caps) / (scale * scale))
}

// Whether two sides leave their shared corner in the same direction
function doublesBack(corner, p, q) {
  const [px, py, qx, qy] = [p.x - corner.x, p.y - corner.y, q.x - corner.x, q.y - corner.y]
  return Math.abs(px * qy - py * qx) <= 1e-9 * Math.hypot(px, py) * Math.hypot(qx, qy) && px * qx + py * qy > 0
}

function pathsMeet(first, second, shared) {
  const [a, b] = [boundsOf(first), boundsOf(second)]
  if (a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY) return false
  if (shared && doublesBack(first[first.length - 1], first[first.length - 2], second[1])) return true
  for (let i = 0; i + 1 < first.length; i += 1) {
    for (let j = 0; j + 1 < second.length; j += 1) {
      if (shared && i === first.length - 2 && j === 0) continue // the two at the shared corner
      if (segmentsMeet(first[i], first[i + 1], second[j], second[j + 1])) return true
    }
  }
  return false
}

/** Why an outline can't be a bundle's, in the backend's words, or null. */
export function outlineProblem(outline, scale) {
  const count = outline.vertices.length
  if (count < MIN_VERTICES || count > MAX_VERTICES) return `An outline has ${MIN_VERTICES} to ${MAX_VERTICES} points, not ${count}`
  for (let index = 0; index < count; index += 1) {
    const chord = chordOf(sideEnds(outline, index))
    if (chord / scale < MIN_SIDE_FT) return `Side ${index + 1} is shorter than ${MIN_SIDE_FT} ft`
    const { kind, bulge } = outline.segments[index]
    if (kind === 'arc' && !COEF_TABLE[ratioOf(bulge, chord) - 1]) {
      return `Side ${index + 1}'s bulge must be between 0.01 and 0.50 of its length`
    }
  }
  if (Math.abs(signedArea(outline.vertices)) / (scale * scale) < 0.01) return 'An outline must enclose some area'
  const paths = outline.vertices.map((_, index) => sidePath(outline, index, CHECK_STEPS))
  for (let i = 0; i < count; i += 1) {
    for (let j = i + 1; j < count; j += 1) {
      const round = i === 0 && j === count - 1
      if (pathsMeet(paths[round ? j : i], paths[round ? i : j], round || j === i + 1)) {
        return `Sides ${i + 1} and ${j + 1} meet: an outline can't cross itself`
      }
    }
  }
  return outlineArea(outline, scale) > 0 ? null : 'An outline must enclose some area'
}

/** An outline with one corner moved; its arcs keep their shape (their part of the chord). */
export function withVertex(outline, index, point) {
  const vertices = outline.vertices.map((vertex, i) => (i === index ? { x: places(point.x), y: places(point.y) } : vertex))
  const moved = { ...outline, vertices }
  return {
    vertices,
    segments: outline.segments.map((side, i) => {
      const before = chordOf(sideEnds(outline, i))
      return side.kind === 'arc' && before > 0
        ? { ...side, bulge: places(side.bulge * (chordOf(sideEnds(moved, i)) / before)) } : side
    }),
  }
}

/** An outline with one side's bulge set, outward, kept to what the coefficient table takes (0.01 to 0.50 of the chord). */
export function withBulge(outline, index, bulge) {
  const chord = chordOf(sideEnds(outline, index))
  const kept = places(Math.min(chord * 0.5, Math.max(chord * 0.01, bulge)))
  return { ...outline, segments: outline.segments.map((side, i) => (i === index ? { ...side, kind: 'arc', bulge: kept } : side)) }
}

/** An outline with one side turned from a line into an arc, or back. */
export function withSideTurned(outline, index) {
  const { from, to, kind } = outline.segments[index]
  if (kind !== 'arc') return withBulge(outline, index, chordOf(sideEnds(outline, index)) * FIRST_BULGE)
  return { ...outline, segments: outline.segments.map((side, i) => (i === index ? { from, to, kind: 'line' } : side)) }
}

/** How far out of the polygon a point is from a side's chord, in page pixels: the bulge that puts the arc's top there. */
export function bulgeAt(outline, index, point) {
  const { a } = sideEnds(outline, index)
  const out = outwardOf(outline, index)
  return (point.x - a.x) * out.x + (point.y - a.y) * out.y
}

/** "Polygon: 8 vertices, 1 arc". */
export function outlineSummary({ vertices, segments }) {
  const arcs = segments.filter(({ kind }) => kind === 'arc').length
  return `Polygon: ${vertices.length} vertices, ${arcs} arc${arcs === 1 ? '' : 's'}`
}

/** The flags that reach outside an outline (a warning, not a refusal): those with less than 99% of their area in it. */
export function flagsOutside(outline, flags, scale) {
  const path = drawnOutline(outline)
  return flags.filter(flag => {
    const own = flagOutline(flag, scale)
    const area = Math.abs(signedArea(own))
    return area > 0 && overlapArea(own, path) / area < COVERED
  })
}

const inside = (point, path) => path.reduce((odd, a, index) => {
  const b = path[(index + 1) % path.length]
  return (a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x ? !odd : odd
}, false)

// How far a point is from the nearest edge of a path
function clearance(point, path) {
  return Math.min(...path.map((a, index) => {
    const b = path[(index + 1) % path.length]
    const [dx, dy] = [b.x - a.x, b.y - a.y]
    const along = dx || dy ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy))) : 0
    return Math.hypot(point.x - a.x - along * dx, point.y - a.y - along * dy)
  }))
}

// A path's centroid and area, or null for one that encloses nothing
function centroidOf(path) {
  const area = signedArea(path)
  if (Math.abs(area) < 1e-9) return null
  const sum = path.reduce((total, p, index) => {
    const q = path[(index + 1) % path.length]
    const turn = p.x * q.y - q.x * p.y
    return { x: total.x + (p.x + q.x) * turn, y: total.y + (p.y + q.y) * turn }
  }, { x: 0, y: 0 })
  return { x: sum.x / (6 * area), y: sum.y / (6 * area), area: Math.abs(area) }
}

// The nearest place to a centroid with room round it: of a grid over the box, the points within the shape at least 0.6 as
// far from its edge as the roomiest one; the centroid when the grid finds none
function roomyPoint(centroid, box, within, roomAt) {
  const steps = 24
  const spots = []
  for (let i = 0; i < steps; i += 1) {
    for (let j = 0; j < steps; j += 1) {
      const spot = {
        x: box.minX + ((i + 0.5) / steps) * (box.maxX - box.minX), y: box.minY + ((j + 0.5) / steps) * (box.maxY - box.minY),
      }
      if (within(spot)) spots.push({ ...spot, room: roomAt(spot) })
    }
  }
  if (spots.length === 0) return centroid
  const roomy = Math.max(...spots.map(({ room }) => room)) * 0.6
  const away = (spot) => Math.hypot(spot.x - centroid.x, spot.y - centroid.y)
  const { x, y } = spots.filter(({ room }) => room >= roomy).reduce((best, spot) => (away(spot) < away(best) ? spot : best))
  return { x, y }
}

const middleOf = (box) => ({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 })

/**
 * Where an outline's label sits: its centroid when that is inside it, else (a C, an L) the nearest place to it with
 * room round it (roomyPoint).
 */
export function labelPoint(outline) {
  const path = outline.vertices.flatMap((_, index) => sidePath(outline, index, CHECK_STEPS).slice(0, -1))
  const centroid = centroidOf(path)
  if (!centroid) return middleOf(boundsOf(path))
  const at = { x: centroid.x, y: centroid.y }
  if (inside(at, path)) return at
  return roomyPoint(at, boundsOf(path), (spot) => inside(spot, path), (spot) => clearance(spot, path))
}

// The places along the edge of several flags taken together: points along each one's sides, but for those where another
// flag carries on past the side (within the gap flags of a bundle may have between them)
function rimOf(outlines, gap) {
  const rim = []
  outlines.forEach((path, own) => {
    const middle = centroidOf(path)
    path.forEach((a, index) => {
      const b = path[(index + 1) % path.length]
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      if (!middle || length < 1e-9) return
      let normal = { x: (b.y - a.y) / length, y: (a.x - b.x) / length }
      if ((middle.x - a.x) * normal.x + (middle.y - a.y) * normal.y > 0) normal = { x: -normal.x, y: -normal.y }
      for (let step = 0.5; step < RIM_STEPS; step += 1) {
        const at = { x: a.x + ((b.x - a.x) * step) / RIM_STEPS, y: a.y + ((b.y - a.y) * step) / RIM_STEPS }
        const past = { x: at.x + normal.x * gap * 2, y: at.y + normal.y * gap * 2 }
        if (!outlines.some((other, index2) => index2 !== own && inside(past, other))) rim.push(at)
      }
    })
  })
  return rim
}

/**
 * Where the label of a bundle measured in rectangles sits (Phase 2c): the rectangles have no place on the page, so its
 * flags' outlines taken together stand for it, by labelPoint's rule. Flags may be SLAB_TOLERANCE_FT apart, so a centroid
 * in such a gap is still inside.
 * Takes the flags' outlines on the page (native pixels) and the page's px/ft (null without a scale).
 */
export function membersLabelPoint(outlines, scale) {
  const box = boundsOf(outlines.flat())
  const parts = outlines.map(centroidOf).filter(Boolean)
  const total = parts.reduce((sum, { area }) => sum + area, 0)
  if (!total) return middleOf(box)
  const at = {
    x: parts.reduce((sum, { x, area }) => sum + x * area, 0) / total, y: parts.reduce((sum, { y, area }) => sum + y * area, 0) / total,
  }
  const gap = Math.max(SLAB_TOLERANCE_FT * (scale ?? 1), 1e-6)
  const within = (spot) => outlines.some(path => inside(spot, path))
  if (within(at) || outlines.some(path => clearance(at, path) <= gap)) return at
  const rim = rimOf(outlines, gap)
  return roomyPoint(at, box, within, (spot) => Math.min(...rim.map(({ x, y }) => Math.hypot(spot.x - x, spot.y - y))))
}

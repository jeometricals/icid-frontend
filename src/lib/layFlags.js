// Laying several flags at once (Slice Bulk Measurement B): the Row tool's flags along a dragged line, and the Area tool's
// equal slices of a drawn polygon. Points are in the page's native pixels; dimensions in feet. A run goes along the page's
// own x or y (`axis`); a flag's length is along the run, its width across it. A piece is {shape, dimensions, rotation,
// sketch_x, sketch_y}, as a flag has them.

import { computeArea, polygonArea } from './flagArea'
import { boundsOf, flagOutline } from './flagGeometry'
import { nextDisplayOrder } from './flags'
import { outlineOf, outlineProblem } from './polygonOutline'
import { overlapArea } from './stripGeometry'

// Most flags laid at once (the backend's), and how near (feet) an end is pulled onto a flag's corner or edge
export const MAX_LAID = 100
export const LAY_SNAP_FT = 0.5
// The Area tool asks again past this many, and makes no flag smaller than this (square feet)
export const AREA_CONFIRM_OVER = 10
export const MIN_PIECE_SF = 1
// Flags sharing less than this (square feet) only touch
const OVERLAP_SF = 0.1
// A side within this many degrees of level or plumb is drawn so
const SQUARE_DEG = 2

export const TOO_SHORT = 'That run is shorter than one flag: type how many, or drag a longer one.'
export const OFF_PAGE = 'The row runs off the page: fewer flags, or start it further back.'
export const AREA_SPLIT = 'A cut would split a flag in two, since the area bends back on itself: draw it in two parts, or turn the cuts.'

const hundredth = (value) => Math.round(value * 100) / 100
const fine = (value) => Math.round(value * 1e6) / 1e6

/** A point pulled onto the nearest corner of some outlines, else onto their nearest edge, within a distance (pixels). */
export function snapToOutlines(point, outlines, within) {
  let corner = null
  let edge = null
  let [cornerAt, edgeAt] = [within, within]
  for (const outline of outlines) {
    outline.forEach((a, index) => {
      const b = outline[(index + 1) % outline.length]
      const away = Math.hypot(a.x - point.x, a.y - point.y)
      if (away <= cornerAt) [corner, cornerAt] = [a, away]
      const square = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
      if (square === 0) return
      const along = Math.max(0, Math.min(1, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / square))
      const on = { x: a.x + along * (b.x - a.x), y: a.y + along * (b.y - a.y) }
      const off = Math.hypot(on.x - point.x, on.y - point.y)
      if (off <= edgeAt) [edge, edgeAt] = [on, off]
    })
  }
  const found = corner ?? edge
  return found ? { x: found.x, y: found.y } : point
}

/** A corner being drawn, made level or plumb with the last corner and the first when it nearly is. */
export function squared(point, points) {
  const slack = Math.tan((SQUARE_DEG * Math.PI) / 180)
  const next = { ...point }
  for (const other of [points[0], points.at(-1)].filter(Boolean)) {
    const [dx, dy] = [Math.abs(point.x - other.x), Math.abs(point.y - other.y)]
    if (dx <= dy * slack) next.x = other.x
    if (dy <= dx * slack) next.y = other.y
  }
  return next
}

/** The axis a dragged box runs along: its longer side's. */
export const longerAxis = ({ from, to }) => (Math.abs(to.y - from.y) > Math.abs(to.x - from.x) ? 'y' : 'x')

/** Whether a run along an axis reads across the page as it is shown (turned by its rotation), rather than down it. */
export const runsAcross = (axis, rotation = 0) => (axis === 'x') === (rotation % 180 === 0)

/** Whether a run read left to right, or top to bottom, on the page as shown goes against its axis. */
const readsBackward = (axis, rotation = 0) => rotation === 180 || (rotation === 90 && axis === 'y') || (rotation === 270 && axis === 'x')

/** How many flags fit a run: takes its length, a flag's length and the gap between them, in feet. */
export const fillCount = (length, flagLength, gap) => Math.max(0, Math.floor((length + gap) / (flagLength + gap) + 1e-6))

/** A run's length in feet along an axis. */
export const runLength = ({ from, to }, axis, scale) => Math.abs(to[axis] - from[axis]) / scale

/**
 * A row's pieces: `count` rectangles of L x W feet, `gap` feet apart, from the drag's start along the axis towards its
 * end, on the side of the start the drag went to.
 */
export function rowPieces(drag, { axis, length, width, gap, count }, scale) {
  const cross = axis === 'x' ? 'y' : 'x'
  const way = drag.to[axis] < drag.from[axis] ? -1 : 1
  const side = drag.to[cross] < drag.from[cross] ? -1 : 1
  return Array.from({ length: count }, (_, index) => {
    const at = {
      [axis]: drag.from[axis] + way * (index * (length + gap) + length / 2) * scale,
      [cross]: drag.from[cross] + (side * width * scale) / 2,
    }
    return {
      shape: 'rectangle', dimensions: { L: length, W: width }, rotation: axis === 'x' ? 0 : 90,
      sketch_x: hundredth(at.x), sketch_y: hundredth(at.y),
    }
  })
}

// The part of a polygon on one side of a line across an axis: at or below `at` (keep -1), or at or above it (keep 1)
function side(points, axis, at, keep) {
  const cross = axis === 'x' ? 'y' : 'x'
  const inside = (p) => keep * (p[axis] - at) >= 0
  return points.flatMap((p, index) => {
    const q = points[(index + 1) % points.length]
    const out = []
    if (inside(p) !== inside(q)) {
      const t = (at - p[axis]) / (q[axis] - p[axis])
      out.push({ [axis]: at, [cross]: p[cross] + t * (q[cross] - p[cross]) })
    }
    if (inside(q)) out.push(q)
    return out
  })
}

// A polygon without repeated corners or corners on a straight side
function tidy(points) {
  const apart = points.filter((p, index) => {
    const before = points[(index - 1 + points.length) % points.length]
    return Math.hypot(p.x - before.x, p.y - before.y) > 1e-6
  })
  return apart.filter((p, index) => {
    const a = apart[(index - 1 + apart.length) % apart.length]
    const b = apart[(index + 1) % apart.length]
    return Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) > 1e-6
  })
}

// Whether a line across an axis crosses a polygon more than once, judged on both sides of a corner lying on it
const splits = (points, axis, at) => [(v) => v <= at, (v) => v < at].some(low => (
  points.filter((p, index) => low(p[axis]) !== low(points[(index + 1) % points.length][axis])).length > 2))

/** A polygon (in feet) as a piece: a rectangle when it is one square to the page, else a polygon of its own corners. */
function pieceOf(points, axis, scale) {
  const box = boundsOf(points)
  const [across, down] = [box.maxX - box.minX, box.maxY - box.minY]
  const place = { sketch_x: hundredth(((box.minX + box.maxX) / 2) * scale), sketch_y: hundredth(((box.minY + box.maxY) / 2) * scale) }
  if (points.length === 4 && Math.abs(polygonArea(points) - across * down) < 0.001) {
    const [L, W] = axis === 'x' ? [across, down] : [down, across]
    return { shape: 'rectangle', dimensions: { L: fine(L), W: fine(W) }, rotation: axis === 'x' ? 0 : 90, ...place }
  }
  const vertices = points.map(({ x, y }) => ({ x: fine(x - box.minX), y: fine(y - box.minY) }))
  return { shape: 'polygon', dimensions: { vertices }, rotation: 0, ...place }
}

/**
 * A drawn polygon cut into `count` pieces of equal area, by cuts across the axis placed where the area up to them comes to
 * each piece's share, in reading order. Takes its corners, {axis, count}, the page's px/ft and its rotation.
 * Returns {pieces, problem}: no pieces with why they can't be made.
 */
export function areaPieces(corners, { axis, count }, scale, rotation = 0) {
  const refused = (problem) => ({ pieces: [], problem })
  const drawn = outlineProblem(outlineOf(corners), scale)
  if (drawn) return refused(drawn.replace(/n outline/g, 'n area'))
  const points = corners.map(({ x, y }) => ({ x: x / scale, y: y / scale }))
  const each = polygonArea(points) / count
  if (each < MIN_PIECE_SF) return refused(`Each flag would be ${each.toFixed(2)} SF: at least ${MIN_PIECE_SF} SF each, so fewer flags.`)
  const values = points.map(p => p[axis])
  const cuts = [Math.min(...values)]
  for (let index = 1; index < count; index += 1) {
    let [low, high] = [cuts[index - 1], Math.max(...values)]
    for (let step = 0; step < 60; step += 1) {
      const middle = (low + high) / 2
      if (polygonArea(side(points, axis, middle, -1)) < each * index) low = middle
      else high = middle
    }
    cuts.push((low + high) / 2)
  }
  cuts.push(Math.max(...values))
  if (cuts.slice(1, -1).some(at => splits(points, axis, at))) return refused(AREA_SPLIT)
  const pieces = cuts.slice(1).map((to, index) => {
    let piece = points
    if (index > 0) piece = side(piece, axis, cuts[index], 1)
    if (index < count - 1) piece = side(piece, axis, to, -1)
    return pieceOf(tidy(piece), axis, scale)
  })
  return { pieces: readsBackward(axis, rotation) ? pieces.reverse() : pieces, problem: null }
}

/** The pieces' total area, in square feet. */
export const totalArea = (pieces) => pieces.reduce((sum, piece) => sum + computeArea(piece.shape, piece.dimensions), 0)

/**
 * What the pieces lie over among a page's flags: {quadrant (a corner quadrant, or null), flags (the others, by number)}.
 * Flags that only touch don't count.
 */
export function flagsUnder(pieces, flags, scale) {
  const laid = pieces.map(piece => flagOutline(piece, scale))
  const under = flags.filter(flag => {
    const outline = flagOutline(flag, scale)
    return outline.length >= 3 && laid.some(piece => overlapArea(piece, outline) / (scale * scale) > OVERLAP_SF)
  }).sort((a, b) => a.display_order - b.display_order)
  return {
    quadrant: under.find(flag => flag.shape === 'corner_quadrant') ?? null,
    flags: under.filter(flag => flag.shape !== 'corner_quadrant'),
  }
}

/** Whether every piece's middle is on its page. */
export const onPage = (pieces, page) => pieces.every(({ sketch_x: x, sketch_y: y }) => (
  x >= 0 && y >= 0 && x <= page.width_px && y <= page.height_px))

/**
 * The bodies of the flags to add: each piece with what a template writes (its own shape and size aside), numbered on from
 * the PIR's last flag. What the template doesn't say is a plain assessable 4" flag's.
 */
export function laidFlags(pieces, template, flags) {
  const { shape: _shape, dimensions: _dimensions, ...patch } = template.patch
  const plain = {
    surveyed_mark: 'number_only', surveyed_is_assessable: true, added_in_field: false,
    ...(patch.classification || patch.surveyed_thickness ? {} : { classification: 'constructed_4' }),
  }
  const first = nextDisplayOrder(flags)
  return pieces.map((piece, index) => ({ display_order: first + index, ...piece, ...plain, ...structuredClone(patch) }))
}

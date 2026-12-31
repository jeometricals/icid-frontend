// The Measure tool (Simplified Smart PIR): arrows dragged from one flag corner to another, each with the distance measured
// on site. Two arrows across each other make a rectangle (length, then width); one to three rectangles are a bundle's
// outline. An arrow is {pageId, from: {x, y}, to: {x, y}, feet}, its ends in the page's native pixels.

import { flagOutline } from './flagGeometry'
import { MAX_RECTANGLES } from './bundleGeometry'

// How near a flag's corner an arrow's end is pulled onto it: this many screen pixels, but never past this many feet
export const SNAP_SCREEN_PX = 10
export const SNAP_MAX_FT = 0.5
// An outline's corner (Phase 2b) reaches further, so it still snaps on a page zoomed out
export const OUTLINE_SNAP_MAX_FT = 1.5
// How far from square (degrees) two arrows may be and still be a length and a width
export const SQUARE_WITHIN_DEG = 20
// An arrow shorter than this (screen px) is a click, not a measurement
export const MIN_ARROW_SCREEN_PX = 8

export const NOT_ACROSS = 'The second arrow of a rectangle runs across the first (within 20° of square)'
export const ENOUGH_ARROWS = `An outline takes at most ${MAX_RECTANGLES} rectangles: bundle, undo or clear first`

/** The corners an arrow can snap to: every corner of a page's flags, in native pixels. */
export const cornersOf = (flags, scale) => flags.flatMap(flag => (flag.shape === 'arc' || flag.shape === 'corner_quadrant'
  ? [] : flagOutline(flag, scale)))

/** How far an end snaps, in page pixels. Takes the page's px/ft and how many page pixels one screen pixel is. */
export const snapDistance = (scale, pagePerScreen, maxFt = SNAP_MAX_FT) => Math.min(SNAP_SCREEN_PX * pagePerScreen, maxFt * scale)

/** A point pulled onto the nearest corner within a distance (page pixels), or as it is. */
export function snapToCorner(point, corners, within) {
  let best = null
  let nearest = within
  for (const corner of corners) {
    const distance = Math.hypot(corner.x - point.x, corner.y - point.y)
    if (distance <= nearest) {
      best = corner
      nearest = distance
    }
  }
  return best ? { x: best.x, y: best.y } : point
}

/** An arrow's length by the page's scale, in feet to the hundredth: what to expect, not what was measured. */
export const drawnFeet = ({ from, to }, scale) => Math.round((Math.hypot(to.x - from.x, to.y - from.y) / scale) * 100) / 100

/** Whether two arrows run across each other, within SQUARE_WITHIN_DEG of square. */
export function across(a, b) {
  const [ax, ay, bx, by] = [a.to.x - a.from.x, a.to.y - a.from.y, b.to.x - b.from.x, b.to.y - b.from.y]
  const lengths = Math.hypot(ax, ay) * Math.hypot(bx, by)
  return lengths > 0 && Math.abs(ax * bx + ay * by) / lengths <= Math.sin((SQUARE_WITHIN_DEG * Math.PI) / 180)
}

/** Why an arrow can't join the ones drawn, or null: three rectangles already, another page, or not across its partner. */
export function arrowProblem(arrows, next) {
  if (arrows.length >= MAX_RECTANGLES * 2) return ENOUGH_ARROWS
  if (arrows.length > 0 && arrows[0].pageId !== next.pageId) return 'An outline is measured on one page: clear these arrows first'
  if (arrows.length % 2 === 1 && !across(arrows[arrows.length - 1], next)) return NOT_ACROSS
  return null
}

/** The rectangles the arrows make, [{L, W}] in feet: each pair a length and a width; an arrow without a partner none. */
export function rectanglesFrom(arrows) {
  const found = []
  for (let index = 0; index + 1 < arrows.length; index += 2) found.push({ L: arrows[index].feet, W: arrows[index + 1].feet })
  return found
}

/** What an arrow is called on the sketch: its rectangle's letter and side, "A length 15'". */
export const arrowLabel = (arrow, index) => `${String.fromCharCode(65 + Math.floor(index / 2))} ${index % 2 ? 'width' : 'length'} ${Number(arrow.feet)}'`

// Measurement bundles (Slices Y3b-2, Y4a): several flags of one page, of one pay item and thickness, sharing edges in one
// chain, measured as one outline of 1 to 3 rectangles. The checks mirror the backend's bundle route (its 400 messages
// and order) so the modal can refuse what the server would; the edge test is a port of the backend's
// api/services/construction_slabs.py (`abut`, within SLAB_TOLERANCE_FT).

import { classificationOf } from './classification'
import { computeArea } from './flagArea'
import { flagOutline } from './flagGeometry'

// How close two edges must lie to count as one, in feet (the backend's SLAB_TOLERANCE_FT)
export const SLAB_TOLERANCE_FT = 0.1
// How far a flag's share of a bundle may be from the size it was first saved with before it warns, in percent (the
// backend's DRIFT_LIMIT_PCT)
export const DRIFT_LIMIT_PCT = 25
// How many rectangles an outline takes
export const MAX_RECTANGLES = 3

// A polygon's edges, each [from, to], the last closing it
const edges = (points) => points.map((point, i) => [point, points[(i + 1) % points.length]])

// Whether another edge runs along an edge: both its ends within the tolerance of the edge's line, covering more than it
function along([a, b], other) {
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (length < 1e-9) return false
  const ux = (b.x - a.x) / length
  const uy = (b.y - a.y) / length
  if (other.some(q => Math.abs((q.x - a.x) * uy - (q.y - a.y) * ux) > SLAB_TOLERANCE_FT)) return false
  const [t0, t1] = other.map(q => (q.x - a.x) * ux + (q.y - a.y) * uy).sort((p, q) => p - q)
  return Math.min(t1, length) - Math.max(t0, 0) > SLAB_TOLERANCE_FT
}

/** Whether two outlines (in feet) share an edge: an edge of one runs along an edge of the other. */
export function abut(a, b) {
  const others = edges(b)
  return edges(a).some(edge => others.some(other => along(edge, other)))
}

// A flag's outline on its page, in feet
const outlineFt = (flag, scale) => flagOutline(flag, scale).map(({ x, y }) => ({ x: x / scale, y: y / scale }))

/** The flags a chain starting from the first doesn't reach (each reached flag reaching those sharing an edge with it). */
export function unconnected(flags, scale) {
  const outlines = flags.map(flag => outlineFt(flag, scale))
  const reached = new Set([0])
  const frontier = [0]
  while (frontier.length) {
    const current = frontier.pop()
    outlines.forEach((outline, index) => {
      if (!reached.has(index) && abut(outlines[current], outline)) {
        reached.add(index)
        frontier.push(index)
      }
    })
  }
  return flags.filter((_, index) => !reached.has(index))
}

// What a bundle's members share, as the refusal names each: assessable and non-assessable flags bundle together
const SHARED = [['pay item', flag => flag.pay_item_id ?? ''], ['thickness', flag => flag.surveyed_thickness]]

const flagName = (flag) => `Flag ${flag.display_order}`
const flagNames = (flags) => `Flag${flags.length === 1 ? '' : 's'} ${flags.map(flag => flag.display_order).sort((a, b) => a - b).join(', ')}`

/**
 * What keeps flags from sharing a bundle's pay item and thickness, as the backend's classification_problem says it: for
 * each, the flags that differ from the one most of them have (from the first flag's on a tie); null when they share both.
 */
export function classificationProblem(flags) {
  const found = SHARED.flatMap(([name, read]) => {
    const values = flags.map(read)
    const count = (value) => values.filter(other => other === value).length
    const common = values.reduce((best, value) => (count(value) > count(best) ? value : best), values[0])
    const odd = flags.filter((_, index) => values[index] !== common)
    return odd.length ? [`${name} differs on ${flagNames(odd)} (from ${flagName(flags[values.indexOf(common)])})`] : []
  })
  return found.length ? `Can't bundle: ${found.join('; ')}` : null
}

/**
 * Why flags can't be bundled, as the backend's route says it, in its order; null when they can.
 * Takes the selected flags (all on one page) and the page's px/ft.
 */
export function bundleProblem(flags, scale) {
  if (flags.length < 2) return 'A bundle takes at least two flags'
  if (!scale) return "Set this page's scale first"
  for (const flag of flags) {
    if (classificationOf(flag) === 'existing') return `${flagName(flag)} is existing: existing flags can't be bundled`
    if (classificationOf(flag) === 'tree') return `${flagName(flag)} is a tree: trees can't be bundled`
    if (flag.claimed_by_idr_id) return `${flagName(flag)} is claimed by IDR ${flag.claimed_by_idr_number ?? ''}`.trim()
    if (flag.bundled) return `${flagName(flag)} is already in a bundle`
    if (flagOutline(flag, scale).length === 0) return `${flagName(flag)} has no place on the page`
  }
  const differs = classificationProblem(flags)
  if (differs) return differs
  const apart = unconnected(flags, scale)
  if (apart.length) return `${apart.map(flagName).join(', ')} ${apart.length === 1 ? "doesn't" : "don't"} abut the rest`
  return null
}

/** Why rectangles ([{L, W}] as typed) aren't an outline: 1 to 3 of them, each length a number above 0; null when they are. */
export function rectanglesProblem(rectangles) {
  if (rectangles.length < 1 || rectangles.length > MAX_RECTANGLES) return 'An outline takes 1 to 3 rectangles'
  const bad = rectangles.findIndex(({ L, W }) => !(Number(L) > 0) || !(Number(W) > 0))
  return bad >= 0 ? `Rectangle ${String.fromCharCode(65 + bad)} needs a length and a width above 0` : null
}

// Square feet to the cent, halves up (as the backend's Decimal rounding)
const cents = (value) => Math.round((value + Number.EPSILON) * 100) / 100

/** An outline's area: each rectangle's L x W to the cent, summed (the backend's outer_area). */
export const outerArea = (rectangles) => cents(rectangles.reduce((sum, { L, W }) => sum + cents(Number(L) * Number(W)), 0))

/**
 * The flags whose share of an outline would be more than DRIFT_LIMIT_PCT from the size they were first saved with: a
 * warning, never a refusal. A flag from before first sizes were kept isn't one.
 * Takes the flags and the outline's area; returns [{flag, pct}] (pct whole, signed).
 */
export function driftedFlags(flags, outline) {
  const own = flags.reduce((sum, flag) => sum + Number(flag.computed_quantity ?? 0), 0)
  if (!(own > 0)) return []
  return flags.flatMap(flag => {
    const original = flag.original_dimensions
    const area = original ? computeArea(original.shape, original.dimensions) : null
    if (!(area > 0)) return []
    const pct = ((outline * Number(flag.computed_quantity ?? 0)) / own - area) / area * 100
    return Math.abs(pct) > DRIFT_LIMIT_PCT ? [{ flag, pct: Math.round(pct) }] : []
  })
}

/** A drift in words: "31% over the size it was first saved with". */
export const driftText = (pct) => `${Math.abs(Math.round(pct))}% ${pct > 0 ? 'over' : 'under'} the size it was first saved with`

/**
 * The workspace's bundle numbers: M1, M2, ... per PIR, by each bundle's lowest flag number (display_order). A report
 * numbers its own bundles per IDR, so the two can differ.
 * Takes the PIR's flags; returns {measurement_id: number}.
 */
export function bundleNumbers(flags) {
  const lowest = {}
  for (const flag of flags) {
    if (!flag.bundled || !flag.measurement_id) continue
    lowest[flag.measurement_id] = Math.min(lowest[flag.measurement_id] ?? Infinity, flag.display_order)
  }
  return Object.fromEntries(Object.keys(lowest)
    .sort((a, b) => lowest[a] - lowest[b] || a.localeCompare(b))
    .map((id, index) => [id, index + 1]))
}

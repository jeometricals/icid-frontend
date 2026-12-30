// A new flag's starting values
import { classificationOf } from './classification'

/** The display order a new flag starts with: one past the highest of the PIR's flags, or 1 for its first. */
export function nextDisplayOrder(flags) {
  return flags.length === 0 ? 1 : Math.max(...flags.map(flag => flag.display_order)) + 1
}

// How big a flag added in the field starts, in feet
export const ADDED_FLAG_DIMENSIONS = { L: 5, W: 5 }

/**
 * The body of a flag added in the field (Simplified Smart PIR): a 5 x 5 ft rectangle at the clicked point, of the
 * classification picked. The backend records who added it; an inspector's bills once it is confirmed.
 */
export const addedFlagValues = (classification, { x, y }, flags) => ({
  display_order: nextDisplayOrder(flags),
  shape: 'rectangle',
  dimensions: { ...ADDED_FLAG_DIMENSIONS },
  sketch_x: Math.round(x * 100) / 100,
  sketch_y: Math.round(y * 100) / 100,
  rotation: 0,
  added_in_field: true,
  classification,
})

// The dimensions (feet) a flag of each shape is placed with: a 5 ft piece, to be edited in the panel (a corner
// quadrant a small corner, no correction, its C the automatic one: √(6² + 6²))
export const DEFAULT_DIMENSIONS = {
  rectangle: { L: 5, W: 5 },
  trapezoid: { a: 4, b: 6, w: 5 },
  triangle: { a: 5, b: 5 },
  polygon: { vertices: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }, { x: 0, y: 5 }] },
  arc: { r: 5, theta: Math.PI },
  corner_quadrant: { H: 2, C: 8.49, R1: 6, R2: 6, A: 0, B: 0 },
}

// What a new flag takes from the last flag saved in the workspace (Slice Bulk Measurement A): its classification, pay
// item, rotation and defect codes; its dimensions too when it is of the same shape. Never its place, number or reported
// quantity. A corner quadrant is never inherited from (its classification is forced by the backend).
const INHERITED_FIELDS = [
  'rotation', 'surveyed_mark', 'surveyed_is_assessable', 'surveyed_non_assessable_reason', 'surveyed_thickness',
  'pay_item_id', 'defect_codes',
]

/** Whether a saved flag is one a new flag may inherit from: any but a corner quadrant. */
export const inheritsFrom = (flag) => Boolean(flag) && flag.shape !== 'corner_quadrant'

/**
 * The body of a flag placed by a click: the next display order, the shape with its default dimensions, centred on
 * the clicked point (native page pixels) and unrotated, marked "number only", assessable, constructed 4" (its pay item
 * the backend's default). With `last` (the last flag saved in the workspace, Slice Bulk Measurement A) it takes that
 * flag's classification, survey, pay item, rotation and defect codes, and its dimensions when it is of the same shape;
 * a corner quadrant as `last` counts as none, and a new corner quadrant takes only the rotation. An override of the last
 * flag's assessability is that flag's own.
 */
export function newFlagValues(shape, { x, y }, flags, last = null) {
  const values = {
    display_order: nextDisplayOrder(flags),
    shape,
    dimensions: structuredClone(DEFAULT_DIMENSIONS[shape]),
    sketch_x: Math.round(x * 100) / 100,
    sketch_y: Math.round(y * 100) / 100,
    rotation: 0,
    surveyed_mark: 'number_only',
    surveyed_is_assessable: true,
    classification: 'constructed_4',
    added_in_field: false,
  }
  if (!inheritsFrom(last)) return values
  if (shape === 'corner_quadrant') return { ...values, rotation: last.rotation ?? 0 }
  const overridden = last.is_assessable_override !== null && last.is_assessable_override !== undefined
  for (const field of INHERITED_FIELDS) {
    // A null pay item isn't sent: the backend then gives a non-assessable flag its thickness's
    if (last[field] === undefined || (field === 'pay_item_id' && last[field] === null)) continue
    if (overridden && field.startsWith('surveyed_') && field.includes('assessable')) continue
    // A flag added in the field carries no mark; a flag of the survey carries one
    if (field === 'surveyed_mark' && last[field] === 'none') continue
    values[field] = structuredClone(last[field])
  }
  values.classification = classificationOf(last)
  if (last.shape === shape && last.dimensions) values.dimensions = structuredClone(last.dimensions)
  return values
}

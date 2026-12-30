// Utility covers (Simplified Smart PIR): a feature the Cover tool places. On a flag, with a size, it comes off the flag's
// area; without a size, or off every flag, it is a marker and nothing comes off.

export const COVER_TYPES = [
  { value: 'utility_cover', label: 'Utility cover' },
  { value: 'manhole', label: 'Manhole' },
  { value: 'grate', label: 'Grate' },
]
// A cover under this many square feet doesn't come off a bundle (the backend's MIN_DEDUCTION_SF)
export const BUNDLE_MIN_SF = 1

/** Whether a feature is one the Cover tool places. */
export const isCover = (feature) => COVER_TYPES.some(({ value }) => value === feature?.feature_type)

const side = (typed) => (typed.trim() !== '' && Number(typed) > 0 && Number.isFinite(Number(typed)) ? Number(typed) : null)

/**
 * A cover's size from what is typed: {shape: 'circle', diameter} or {shape: 'rectangle', length, width}, text in feet.
 * Returns {size: {shape, dimensions, area} or null when nothing is typed, problem: text or null}.
 */
export function coverSize({ shape, diameter = '', length = '', width = '' }) {
  const typed = shape === 'circle' ? [diameter] : [length, width]
  if (typed.every(value => value.trim() === '')) return { size: null, problem: null }
  const sides = typed.map(side)
  if (sides.includes(null)) return { size: null, problem: shape === 'circle' ? 'A diameter above 0, or blank.' : 'A length and a width above 0, or both blank.' }
  const [a, b] = sides
  return shape === 'circle'
    ? { size: { shape, dimensions: { r: a / 2 }, area: Math.round(Math.PI * (a / 2) ** 2 * 100) / 100 }, problem: null }
    : { size: { shape, dimensions: { L: a, W: b }, area: Math.round(a * b * 100) / 100 }, problem: null }
}

/** The feature a cover is saved as: its type, place, the flag it is on (or null) and its size (coverSize's, or null). */
export const newCoverValues = (type, point, flag, size) => ({
  feature_type: type,
  area_impact: flag && size ? 'subtract' : 'marker_only',
  flag_id: flag?.id ?? null,
  sketch_x: Math.round(point.x * 100) / 100,
  sketch_y: Math.round(point.y * 100) / 100,
  rotation: size?.shape === 'rectangle' ? flag?.rotation ?? 0 : 0,
  shape: size?.shape ?? null,
  dimensions: size?.dimensions ?? null,
})

/** What saving a cover does, in words, before it is saved. */
export function coverEffect(flag, size) {
  if (!flag) return 'Not on a flag: a marker only, nothing comes off.'
  if (!size) return `On flag #${flag.display_order}, no size: a marker only, nothing comes off.`
  if (flag.bundled && size.area < BUNDLE_MIN_SF) return `${size.area.toFixed(2)} SF: under 1 SF, so it doesn't come off the bundle.`
  return `${size.area.toFixed(2)} SF comes off flag #${flag.display_order}.`
}

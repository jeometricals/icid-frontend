// Detectable warning units (DWUs, pilot sweep #3 D'): a detectable_warning feature placed from its template, a
// rectangle width (L) by depth (W) in feet, billed to the contractor in SF under 4.13 DE.

export const DWU_TYPE = 'detectable_warning'
// The size the template places, in feet: 2' wide, 4' deep
export const DWU_DEFAULT_DIMENSIONS = { L: 2, W: 4 }
// The pay item a DWU bills under by default (the backend gives it one created without a pay item)
export const DWU_PAY_ITEM = '4.13 DE'

/** Whether a feature is a DWU. */
export const isDwu = (feature) => feature?.feature_type === DWU_TYPE

/** Whether a contract item is in square feet, whatever its spelling (S.F., SF, sf): the one unit a DWU bills in. */
export const isSquareFoot = (item) => (item.pay_unit ?? '').replace(/[^A-Za-z]/g, '').toUpperCase() === 'SF'

/** A new DWU at a point of the page (native pixels), as its template places it: 2' x 4', not turned. */
export const newDwuValues = (point) => ({
  feature_type: DWU_TYPE,
  area_impact: 'marker_only',
  sketch_x: Math.round(point.x * 100) / 100,
  sketch_y: Math.round(point.y * 100) / 100,
  rotation: 0,
  shape: 'rectangle',
  dimensions: { ...DWU_DEFAULT_DIMENSIONS },
})

/** A width or depth as typed: a number above 0 with at most 2 decimal places. */
export const validDwuSide = (text) => /^\d+(\.\d{1,2})?$/.test(String(text).trim()) && Number(text) > 0

/** A DWU's area from its width and depth (feet), to the cent as the backend stores it; null for either not valid. */
export function dwuArea(width, depth) {
  if (!validDwuSide(width) || !validDwuSide(depth)) return null
  return Math.round(Number(width) * Number(depth) * 100) / 100
}

/** A DWU's size as the sketch and the Construction Report label it: "DWU 2'×4'"; its type's name for another shape. */
export function dwuLabel(feature) {
  const dims = feature?.dimensions
  if (feature?.shape !== 'rectangle' || dims?.L == null || dims?.W == null) return 'DWU'
  return `DWU ${Number(dims.L)}'×${Number(dims.W)}'`
}

/**
 * Where a DWU's rotation handle sits (page pixels): above the middle of its top edge, `offset` page pixels out,
 * turned with it about its centre (rotation clockwise, y down, as lib/flagGeometry.js turns it). Takes the DWU (its
 * place, rotation and {L, W}), the page's px/ft and the offset. Returns {x, y, edge: {x, y} (the top edge's middle)}.
 */
export function dwuHandle(feature, scale, offset) {
  const half = (Number(feature.dimensions?.W ?? 0) * scale) / 2
  const turn = ((feature.rotation ?? 0) * Math.PI) / 180
  const along = (d) => ({ x: feature.sketch_x + d * Math.sin(turn), y: feature.sketch_y - d * Math.cos(turn) })
  return { ...along(half + offset), edge: along(half) }
}

/** The bearing of a point from a centre, in degrees clockwise from straight up (y down): 0 above, 90 to the right. */
export const bearingOf = (centre, point) => (Math.atan2(point.x - centre.x, centre.y - point.y) * 180) / Math.PI

/** A rotation in degrees within [0, 360), to one decimal place. */
export function normalDegrees(degrees) {
  const turned = ((degrees % 360) + 360) % 360
  const rounded = Math.round(turned * 10) / 10
  return rounded >= 360 ? 0 : rounded
}

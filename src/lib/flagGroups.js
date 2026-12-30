// How the sketch dresses a page's flags as the DOT Construction Report does: each flag's fill, the "4" Conc." /
// "7" Conc." labels on runs of same-thickness flags, and the A-labels of the non-assessable areas
import { abut } from './bundleGeometry'
import { classificationOf, isConstructed } from './classification'
import { boundsOf, flagOutline } from './flagGeometry'

/**
 * A flag's fill on the sketch, by its classification (Simplified Smart PIR): 'stipple' (light blue) constructed 4",
 * 'tan' constructed 7" (a 7" assessed as 4" included), 'white' existing, 'tree' (green) a tree; a corner quadrant is
 * white too (no thickness: pilot sweep #3). Whether it is assessable shows in the cross, not the fill.
 */
export function flagFill(flag) {
  if (flag.shape === 'corner_quadrant') return 'white'
  return { constructed_7: 'tan', existing: 'white', tree: 'tree' }[classificationOf(flag)] ?? 'stipple'
}

/** Whether the sketch crosses a flag out: one not assessable, but not a corner quadrant, an existing flag or a tree. */
export const crossedOut = (flag) => flag.surveyed_is_assessable === false && isConstructed(flag)
  && flag.shape !== 'corner_quadrant'

// The slab a thickness is poured at, for the group labels: a 7" assessed as 4" is still a 7" slab
const SLAB = { '4in': '4', '7in': '7', '7in_as_4in': '7' }
// Flags labelled by what they are, each on its own at its middle (pilot sweep #3)
const OWN_LABELS = { existing: 'Existing', tree: 'Tree', corner_quadrant: 'Corner Qd' }

const ownKind = (flag) => (!isConstructed(flag) ? classificationOf(flag) : flag.shape === 'corner_quadrant' ? 'corner_quadrant' : null)

export const groupLabel = (slab) => OWN_LABELS[slab] ?? `${slab}" Conc.`

/**
 * The runs of a page's flags that share a slab thickness, in display order: consecutive flags of the same slab that
 * touch make one run (a flag joins the run when it shares an edge, within SLAB_TOLERANCE_FT, with a flag already in
 * it: lib/bundleGeometry.js's abut, as the Construction Report's slabs do), and a flag of another thickness, one that
 * can't be drawn, or one drawn apart from the run ends it. Each run is {slab, label, flagIds, x, y}: (x, y) is the
 * middle of the run's bounding box, in page pixels, or for a run of one flag just under it, so the label stays off the
 * flag's own number and defect codes. An existing flag ("Existing"), a tree ("Tree") and a corner quadrant ("Corner Qd") are each a
 * run of their own, labelled at its middle (pilot sweep #3), and end the run before. Returns [] without a scale.
 */
export function thicknessRuns(flags, scale) {
  const runs = []
  let current = null
  const ordered = [...flags].sort((a, b) => a.display_order - b.display_order)
  for (const flag of ordered) {
    const own = ownKind(flag)
    const slab = own ?? SLAB[flag.surveyed_thickness]
    const outline = flagOutline(flag, scale)
    if (!slab || outline.length === 0) {
      current = null
      continue
    }
    const feet = outline.map(({ x, y }) => ({ x: x / scale, y: y / scale }))
    if (own || !current || current.own || current.slab !== slab || !current.outlines.some(other => abut(feet, other))) {
      current = { slab, own: Boolean(own), flagIds: [], points: [], outlines: [] }
      runs.push(current)
    }
    current.flagIds.push(flag.id)
    current.points.push(...outline)
    current.outlines.push(feet)
  }
  return runs.map(({ slab, own, flagIds, points }) => {
    const box = boundsOf(points)
    const single = flagIds.length === 1 && !own
    return {
      slab,
      label: groupLabel(slab),
      flagIds,
      x: (box.minX + box.maxX) / 2,
      y: single ? box.maxY + labelSize(scale) : (box.minY + box.maxY) / 2,
    }
  })
}

/**
 * A page's non-assessable areas with the labels the sketch gives them (A1, A2, ...): numbered at render time, in
 * the display order of their flags and then their own. Areas of flags not given are left out.
 * Returns [{area, label}].
 */
export function labelledAreas(areas, flags) {
  const flagOrder = new Map(flags.map(flag => [flag.id, flag.display_order]))
  return areas
    .filter(area => flagOrder.has(area.flag_id))
    .sort((a, b) => flagOrder.get(a.flag_id) - flagOrder.get(b.flag_id) || a.display_order - b.display_order)
    .map((area, index) => ({ area, label: `A${index + 1}` }))
}

/** The height (page pixels) of the sketch's lettering: about a foot at the page's scale, never under 10. */
export const labelSize = (scale) => Math.max(10, (scale ?? 0) * 1.1)

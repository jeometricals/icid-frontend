// Applying flag templates to several flags, and what a flag saves as one (Slices Bulk Measurement A and B)

import { classificationLabel, classificationOf } from './classification'
import { markLabel, nonAssessableReasonLabel, shapeLabel } from '../data/flagEnums'

// Most flags one bulk edit takes (the backend's)
export const MAX_TEMPLATE_FLAGS = 200

/** A saved template as the menu applies it: the built-in ones' {id, name, description, patch}, with its scope and can_edit. */
export const asMenuTemplate = (saved) => ({ ...saved, id: saved.template_id, description: describePatch(saved.patch) })

/**
 * What a flag saves as a template: its shape and size, what it is, its thickness, mark, assessability and defect codes.
 * A flag added in the field has no mark to save, and one whose assessability was overridden doesn't save it.
 */
export function patchFrom(flag) {
  const patch = {
    shape: flag.shape,
    dimensions: structuredClone(flag.dimensions),
    classification: classificationOf(flag),
    surveyed_thickness: flag.surveyed_thickness,
    defect_codes: [...(flag.defect_codes ?? [])],
  }
  if (flag.surveyed_mark !== 'none') patch.surveyed_mark = flag.surveyed_mark
  if (flag.is_assessable_override === null || flag.is_assessable_override === undefined) {
    patch.surveyed_is_assessable = flag.surveyed_is_assessable
    patch.surveyed_non_assessable_reason = flag.surveyed_non_assessable_reason ?? null
  }
  return patch
}

const feet = (value) => String(Number(Number(value).toFixed(2)))

/** What a template writes, in words: 'Rectangle 5 × 5 ft, constructed 4", number only, assessable'. */
export function describePatch(patch) {
  const words = []
  const { shape, dimensions: size } = patch
  if (shape) {
    words.push(shape === 'rectangle' ? `${feet(size.L)} × ${feet(size.W)} ft` : shapeLabel(shape))
  }
  if (patch.classification) words.push(classificationLabel(patch))
  else if (patch.surveyed_thickness) words.push(classificationLabel({ surveyed_thickness: patch.surveyed_thickness }))
  if (patch.surveyed_thickness === '7in_as_4in') words.push('assessed as 4"')
  if (patch.surveyed_mark) words.push(markLabel(patch.surveyed_mark))
  if (!['existing', 'tree'].includes(patch.classification)) {
    if (patch.surveyed_is_assessable) words.push('Assessable')
    else if (patch.surveyed_is_assessable === false) words.push(`Not assessable: ${nonAssessableReasonLabel(patch.surveyed_non_assessable_reason)}`)
  }
  if (patch.defect_codes?.length) words.push(`Defects ${patch.defect_codes.join(', ')}`)
  return words.join(' · ')
}

/**
 * The flags a Shift-click selects: those on the clicked flag's page whose display order lies between the anchor's
 * (the flag last clicked) and the clicked one's, both included. Takes the PIR's flags, the anchor's id (or null) and
 * the clicked flag. Returns their ids by display order; only the clicked one when the anchor is gone or on another page.
 */
export function rangeIds(flags, anchorId, clicked) {
  const anchor = flags.find(flag => flag.id === anchorId)
  if (!anchor || anchor.pir_page_id !== clicked.pir_page_id) return [clicked.id]
  const low = Math.min(anchor.display_order, clicked.display_order)
  const high = Math.max(anchor.display_order, clicked.display_order)
  return flags
    .filter(flag => flag.pir_page_id === clicked.pir_page_id && flag.display_order >= low && flag.display_order <= high)
    .sort((a, b) => a.display_order - b.display_order)
    .map(flag => flag.id)
}

/** The toolbar's count: "3 flags selected", with "(2 on this page)" when the PIR has more than one page. */
export function selectionText(total, onThisPage, pageCount) {
  const text = `${total} flag${total === 1 ? '' : 's'} selected`
  return pageCount > 1 ? `${text} (${onThisPage} on this page)` : text
}

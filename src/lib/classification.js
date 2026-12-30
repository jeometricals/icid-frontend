// What a flag is (Simplified Smart PIR): one of four classifications, worked out by the backend from the flag's own
// fields and picked by a person in one click. The colours are the sketch's: each flag's outline and its fill.

export const CLASSIFICATIONS = [
  { value: 'constructed_4', label: 'Constructed 4"', color: '#2563eb', background: '#dbeafe' },
  { value: 'constructed_7', label: 'Constructed 7"', color: '#a16207', background: '#eed9b0' },
  { value: 'existing', label: 'Existing', color: '#6b7280', background: '#ffffff' },
  { value: 'tree', label: 'Tree', color: '#15803d', background: '#bbf7d0' },
]

/** A flag's classification, as the backend gives it; worked out the same way for a flag without one. */
export function classificationOf(flag) {
  if (flag.classification) return flag.classification
  if (flag.is_tree) return 'tree'
  if (flag.is_existing) return 'existing'
  return ['7in', '7in_as_4in'].includes(flag.surveyed_thickness) ? 'constructed_7' : 'constructed_4'
}

const entryOf = (flag) => CLASSIFICATIONS.find(({ value }) => value === classificationOf(flag)) ?? CLASSIFICATIONS[0]

/** The words for a flag's classification: 'Constructed 4"', "Tree". */
export const classificationLabel = (flag) => entryOf(flag).label

/** The colour a flag is outlined in on the sketch. */
export const classificationColor = (flag) => entryOf(flag).color

/** Whether a flag is poured by the contractor: not sidewalk that stays, and not a tree. */
export const isConstructed = (flag) => ['constructed_4', 'constructed_7'].includes(classificationOf(flag))

/** Whether a flag was added in the field and still waits for an OE, an RE or an admin: it doesn't bill until then. */
export const awaitsConfirmation = (flag) => Boolean(flag.added_in_field) && !flag.added_flag_confirmed

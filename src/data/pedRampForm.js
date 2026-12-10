// NYC DOT's Pedestrian Ramp Inspection Form (version 1.6), as the backend stores it (migration 047): a corner's
// choices and fields (sections 1-3) and a ramp's (section 5), with the form's words for each

const options = (pairs) => pairs.map(([value, label]) => ({ value, label }))

// DOT's lists (migration 048; one-way): the 13 entities, curb material without cobblestone, DWS colour without yellow,
// DWS material with preformed plastic split, and no "other" material
export const ENTITIES = options([
  ['ddc_city_agency_capital', 'DDC City Agency Sponsored Capital Project'],
  ['ddc_landmark_ped_ramp', 'DDC Landmark Ped Ramp Contract'], ['ddc_dot_ped_ramp', 'DDC Managed DOT Ped Ramp Contract'],
  ['ddc_prior_notice', 'DDC Prior Notice Contract'], ['ddc_ta_ped_ramp', 'DDC TA Ped Ramp Contract'], ['dep', 'DEP'],
  ['dob', 'DOB'], ['dpr', 'DPR'], ['edc', 'EDC'], ['mta', 'MTA'], ['nysdot', 'NYSDOT'], ['sca', 'SCA'], ['other', 'Other'],
])
export const TRAFFIC_CONTROLS = options([
  ['signal', 'Signal'], ['signal_aps', 'Signal with APS'], ['stop_yield', 'Stop / yield'], ['none', 'None'],
])
export const CORNER_TYPES = options([
  ['intersection_corner', 'Intersection corner'], ['island_median', 'Island / median'], ['mid_block', 'Mid-block'],
  ['top_of_t', 'Top of "T"'],
])
export const CORNER_DIRECTIONS = options(['SW', 'NW', 'NE', 'SE', 'N', 'S', 'E', 'W'].map(value => [value, value]))
export const CONTRACT_TYPES = options([['simple', 'Simple'], ['complex', 'Complex']])
export const CURB_MATERIALS = options([
  ['steel_faced', 'Steel faced concrete'], ['concrete', 'Concrete'], ['concrete_and_gutter', 'Concrete curb and gutter'],
  ['granite', 'Granite'], ['bluestone', 'Bluestone'], ['other', 'Other'],
])
export const SIDEWALK_MATERIALS = options([
  ['concrete', 'Concrete'], ['pigmented_concrete', 'Pigmented concrete'], ['bluestone', 'Bluestone'],
  ['cobblestone', 'Cobblestone'], ['other', 'Other'],
])
export const YES_NO_NA = options([['yes', 'Yes'], ['no', 'No'], ['na', 'N/A']])
export const DWS_COLORS = options([
  ['red', 'Red'], ['white', 'White'], ['dark_on_light', 'Dark on light'], ['light_on_dark', 'Light on dark'], ['other', 'Other'],
])
export const DWS_MATERIALS = options([
  ['preformed_plastic_embedded', 'Preformed plastic (embedded)'],
  ['preformed_plastic_surface_applied', 'Preformed plastic (surface applied)'],
  ['cast_in_place_surface_applied', 'Cast in place (surface applied)'], ['cast_iron', 'Cast iron'], ['stone', 'Stone'],
  ['concrete_tile', 'Concrete tile'],
])
export const CONSTRUCTIONS = options([
  ['existing_ramp', 'Existing ramp'], ['ramp_removed', 'Ramp removed'], ['new_install', 'New install'],
  ['upgrade', 'Upgrade'],
])
export const ACTIONS_TAKEN = options([
  ['ada_compliant_constructed', 'ADA compliant ramp constructed'],
  ['max_extent_feasible', 'Constructed to the maximum extent feasible'],
  ['ada_compliant_exists', 'ADA compliant ramp exists'], ['ramp_removed', 'Ramp removed'], ['other', 'Other'],
])

// A corner's fields by the form's section: [key, label, type, options or max length]. type is 'text', 'date',
// 'select', 'yesno', 'number' or 'textarea'
export const CORNER_SECTIONS = [
  {
    title: '1. Inspection information',
    fields: [
      ['inspected_by', 'Inspected by', 'text', 200], ['inspection_date', 'Inspection date', 'date'],
      ['entity', 'Entity', 'select', ENTITIES], ['entity_if_other', 'Entity (if other)', 'text', 200],
    ],
  },
  {
    title: '2. Location information',
    fields: [
      ['boro', 'Borough', 'boro'], ['dot_corner_id', 'Corner ID', 'text', 50],
      ['north_south_street', 'North-south street', 'text', 200], ['east_west_street', 'East-west street', 'text', 200],
      ['traffic_control_ns', 'Traffic control (north-south)', 'select', TRAFFIC_CONTROLS],
      ['traffic_control_ew', 'Traffic control (east-west)', 'select', TRAFFIC_CONTROLS],
      ['corner_type', 'Corner type', 'select', CORNER_TYPES],
      ['corner_direction', 'Corner direction', 'select', CORNER_DIRECTIONS],
      ['corner_number', 'Corner No.', 'text', 50], ['number_of_ramps', 'Number of ramps at corner', 'ramps'],
      ['t_intersection', 'T-intersection', 'yesno'], ['painted_roadway', 'Painted roadway', 'yesno'],
    ],
  },
  {
    title: '3. Construction information',
    fields: [
      ['contractor_name', 'Contractor name', 'text', 200], ['permittee_id', 'Permittee ID', 'text', 100],
      ['fms_id', 'FMS ID', 'text', 100], ['permit_number', 'Permit number', 'text', 100],
      ['construction_completion_date', 'Construction completion date', 'date'],
      ['contract_type', 'Contract type', 'select', CONTRACT_TYPES],
      ['curb_material', 'Curb material', 'select', CURB_MATERIALS],
      ['sidewalk_material', 'Sidewalk material', 'select', SIDEWALK_MATERIALS],
    ],
  },
]
export const CORNER_COMMENTS_MAX = 2000
export const CORNER_REQUIRED = ['boro', 'north_south_street', 'east_west_street']

// A ramp's fields: [key, label, type, options]; type is 'text', 'yesno', 'select', 'pct' (a slope, %) or 'in'
// (inches). The answers first, as the form has them, then the measurements of each ramp type
const COMMON_ANSWERS = [
  ['ramp_id_label', 'Ramp ID', 'text'], ['is_there_ponding', 'Is there ponding', 'yesno'],
  ['maximum_curb_reveal_at_ramp_in', 'Maximum curb reveal at ramp', 'in'],
]
const DWS_ANSWERS = [
  ['dws_length_min_24_inch', 'DWS length min. 24 inch', 'yesno'], ['dws_full_ramp_width', 'DWS full ramp width', 'yesno'],
]
const DWS_DETAILS = [
  ['dws_left_offset_from_curb_in', 'DWS left offset from curb', 'in'],
  ['dws_right_offset_from_curb_in', 'DWS right offset from curb', 'in'],
  ['dws_color', 'DWS color', 'select', DWS_COLORS], ['dws_material', 'DWS material', 'select', DWS_MATERIALS],
  ['construction', 'Construction', 'select', CONSTRUCTIONS], ['action_taken', 'Action taken', 'select', ACTIONS_TAKEN],
]
const ALIGNED = ['dws_aligned_with_ramp', 'DWS aligned with ramp', 'select', YES_NO_NA]
const CLEAR_SPACE = ['clear_space_within_crosswalk', 'Clear space within crosswalk', 'yesno']
const GUTTER = [['gutter_cross_slope_pct', 'Gutter cross slope', 'pct'], ['gutter_flow_slope_pct', 'Gutter flow slope', 'pct']]
// The detectable warning's width (pilot sweep #3): ICID's own, not on DOT's form; its depth is always DW_DEPTH_FT
const DW_WIDTH = ['dw_width_ft', 'DW width', 'ft']
export const DW_DEPTH_FT = 2

export const RAMP_FIELDS = {
  PERPENDICULAR: {
    answers: [
      ...COMMON_ANSWERS,
      ['left_flare_traversable_path', 'Left flare in traversable path', 'yesno'],
      ['right_flare_traversable_path', 'Right flare in traversable path', 'yesno'],
      CLEAR_SPACE, ['outside_of_parallel_travel_lane', 'Outside of parallel travel lane', 'yesno'],
      ...DWS_ANSWERS, ALIGNED, ...DWS_DETAILS,
    ],
    measurements: [
      ['ramp_running_slope_pct', 'Ramp running slope', 'pct'], ['ramp_cross_slope_pct', 'Ramp cross slope', 'pct'],
      ['ramp_length_in', 'Ramp length', 'in'], ['ramp_width_in', 'Ramp width', 'in'],
      ['landing_running_slope_pct', 'Landing running slope', 'pct'],
      ['landing_cross_slope_pct', 'Landing cross slope', 'pct'], ['landing_length_in', 'Landing length', 'in'],
      ['landing_width_in', 'Landing width', 'in'], ['left_flare_slope_pct', 'Left flare slope', 'pct'],
      ['right_flare_slope_pct', 'Right flare slope', 'pct'], ...GUTTER,
      ['left_sidewalk_approach_width_in', 'Left sidewalk approach width', 'in'],
      ['left_sidewalk_running_slope_pct', 'Left sidewalk running slope', 'pct'],
      ['left_sidewalk_cross_slope_pct', 'Left sidewalk cross slope', 'pct'],
      ['right_sidewalk_approach_width_in', 'Right sidewalk approach width', 'in'],
      ['right_sidewalk_running_slope_pct', 'Right sidewalk running slope', 'pct'],
      ['right_sidewalk_cross_slope_pct', 'Right sidewalk cross slope', 'pct'], DW_WIDTH,
    ],
  },
  PARALLEL: {
    answers: [...COMMON_ANSWERS, CLEAR_SPACE, ...DWS_ANSWERS, ALIGNED, ...DWS_DETAILS],
    measurements: [
      ['bottom_landing_running_slope_pct', 'Bottom landing running slope', 'pct'],
      ['bottom_landing_cross_slope_pct', 'Bottom landing cross slope', 'pct'],
      ['bottom_landing_length_in', 'Bottom landing length', 'in'],
      ['bottom_landing_width_in', 'Bottom landing width', 'in'],
      ['left_ramp_running_slope_pct', 'Left ramp running slope', 'pct'],
      ['left_ramp_cross_slope_pct', 'Left ramp cross slope', 'pct'], ['left_ramp_length_in', 'Left ramp length', 'in'],
      ['left_ramp_width_in', 'Left ramp width', 'in'],
      ['right_ramp_running_slope_pct', 'Right ramp running slope', 'pct'],
      ['right_ramp_cross_slope_pct', 'Right ramp cross slope', 'pct'],
      ['right_ramp_length_in', 'Right ramp length', 'in'], ['right_ramp_width_in', 'Right ramp width', 'in'],
      ...GUTTER, DW_WIDTH,
    ],
  },
  CUT_THROUGH: {
    answers: [...COMMON_ANSWERS, ...DWS_ANSWERS, ...DWS_DETAILS],
    measurements: [
      ['ramp_running_slope_pct', 'Ramp running slope', 'pct'], ['ramp_cross_slope_pct', 'Ramp cross slope', 'pct'],
      ['ramp_width_in', 'Ramp width', 'in'], ...GUTTER, ['cut_through_length_in', 'Cut-through length', 'in'],
      ['min_clearance_between_dws_in', 'Min. clearance between DWS', 'in'], DW_WIDTH,
    ],
  },
}
export const RAMP_COMMENTS_MAX = 2000

/**
 * What is wrong with a ramp's DW width as typed, as the backend checks it: a number, 0 or more, to two places, and no
 * wider than the ramp (a perpendicular or cut-through's ramp width, a parallel's bottom landing width, in inches; not
 * checked while that is blank). Takes the form's values (text). Returns the message, or null.
 */
export function dwWidthProblem(values) {
  const typed = (values.dw_width_ft ?? '').trim()
  if (typed === '') return null
  const width = Number(typed)
  if (!Number.isFinite(width) || width < 0) return 'DW width must be a number, 0 or more.'
  if (!/^\d*(\.\d{0,2})?$/.test(typed)) return 'DW width takes at most two decimal places.'
  const rampText = (values.ramp_width_in ?? '').trim() || (values.bottom_landing_width_in ?? '').trim()
  const ramp = Number(rampText)
  if (rampText !== '' && Number.isFinite(ramp) && width * 12 > ramp) return "DW width can't be wider than the ramp."
  return null
}

/** A DW's area in square feet, its width x DW_DEPTH_FT; null without a usable width. */
export function dwArea(values) {
  const typed = (values.dw_width_ft ?? '').trim()
  const width = Number(typed)
  return typed === '' || !Number.isFinite(width) || width < 0 ? null : width * DW_DEPTH_FT
}

/** A ramp type's fields, answers then measurements, then comments: the keys a save sends. */
export const rampKeys = (rampType) => [
  ...RAMP_FIELDS[rampType].answers, ...RAMP_FIELDS[rampType].measurements,
].map(([key]) => key).concat('comments')

// The Add / Edit Pedramp dialog (Slice R): a corner's fields regrouped into the dialog's sections A to C, from
// CORNER_SECTIONS' own definitions, then the ramp's own (D). Corner comments close section C
const CORNER_FIELD = Object.fromEntries(CORNER_SECTIONS.flatMap(section => section.fields).map(field => [field[0], field]))
const cornerFields = (keys) => keys.map(key => CORNER_FIELD[key])

export const SITE_CORNER_SECTIONS = [
  {
    id: 'location',
    title: 'A. Location & Corner',
    fields: cornerFields([
      'boro', 'north_south_street', 'east_west_street', 'corner_direction', 't_intersection', 'traffic_control_ns',
      'traffic_control_ew', 'corner_type', 'corner_number', 'dot_corner_id', 'number_of_ramps', 'painted_roadway',
    ]),
  },
  {
    id: 'construction',
    title: 'B. Construction info',
    fields: cornerFields([
      'contractor_name', 'permittee_id', 'fms_id', 'permit_number', 'construction_completion_date', 'contract_type',
      'curb_material', 'sidewalk_material',
    ]),
  },
  {
    id: 'inspection',
    title: 'C. Inspection',
    fields: cornerFields(['inspected_by', 'inspection_date', 'entity', 'entity_if_other']),
  },
]
export const SITE_RAMP_TITLE = 'D. This Ramp'
// A site's corner must have these (corner_direction finds a live corner to reuse); its ramp all but its label and notes
export const SITE_CORNER_REQUIRED = [...CORNER_REQUIRED, 'corner_direction']
export const SITE_RAMP_REQUIRED = ['quadrant', 'facing_street', 'ramp_type']
export const RAMP_LABEL_MAX = 50

// Every ramp field's [label, type] by key, across the ramp types
const RAMP_FIELD = Object.fromEntries(Object.values(RAMP_FIELDS)
  .flatMap(({ answers, measurements }) => [...answers, ...measurements])
  .map(([key, label, type]) => [key, { label, type }]))

/**
 * The measurements (slopes and inches) a ramp's saved attributes hold that its new ramp type doesn't take: what the
 * next save of its attributes would drop. Takes the saved attributes (null for none) and the new ramp type.
 * Returns their labels, in the form's order ([] when nothing would go).
 */
export function measurementsDropped(attributes, rampType) {
  if (!attributes) return []
  const kept = new Set(rampKeys(rampType))
  return Object.entries(RAMP_FIELD)
    .filter(([key, { type }]) => (type === 'pct' || type === 'in') && !kept.has(key)
      && attributes[key] !== null && attributes[key] !== undefined)
    .map(([, { label }]) => label)
}

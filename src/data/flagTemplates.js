// The built-in flag templates (Slice Bulk Measurement A): a saved classification and shape that "Apply template" in the
// sketch workspace writes onto every selected flag, one PATCH each. Each patch is a flag PATCH body. `is_existing:
// false` is sent with every one, since the backend forces an existing flag back to non-assessable whatever else is
// sent. A template never touches a flag's pay item, place, rotation or reported quantity.

export const BUILTIN_FLAG_TEMPLATES = [
  {
    id: 'standard-4in',
    name: 'Standard 5×5×4"',
    description: 'Assessable 4-inch concrete flag',
    patch: {
      shape: 'rectangle',
      dimensions: { L: 5, W: 5 },
      surveyed_thickness: '4in',
      surveyed_mark: 'number_only',
      surveyed_is_assessable: true,
      defect_codes: [],
      surveyed_non_assessable_reason: null,
      is_existing: false,
    },
  },
  {
    id: 'driveway-7in',
    name: 'Driveway 5×5×7"',
    description: 'Assessable 7-inch flag (driveway cut)',
    patch: {
      shape: 'rectangle',
      dimensions: { L: 5, W: 5 },
      surveyed_thickness: '7in',
      surveyed_mark: 'number_only',
      surveyed_is_assessable: true,
      defect_codes: [],
      surveyed_non_assessable_reason: null,
      is_existing: false,
    },
  },
  {
    id: 'non-ass-x',
    name: 'Non-assessable X',
    description: 'Crossed out on the survey, not assessed to the owner',
    patch: {
      shape: 'rectangle',
      dimensions: { L: 5, W: 5 },
      surveyed_thickness: '4in',
      surveyed_mark: 'cross',
      surveyed_is_assessable: false,
      defect_codes: [],
      surveyed_non_assessable_reason: 'other',
      is_existing: false,
    },
  },
]

// Up to this many flags a template is applied without asking; past it the toolbar asks first
export const TEMPLATE_CONFIRM_OVER = 5

// The built-in flag templates (Slice Bulk Measurement A): a saved classification and shape that "Apply template" in the
// sketch workspace writes onto every selected flag, one PATCH each. Each patch is a flag PATCH body. The
// classification swaps a flag's pay item only while it is the old classification's default; a template never touches a
// pay item somebody picked, nor a flag's place, rotation or reported quantity.

export const BUILTIN_FLAG_TEMPLATES = [
  {
    id: 'standard-4in',
    name: 'Standard 5×5×4"',
    description: 'Assessable 4-inch concrete flag',
    patch: {
      shape: 'rectangle',
      dimensions: { L: 5, W: 5 },
      classification: 'constructed_4',
      surveyed_mark: 'number_only',
      surveyed_is_assessable: true,
      defect_codes: [],
      surveyed_non_assessable_reason: null,
    },
  },
  {
    id: 'driveway-7in',
    name: 'Driveway 5×5×7"',
    description: 'Assessable 7-inch flag (driveway cut)',
    patch: {
      shape: 'rectangle',
      dimensions: { L: 5, W: 5 },
      classification: 'constructed_7',
      surveyed_mark: 'number_only',
      surveyed_is_assessable: true,
      defect_codes: [],
      surveyed_non_assessable_reason: null,
    },
  },
  {
    id: 'non-ass-x',
    name: 'Non-assessable X',
    description: 'Crossed out on the survey, not assessed to the owner',
    patch: {
      shape: 'rectangle',
      dimensions: { L: 5, W: 5 },
      classification: 'constructed_4',
      surveyed_mark: 'cross',
      surveyed_is_assessable: false,
      defect_codes: [],
      surveyed_non_assessable_reason: 'other',
    },
  },
]

// Up to this many flags a template is applied without asking; past it the toolbar asks first
export const TEMPLATE_CONFIRM_OVER = 5

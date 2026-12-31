import { describe, it, expect } from 'vitest'
import { asMenuTemplate, describePatch, patchFrom, rangeIds, selectionText } from '../flagTemplates'
import { inheritsFrom, newFlagValues } from '../flags'
import { BUILTIN_FLAG_TEMPLATES } from '../../data/flagTemplates'

const [STANDARD, DRIVEWAY, NON_ASS] = BUILTIN_FLAG_TEMPLATES
const flag = (id, order, page = 'p1', extra = {}) => ({ id, display_order: order, pir_page_id: page, ...extra })

describe('newFlagValues — inheritance (Slice Bulk Measurement A)', () => {
  const last = {
    id: 'f1', display_order: 1, shape: 'rectangle', dimensions: { L: 6, W: 4.5 }, sketch_x: 10, sketch_y: 10, rotation: 15,
    surveyed_mark: 'cross', surveyed_is_assessable: false, surveyed_non_assessable_reason: 'tree_damage',
    surveyed_thickness: '7in', added_in_field: false, pay_item_id: 'ci-9', defect_codes: ['2', '6A'], is_existing: false,
    reported_quantity: 40,
  }

  it('starts blank (the defaults) with nothing saved yet', () => {
    expect(newFlagValues('rectangle', { x: 1, y: 2 }, [], null)).toEqual({
      display_order: 1, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: 1, sketch_y: 2, rotation: 0,
      surveyed_mark: 'number_only', surveyed_is_assessable: true, classification: 'constructed_4', added_in_field: false,
    })
  })

  it("takes the last saved flag's classification, pay item, rotation, defect codes and same-shape dimensions", () => {
    expect(newFlagValues('rectangle', { x: 100, y: 200 }, [last], last)).toEqual({
      display_order: 2, shape: 'rectangle', dimensions: { L: 6, W: 4.5 }, sketch_x: 100, sketch_y: 200, rotation: 15,
      surveyed_mark: 'cross', surveyed_is_assessable: false, surveyed_non_assessable_reason: 'tree_damage',
      surveyed_thickness: '7in', added_in_field: false, pay_item_id: 'ci-9', defect_codes: ['2', '6A'], classification: 'constructed_7',
    })
  })

  it("keeps the armed shape's own dimensions when the last flag was another shape", () => {
    const values = newFlagValues('triangle', { x: 0, y: 0 }, [last], last)
    expect(values.dimensions).toEqual({ a: 5, b: 5 })
    expect(values.surveyed_thickness).toBe('7in')
  })

  it("doesn't send a null pay item (the backend then defaults a non-assessable flag's)", () => {
    expect(newFlagValues('rectangle', { x: 0, y: 0 }, [], { ...last, pay_item_id: null })).not.toHaveProperty('pay_item_id')
  })

  it('never inherits from a corner quadrant', () => {
    const quadrant = { ...last, shape: 'corner_quadrant', dimensions: { H: 2, C: 8, R1: 6, R2: 6, A: 0, B: 0 } }
    expect(inheritsFrom(quadrant)).toBe(false)
    expect(newFlagValues('corner_quadrant', { x: 0, y: 0 }, [], quadrant).dimensions).toEqual({ H: 2, C: 8.49, R1: 6, R2: 6, A: 0, B: 0 })
    expect(newFlagValues('rectangle', { x: 0, y: 0 }, [], quadrant).classification).toBe('constructed_4')
  })

  it('gives a new corner quadrant only the last flag\'s rotation, whatever that flag was', () => {
    const values = newFlagValues('corner_quadrant', { x: 0, y: 0 }, [], { ...last, is_tree: true })
    expect(values).toMatchObject({ classification: 'constructed_4', rotation: 15, surveyed_is_assessable: true })
    expect(values).not.toHaveProperty('pay_item_id')
  })

  it("leaves behind that a flag was added in the field, and another person's override", () => {
    const added = { ...last, added_in_field: true, surveyed_mark: 'none', is_assessable_override: false }
    expect(newFlagValues('rectangle', { x: 0, y: 0 }, [], added)).toMatchObject({
      added_in_field: false, surveyed_mark: 'number_only', surveyed_is_assessable: true,
    })
  })

  it("doesn't share the inherited objects with the last flag", () => {
    const values = newFlagValues('rectangle', { x: 0, y: 0 }, [], last)
    values.dimensions.L = 99
    values.defect_codes.push('1')
    expect(last.dimensions.L).toBe(6)
    expect(last.defect_codes).toEqual(['2', '6A'])
  })
})

describe('the built-in templates', () => {
  it('are the three of the slice, each a whole classification and a 5 x 5 rectangle', () => {
    expect(BUILTIN_FLAG_TEMPLATES.map(t => t.name)).toEqual(['Standard 5×5×4"', 'Driveway 5×5×7"', 'Non-assessable X'])
    for (const template of BUILTIN_FLAG_TEMPLATES) {
      expect(template.patch).toMatchObject({ shape: 'rectangle', dimensions: { L: 5, W: 5 }, defect_codes: [] })
      expect(template.patch).not.toHaveProperty('pay_item_id')
    }
    expect(STANDARD.patch).toMatchObject({ classification: 'constructed_4', surveyed_is_assessable: true, surveyed_non_assessable_reason: null })
    expect(DRIVEWAY.patch).toMatchObject({ classification: 'constructed_7', surveyed_is_assessable: true })
    expect(NON_ASS.patch).toMatchObject({ surveyed_mark: 'cross', surveyed_is_assessable: false, surveyed_non_assessable_reason: 'other' })
  })
})

describe('saving a flag as a template (Slice Bulk Measurement B)', () => {
  const saved = {
    id: 'f1', display_order: 4, shape: 'rectangle', dimensions: { L: 6, W: 4.5 }, sketch_x: 10, sketch_y: 10, rotation: 90,
    classification: 'constructed_7', surveyed_thickness: '7in_as_4in', surveyed_mark: 'cross', surveyed_is_assessable: false,
    surveyed_non_assessable_reason: 'driveway', defect_codes: ['2'], pay_item_id: 'ci-9', reported_quantity: 40, is_assessable_override: null,
  }

  it('takes what the flag is and its size, never its place, pay item or reported quantity', () => {
    expect(patchFrom(saved)).toEqual({
      shape: 'rectangle', dimensions: { L: 6, W: 4.5 }, classification: 'constructed_7', surveyed_thickness: '7in_as_4in',
      surveyed_mark: 'cross', surveyed_is_assessable: false, surveyed_non_assessable_reason: 'driveway', defect_codes: ['2'],
    })
  })

  it('leaves out the mark of a flag added in the field, and an overridden assessability', () => {
    const patch = patchFrom({ ...saved, surveyed_mark: 'none', is_assessable_override: true })
    expect(Object.keys(patch)).toEqual(['shape', 'dimensions', 'classification', 'surveyed_thickness', 'defect_codes'])
  })

  it('says what a template writes', () => {
    expect(describePatch(STANDARD.patch)).toBe('5 × 5 ft · Constructed 4" · Number only · Assessable')
    expect(describePatch(NON_ASS.patch)).toMatch(/Not assessable: Other/)
    expect(describePatch(patchFrom(saved))).toMatch(/^6 × 4\.5 ft · Constructed 7" · assessed as 4" · .* · Defects 2$/)
    expect(describePatch({ surveyed_thickness: '7in' })).toBe('Constructed 7"')
    expect(describePatch({ classification: 'tree', surveyed_is_assessable: false, surveyed_non_assessable_reason: 'tree' })).toBe('Tree')
  })

  it('is applied from the menu by its own id', () => {
    expect(asMenuTemplate({ template_id: 't1', name: 'Mine', scope: 'user', patch: DRIVEWAY.patch, can_edit: true })).toMatchObject({
      id: 't1', name: 'Mine', scope: 'user', can_edit: true, description: expect.stringContaining('Constructed 7"'),
    })
  })
})

describe('rangeIds', () => {
  const flags = [flag('a', 1), flag('b', 2), flag('c', 3), flag('d', 4), flag('x', 5, 'p2')]

  it("is the page's flags between the anchor and the clicked one, either way round", () => {
    expect(rangeIds(flags, 'a', flags[2])).toEqual(['a', 'b', 'c'])
    expect(rangeIds(flags, 'd', flags[1])).toEqual(['b', 'c', 'd'])
  })

  it('is the clicked flag alone without an anchor, or with one on another page', () => {
    expect(rangeIds(flags, null, flags[1])).toEqual(['b'])
    expect(rangeIds(flags, 'x', flags[1])).toEqual(['b'])
  })
})

describe('selectionText', () => {
  it('counts across pages, saying how many are on this one when there are several pages', () => {
    expect(selectionText(5, 3, 2)).toBe('5 flags selected (3 on this page)')
    expect(selectionText(1, 1, 1)).toBe('1 flag selected')
  })
})

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { firstFlagSeed, seedsFirstFlag, storeLastFlag, storeSeedsFirstFlag } from '../lastFlag'
import { newFlagValues } from '../flags'

const FLAG = {
  id: 'f1', pir_id: 'p1', display_order: 9, shape: 'rectangle', dimensions: { L: 6, W: 4 }, sketch_x: 5, sketch_y: 5, rotation: 90,
  surveyed_mark: 'number_only', surveyed_is_assessable: true, surveyed_non_assessable_reason: null, surveyed_thickness: '7in',
  classification: 'constructed_7', pay_item_id: 'ci-9', defect_codes: ['1'], reported_quantity: 40, is_assessable_override: null,
}

describe('the last flag, kept for the next PIR (Slice Bulk Measurement B)', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it("starts a new PIR's first flag as the last one, without its pay item, place or number", () => {
    storeLastFlag('u1', FLAG)
    const values = newFlagValues('rectangle', { x: 1, y: 2 }, [], firstFlagSeed('u1'))
    expect(values).toMatchObject({ display_order: 1, dimensions: { L: 6, W: 4 }, rotation: 90, classification: 'constructed_7',
      surveyed_thickness: '7in', defect_codes: ['1'], sketch_x: 1 })
    expect(values).not.toHaveProperty('pay_item_id')
    expect(values).not.toHaveProperty('reported_quantity')
    expect(firstFlagSeed('u2')).toBeNull() // someone else's browser session
  })

  it('never from an existing flag, a tree or a corner quadrant: the one before stands', () => {
    storeLastFlag('u1', FLAG)
    storeLastFlag('u1', { ...FLAG, classification: 'existing', dimensions: { L: 1, W: 1 } })
    storeLastFlag('u1', { ...FLAG, classification: 'tree', dimensions: { L: 1, W: 1 } })
    storeLastFlag('u1', { ...FLAG, shape: 'corner_quadrant' })
    expect(firstFlagSeed('u1').dimensions).toEqual({ L: 6, W: 4 })
  })

  it('is on until turned off, and then gives none', () => {
    storeLastFlag('u1', FLAG)
    expect(seedsFirstFlag('u1')).toBe(true)
    storeSeedsFirstFlag('u1', false)
    expect(firstFlagSeed('u1')).toBeNull()
    storeSeedsFirstFlag('u1', true)
    expect(firstFlagSeed('u1')).not.toBeNull()
  })

  it('does without storage it cannot use', () => {
    window.localStorage.setItem('u1:last_flag', 'not json')
    expect(firstFlagSeed('u1')).toBeNull()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
    expect(() => storeLastFlag('u1', FLAG)).not.toThrow()
    expect(() => storeSeedsFirstFlag('u1', false)).not.toThrow()
    expect(firstFlagSeed('u1')).toBeNull()
  })
})

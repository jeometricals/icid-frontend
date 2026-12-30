import { beforeEach, describe, expect, it } from 'vitest'
import { awaitsConfirmation, classificationOf } from '../classification'
import { coverEffect, coverSize, newCoverValues } from '../covers'
import { addedFlagValues } from '../flags'
import { bundleProblem, driftText, driftedFlags } from '../bundleGeometry'
import { ENOUGH_ARROWS, NOT_ACROSS, arrowProblem, drawnFeet, rectanglesFrom, snapDistance, snapToCorner } from '../measureArrows'
import { clampZoom, fitZoom, legendFits, placeLegend, steppedZoom, storeLegend, storeMode, storedLegend, storedMode, wheelZoom } from '../sketchView'

const flag = (order, x, extra = {}) => ({
  id: `f${order}`, display_order: order, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: x, sketch_y: 100, rotation: 0,
  surveyed_thickness: '4in', computed_quantity: 25, ...extra,
})

describe('classification', () => {
  it("is the backend's, or worked out as it does", () => {
    expect(classificationOf({ classification: 'tree', surveyed_thickness: '4in' })).toBe('tree')
    expect(classificationOf({ is_existing: true, surveyed_thickness: '7in' })).toBe('existing')
    expect(classificationOf({ surveyed_thickness: '7in_as_4in' })).toBe('constructed_7')
    expect(classificationOf({ surveyed_thickness: '4in' })).toBe('constructed_4')
  })

  it('an added flag waits until it is confirmed, a surveyed one never does', () => {
    expect(awaitsConfirmation({ added_in_field: true, added_flag_confirmed: false })).toBe(true)
    expect(awaitsConfirmation({ added_in_field: true, added_flag_confirmed: true })).toBe(false)
    expect(awaitsConfirmation({ added_in_field: false, added_flag_confirmed: false })).toBe(false)
  })

  it('starts an added flag 5 x 5, of what was picked, without a survey', () => {
    expect(addedFlagValues('tree', { x: 1.234, y: 2 }, [flag(4, 0)])).toEqual({
      display_order: 5, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: 1.23, sketch_y: 2, rotation: 0,
      added_in_field: true, classification: 'tree',
    })
  })
})

describe('covers', () => {
  it('reads a size, a blank one, and half of one', () => {
    expect(coverSize({ shape: 'circle', diameter: '2' }).size).toEqual({ shape: 'circle', dimensions: { r: 1 }, area: 3.14 })
    expect(coverSize({ shape: 'rectangle', length: '', width: '' })).toEqual({ size: null, problem: null })
    expect(coverSize({ shape: 'rectangle', length: '2', width: '' }).problem).toMatch(/above 0/)
  })

  it('comes off a flag only with a size and on a flag', () => {
    const { size } = coverSize({ shape: 'rectangle', length: '1', width: '3' })
    expect(newCoverValues('utility_cover', { x: 1, y: 2 }, flag(1, 0), size)).toMatchObject({ area_impact: 'subtract', flag_id: 'f1', dimensions: { L: 1, W: 3 } })
    expect(newCoverValues('utility_cover', { x: 1, y: 2 }, flag(1, 0), null)).toMatchObject({ area_impact: 'marker_only', shape: null })
    expect(newCoverValues('utility_cover', { x: 1, y: 2 }, null, size)).toMatchObject({ area_impact: 'marker_only', flag_id: null, shape: 'rectangle' })
  })

  it('says a cover under 1 SF comes off a flag on its own but not off a bundle', () => {
    const { size } = coverSize({ shape: 'rectangle', length: '1', width: '0.5' })
    expect(coverEffect(flag(1, 0), size)).toBe('0.50 SF comes off flag #1.')
    expect(coverEffect(flag(1, 0, { bundled: true }), size)).toMatch(/doesn't come off the bundle/)
    expect(coverEffect(flag(1, 0, { bundled: true }), { area: 1 })).toBe('1.00 SF comes off flag #1.')
  })
})

describe('measuring', () => {
  const arrow = (fx, fy, tx, ty, feet, pageId = 'p') => ({ pageId, from: { x: fx, y: fy }, to: { x: tx, y: ty }, feet })
  const length = arrow(0, 0, 100, 0, 10)
  const width = arrow(100, 0, 100, 50, 5)

  it('snaps 10 screen pixels, never past half a foot', () => {
    expect(snapDistance(100, 1)).toBe(10)
    expect(snapDistance(100, 4)).toBe(40) // 25%: a screen pixel is four of the page's
    expect(snapDistance(10, 1)).toBe(5)
    expect(snapToCorner({ x: 8, y: 0 }, [{ x: 0, y: 0 }, { x: 10, y: 0 }], 9)).toEqual({ x: 10, y: 0 })
    expect(snapToCorner({ x: 20, y: 0 }, [{ x: 0, y: 0 }], 9)).toEqual({ x: 20, y: 0 })
  })

  it('pairs arrows into rectangles, one to three', () => {
    expect(rectanglesFrom([length])).toEqual([])
    expect(rectanglesFrom([length, width, length])).toEqual([{ L: 10, W: 5 }])
    expect(drawnFeet(length, 10)).toBe(10)
  })

  it('refuses a width along the length, a seventh arrow and another page', () => {
    expect(arrowProblem([length], width)).toBeNull()
    expect(arrowProblem([length], arrow(0, 10, 100, 15, 1))).toBe(NOT_ACROSS)
    expect(arrowProblem([length], arrow(0, 0, 15, 100, 1))).toBeNull() // about 9 degrees off square
    expect(arrowProblem(Array(6).fill(length), length)).toBe(ENOUGH_ARROWS)
    expect(arrowProblem([length, width], arrow(0, 0, 1, 0, 1, 'q'))).toMatch(/one page/)
  })
})

describe('bundling', () => {
  it("refuses existing flags and trees", () => {
    expect(bundleProblem([flag(1, 100), flag(2, 150, { is_tree: true })], 10)).toBe("Flag 2 is a tree: trees can't be bundled")
    expect(bundleProblem([flag(1, 100, { is_existing: true }), flag(2, 150)], 10)).toBe("Flag 1 is existing: existing flags can't be bundled")
    expect(bundleProblem([flag(1, 100), flag(2, 150)], 10)).toBeNull()
  })

  it('warns past 25% of the first size, not at it, nor for a flag without one', () => {
    const original_dimensions = { shape: 'rectangle', dimensions: { L: 5, W: 5 } }
    const flags = [flag(1, 100, { original_dimensions }), flag(2, 150)]
    expect(driftedFlags(flags, 62.5)).toEqual([]) // exactly 25% over
    expect(driftedFlags(flags, 70)).toEqual([{ flag: flags[0], pct: 40 }])
    expect(driftedFlags(flags, 30)).toEqual([{ flag: flags[0], pct: -40 }])
    expect(driftText(-40)).toBe('40% under the size it was first saved with')
  })
})

describe('the sketch view', () => {
  beforeEach(() => window.localStorage.clear())

  it('steps, clamps and fits the zoom', () => {
    expect([steppedZoom(1, 1), steppedZoom(1, -1), steppedZoom(1.1, -1), steppedZoom(4, 1), steppedZoom(0.25, -1)]).toEqual([1.25, 0.75, 1, 4, 0.25])
    expect([clampZoom(9), clampZoom(0.01)]).toEqual([4, 0.25])
    expect(wheelZoom(1, { deltaY: -100 })).toBeCloseTo(1.221)
    expect(wheelZoom(1, { deltaY: 3, deltaMode: 1 })).toBeCloseTo(0.819)
    expect(wheelZoom(4, { deltaY: -100 })).toBe(4)
    expect(fitZoom({ width: 1000, height: 1500 }, 1, { width: 1000, height: 750 })).toBe(0.5)
    expect(fitZoom({ width: 2000, height: 1000 }, 2, { width: 1000, height: 750 })).toBe(1)
  })

  it('keeps the mode per user, and the legend per user and PIR', () => {
    expect(storedMode('u1')).toBeNull()
    storeMode('u1', 'office')
    expect([storedMode('u1'), storedMode('u2')]).toEqual(['office', null])
    storeLegend('u1', 'pir', { x: 5, y: 6 })
    expect(window.localStorage.getItem('u1:pir:legend_position')).toBe('{"x":5,"y":6}')
    expect([storedLegend('u1', 'pir'), storedLegend('u1', 'other')]).toEqual([{ x: 5, y: 6 }, null])
    storeLegend('u1', 'pir', null)
    expect(storedLegend('u1', 'pir')).toBeNull()
    window.localStorage.setItem('u1:pir:legend_position', 'nonsense')
    expect(storedLegend('u1', 'pir')).toBeNull()
  })

  it('snaps the legend within 20 px of an edge and keeps it in the window', () => {
    const size = { width: 200, height: 300 }
    const view = { width: 1000, height: 800 }
    expect(placeLegend({ x: 15, y: 100 }, size, view)).toEqual({ x: 0, y: 100 })
    expect(placeLegend({ x: 785, y: 900 }, size, view)).toEqual({ x: 800, y: 500 })
    expect(placeLegend({ x: 400, y: 200 }, size, view)).toEqual({ x: 400, y: 200 })
    expect([legendFits({ x: 800, y: 500 }, size, view), legendFits({ x: 801, y: 0 }, size, view)]).toEqual([true, false])
  })
})

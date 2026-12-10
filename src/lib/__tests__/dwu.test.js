import { describe, it, expect } from 'vitest'
import { DWU_DEFAULT_DIMENSIONS, dwuArea, dwuLabel, isDwu, isSquareFoot, newDwuValues, validDwuSide } from '../dwu'

describe('the DWU template (pilot sweep #3 D\')', () => {
  it("places a 2' x 4' rectangle at the click, not turned", () => {
    expect(newDwuValues({ x: 640.456, y: 410.001 })).toEqual({
      feature_type: 'detectable_warning', area_impact: 'marker_only', sketch_x: 640.46, sketch_y: 410, rotation: 0,
      shape: 'rectangle', dimensions: { L: 2, W: 4 },
    })
    expect(DWU_DEFAULT_DIMENSIONS).toEqual({ L: 2, W: 4 })
  })

  it('takes a width and depth above 0 with at most 2 decimal places', () => {
    expect(['2', '2.5', '2.25', ' 4 '].every(validDwuSide)).toBe(true)
    expect(['0', '-1', '2.125', '', 'abc'].some(validDwuSide)).toBe(false)
  })

  it('works out its area to the cent, or none for a size that is not valid', () => {
    expect(dwuArea('2', '4')).toBe(8)
    expect(dwuArea('2.25', '4.15')).toBe(9.34)
    expect(dwuArea('2.125', '4')).toBeNull()
  })

  it('labels it with its size, and tells it and its pay items apart', () => {
    expect(dwuLabel({ shape: 'rectangle', dimensions: { L: 2, W: 4 } })).toBe("DWU 2'×4'")
    expect(dwuLabel({ shape: 'rectangle', dimensions: { L: 2.5, W: 4 } })).toBe("DWU 2.5'×4'")
    expect(dwuLabel({ shape: 'polygon', dimensions: { vertices: [] } })).toBe('DWU')
    expect(isDwu({ feature_type: 'detectable_warning' })).toBe(true)
    expect(isDwu({ feature_type: 'hydrant' })).toBe(false)
    expect(isSquareFoot({ pay_unit: 'S.F.' })).toBe(true)
    expect(isSquareFoot({ pay_unit: 'L.F.' })).toBe(false)
  })
})

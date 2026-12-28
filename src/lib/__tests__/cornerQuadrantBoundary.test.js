import { describe, it, expect } from 'vitest'
import {
  claimedFlagIds, dimensionsFromPolygon, dragDimensions, framePlacement, handlePoints, measurementLines, placementAfter,
  polygonArea, polygonFromDimensions, reshapeProblem, snapOutline,
} from '../cornerQuadrantBoundary'
import { flagOutline } from '../flagGeometry'

const PLACEHOLDER = { H: 1, C: 10, R1: 5, R2: 5, A: 0, B: 0 }
const SCALE = 10
const quadrant = (dimensions, extra = {}) => ({
  id: 'cq', shape: 'corner_quadrant', dimensions, sketch_x: 500, sketch_y: 500, rotation: 0, ...extra,
})
const rect = (id, x, y, L = 5, W = 5) => ({ id, shape: 'rectangle', dimensions: { L, W }, sketch_x: x, sketch_y: y, rotation: 0 })
const close = (a, b) => {
  expect(a.x).toBeCloseTo(b.x, 6)
  expect(a.y).toBeCloseTo(b.y, 6)
}

describe('the polygon', () => {
  it('for the placeholder: (0,0), the right angle (0,5), the leg end (5,5), then the arc back over the hypotenuse', () => {
    const points = polygonFromDimensions(PLACEHOLDER)
    expect(points.slice(0, 3)).toEqual([{ x: 0, y: 0 }, { x: 0, y: 5 }, { x: 5, y: 5 }])
    expect(points).toHaveLength(34) // 3 corners and 31 arc points
    // The arc's middle is H out of the hypotenuse's middle, away from the right angle
    close(points[3 + 15], { x: 2.5 + 1 / Math.SQRT2, y: 2.5 - 1 / Math.SQRT2 })
    // A triangle of 12.5 SF plus the segment of height 1 on the hypotenuse (7.07 ft), about 4.8 SF: the drawing's chord
    // is the hypotenuse, not C, so it isn't the formula's 19.22
    expect(polygonArea(points)).toBeGreaterThan(17)
    expect(polygonArea(points)).toBeLessThan(17.5)
  })

  it('round-trips R1, R2, H, A and B within 0.1 ft (C is not in the drawing)', () => {
    for (const dimensions of [PLACEHOLDER, { H: 2, C: 8, R1: 6, R2: 6, A: 0, B: 0 },
      { H: 5.66, C: 18, R1: 12.58, R2: 12, A: 4.83, B: 3.83 }, { H: 0.4, C: 3, R1: 2.5, R2: 9.25, A: 1, B: 0.5 }]) {
      const back = dimensionsFromPolygon(polygonFromDimensions(dimensions))
      for (const key of ['R1', 'R2', 'H', 'A', 'B']) expect(Math.abs(back[key] - dimensions[key])).toBeLessThanOrEqual(0.1)
      expect(back).not.toHaveProperty('C')
    }
  })
})

describe('the handles', () => {
  const dims = { H: 2, C: 8, R1: 6, R2: 6, A: 0, B: 0 }

  it('sit at the leg ends, the arc apex and the notch corner', () => {
    const handles = handlePoints(dims)
    expect(handles.R1).toEqual({ x: 6, y: 6 })
    expect(handles.R2).toEqual({ x: 0, y: 0 })
    close(handles.H, { x: 3 + Math.SQRT2, y: 3 - Math.SQRT2 })
    expect(handles.AB).toEqual({ x: 0, y: 6 }) // no notch: at the right angle
  })

  it('dragging R1 changes R1 only, and C passes through', () => {
    expect(dragDimensions(dims, 'R1', { x: 7.456, y: 3 })).toEqual({ ...dims, R1: 7.46 })
  })

  it('dragging R2 measures up from the right angle', () => {
    expect(dragDimensions(dims, 'R2', { x: 0, y: -1.5 })).toEqual({ ...dims, R2: 7.5 })
  })

  it('dragging H is the height out of the hypotenuse, kept to the formula range of C', () => {
    const apex = handlePoints({ ...dims, H: 3 }).H
    expect(dragDimensions(dims, 'H', apex)).toEqual({ ...dims, H: 3 })
    expect(dragDimensions(dims, 'H', { x: 30, y: -30 }).H).toBe(4) // 0.50 of C = 8
    expect(dragDimensions(dims, 'H', { x: 0, y: 6 }).H).toBe(0.08) // 0.01 of C
  })

  it('dragging A and B opens the notch, within the legs', () => {
    expect(dragDimensions(dims, 'AB', { x: 1.5, y: 4 })).toEqual({ ...dims, A: 1.5, B: 2 })
    expect(dragDimensions(dims, 'AB', { x: -2, y: 9 })).toMatchObject({ A: 0, B: 0 })
  })

  it('refuses a notch the formula refuses', () => {
    expect(reshapeProblem({ ...dims, A: 6, B: 6 })).toMatch(/Correction rectangle exceeds/)
    expect(reshapeProblem({ ...dims, R1: 7 })).toBeNull()
  })

  it('keeps the right angle where it was on the page after a reshape, at any rotation', () => {
    for (const rotation of [0, 30, 90, 205]) {
      const flag = quadrant(dims, { rotation })
      const corner = framePlacement(flag, SCALE).toPage({ x: 0, y: 6 })
      const next = { ...dims, R1: 9, R2: 4 }
      const moved = { ...flag, dimensions: next, ...placementAfter(flag, SCALE, next) }
      const after = framePlacement(moved, SCALE).toPage({ x: 0, y: 4 })
      expect(after.x).toBeCloseTo(corner.x, 1)
      expect(after.y).toBeCloseTo(corner.y, 1)
    }
  })

  it('frame and page are inverses', () => {
    const place = framePlacement(quadrant(dims, { rotation: 37 }), SCALE)
    close(place.toFrame(place.toPage({ x: 1.2, y: 4.4 })), { x: 1.2, y: 4.4 })
  })
})

describe('claimedFlagIds', () => {
  // The placeholder's right angle at page (475, 525) at 10 px/ft: it spans x 475-525 (plus the arc) and y 475-525
  const cq = quadrant(PLACEHOLDER)

  it('claims a flag with at least half its area inside, and not one with less', () => {
    const box = flagOutline(cq, SCALE)
    const minX = Math.min(...box.map(p => p.x))
    const maxY = Math.max(...box.map(p => p.y))
    // A 2 x 2 ft flag tucked in at the right angle: wholly inside
    const inside = rect('in', minX + 10, maxY - 10, 2, 2)
    // A 5 x 5 ft flag beside the leg, outside it
    const beside = rect('out', minX - 25, maxY - 25)
    expect(claimedFlagIds(cq, [cq, inside, beside], SCALE)).toEqual(['in'])
  })

  it('claims nothing for the placeholder among 5 ft flags on the sidewalk grid round it', () => {
    const grid = [rect('a', 450, 550), rect('b', 500, 550), rect('c', 450, 500), rect('d', 450, 450)]
    expect(claimedFlagIds(cq, [cq, ...grid], SCALE)).toEqual([])
  })

  it('never claims another corner quadrant', () => {
    expect(claimedFlagIds(cq, [cq, quadrant(PLACEHOLDER, { id: 'cq2' })], SCALE)).toEqual([])
  })
})

describe('snapOutline', () => {
  it('moves a corner within the tolerance onto the neighbour edge, and leaves the rest', () => {
    const outline = [{ x: 0, y: 0 }, { x: 10, y: 0.6 }, { x: 10, y: 10 }]
    const neighbour = [{ x: 0, y: 1 }, { x: 20, y: 1 }, { x: 20, y: 5 }, { x: 0, y: 5 }]
    expect(snapOutline(outline, [neighbour], 1)).toEqual([{ x: 0, y: 1 }, { x: 10, y: 1 }, { x: 10, y: 10 }])
    expect(snapOutline(outline, [neighbour], 0.1)).toEqual(outline)
  })
})

describe('measurementLines', () => {
  it('a line for each of R1, R2, H, A and B, and C as a label only', () => {
    const { lines, c } = measurementLines({ H: 5.66, C: 18, R1: 12.58, R2: 12, A: 4.83, B: 3.83 }, 1)
    expect(lines.map(line => line.key)).toEqual(['R1', 'R2', 'H', 'A', 'B'])
    expect(lines.map(line => line.label)).toEqual(['R1 = 12.58 ft', 'R2 = 12 ft', 'H = 5.66 ft', 'A = 4.83 ft', 'B = 3.83 ft'])
    expect(c.label).toBe('C = 18 ft')
    expect(c).not.toHaveProperty('from')
  })

  it('no A and B lines without a notch', () => {
    expect(measurementLines(PLACEHOLDER, 1).lines.map(line => line.key)).toEqual(['R1', 'R2', 'H'])
  })
})

describe('auto C under a drag (D1)', () => {
  it('follows R1 and R2 when it is auto, and stays when it was typed', () => {
    const auto = { H: 2, C: 8.49, R1: 6, R2: 6, A: 0, B: 0 }
    expect(dragDimensions(auto, 'R1', { x: 8, y: 6 })).toEqual({ ...auto, R1: 8, C: 10 })
    expect(dragDimensions(auto, 'H', handlePoints({ ...auto, H: 3 }).H).C).toBe(8.49)
    const typed = { ...auto, C: 9 }
    expect(dragDimensions(typed, 'R1', { x: 8, y: 6 })).toEqual({ ...typed, R1: 8 })
  })
})

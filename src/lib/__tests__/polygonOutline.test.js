import { describe, expect, it } from 'vitest'
import CASES from './polygonOutlines.json'
import {
  apexOf, bulgeAt, drawnOutline, flagsOutside, labelPoint, membersLabelPoint, outlineArea, outlineOf, outlineProblem, outlineSummary, sideFeet,
  withBulge, withSideTurned, withVertex,
} from '../polygonOutline'

const square = outlineOf([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }])
const C = CASES.find(({ name }) => name.includes('p1-g1')).outline

describe('polygonOutline (Phase 2b): the backend\'s own cases', () => {
  it.each(CASES.map(found => [found.name, found]))('%s', (_, { outline, scale, area, error }) => {
    expect(outlineProblem(outline, scale)).toBe(error ?? null)
    if (error === undefined) expect(outlineArea(outline, scale)).toBeCloseTo(area, 5)
  })
})

describe('changing an outline', () => {
  it('turns a side into an arc bulging out, and back', () => {
    const arc = withSideTurned(square, 0)
    expect(arc.segments[0]).toEqual({ from: 0, to: 1, kind: 'arc', bulge: 10 })
    expect(apexOf(arc, 0)).toEqual({ x: 50, y: -10 })
    expect(outlineArea(arc, 10)).toBe(106.72)
    expect(outlineSummary(arc)).toBe('Polygon: 4 vertices, 1 arc')
    expect(withSideTurned(arc, 0)).toEqual(square)
  })

  it('bulges out whichever way round it was drawn', () => {
    const other = outlineOf([...square.vertices].reverse(), { 2: 10 })
    expect(apexOf(other, 2)).toEqual({ x: 50, y: -10 })
    expect(Math.min(...drawnOutline(other).map(({ y }) => y))).toBeCloseTo(-10, 5)
  })

  it('takes a bulge from where its top is dragged, never inward or past a half circle', () => {
    expect(bulgeAt(square, 0, { x: 70, y: -23 })).toBe(23)
    expect(withBulge(square, 0, -40).segments[0].bulge).toBe(1)
    expect(withBulge(square, 0, 400).segments[0].bulge).toBe(50)
  })

  it('moves a corner, an arc beside it keeping its shape', () => {
    const moved = withVertex(withSideTurned(square, 0), 1, { x: 200, y: 0 })
    expect(moved.vertices[1]).toEqual({ x: 200, y: 0 })
    expect(moved.segments[0].bulge).toBe(20)
    expect(sideFeet(moved, 0, 10)).toBe(20)
  })
})

describe('where its label sits', () => {
  it('is the centroid when that is inside', () => {
    const { x, y } = labelPoint(square)
    expect([x, y]).toEqual([expect.closeTo(50, 6), expect.closeTo(50, 6)])
  })

  it('is a roomy place inside a C, whose centroid is in its gap', () => {
    const { x, y } = labelPoint(C)
    const arms = (x > 207 && x < 507 && ((y > 772 && y < 847) || (y > 922 && y < 997))) || (x > 207 && x < 282)
    expect(arms).toBe(true)
    // at least half as far from the sides as the middle of an arm (37.5 px)
    expect(Math.min(...[x - 207, y - 772, 997 - y].map(Math.abs))).toBeGreaterThan(18)
  })
})

describe("where the label of a bundle of rectangles sits (Phase 2c): by its flags' outlines together", () => {
  // Flags of 50 px (5 ft at 10 px/ft) by their top-left corners, in 50 px places
  const at = (...places) => places.map(([x, y]) => [
    { x: x * 50, y: y * 50 }, { x: x * 50 + 50, y: y * 50 }, { x: x * 50 + 50, y: y * 50 + 50 }, { x: x * 50, y: y * 50 + 50 }])
  const spotOf = (outlines) => { const { x, y } = membersLabelPoint(outlines, 10); return [x, y] }

  it('is the middle of a row or a block, on the edge two flags share or not', () => {
    expect(spotOf(at([0, 0], [1, 0]))).toEqual([50, 25])
    expect(spotOf(at([0, 0], [1, 0], [2, 0]))).toEqual([75, 25])
    expect(spotOf(at([0, 0], [1, 0], [0, 1], [1, 1]))).toEqual([50, 50])
  })

  it('stays there when the flags are a hair apart', () => {
    const [a, b] = at([0, 0], [1, 0])
    const [x] = spotOf([a, b.map(point => ({ ...point, x: point.x + 0.8 }))])
    expect(x).toBeCloseTo(50.4, 6)
  })

  it('is a roomy place in one of the flags of a C, not in the gap another bundle fills', () => {
    const c = at([0, 0], [1, 0], [2, 0], [0, 1], [0, 2], [1, 2], [2, 2])
    const [x, y] = spotOf(c)
    expect(c.some(([from, , to]) => x > from.x && x < to.x && y > from.y && y < to.y)).toBe(true)
    // clear of the C's own edge: at least 0.6 of half a flag's width
    const gap = x > 50 && y > 50 && y < 100
    expect(gap).toBe(false)
    expect(Math.min(x, y, 150 - y)).toBeGreaterThan(14)
  })

  it('without a scale, or with flags of no area, is still a place on the page', () => {
    expect(membersLabelPoint(at([0, 0], [1, 0]), null)).toEqual({ x: 50, y: 25 })
    expect(membersLabelPoint([[{ x: 0, y: 0 }, { x: 10, y: 0 }]], 10)).toEqual({ x: 5, y: 0 })
  })
})

it('names the flags that reach outside it', () => {
  const flag = (id, x) => ({ id, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: x, sketch_y: 50, rotation: 0 })
  expect(flagsOutside(square, [flag('in', 50), flag('out', 90)], 10).map(({ id }) => id)).toEqual(['out'])
})

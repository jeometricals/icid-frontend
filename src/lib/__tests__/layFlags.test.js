import { describe, it, expect } from 'vitest'
import {
  AREA_SPLIT, areaPieces, fillCount, flagsUnder, laidFlags, longerAxis, onPage, rowPieces, runLength, runsAcross, snapToOutlines,
  squared, totalArea,
} from '../layFlags'
import { computeArea, polygonArea } from '../flagArea'
import { boundsOf, flagOutline } from '../flagGeometry'
import { BUILTIN_FLAG_TEMPLATES } from '../../data/flagTemplates'

const SCALE = 10
const areas = (pieces) => pieces.map(piece => computeArea(piece.shape, piece.dimensions))
const px = (points) => points.map(([x, y]) => ({ x: x * SCALE, y: y * SCALE }))

describe('rows', () => {
  const across = { from: { x: 100, y: 200 }, to: { x: 505, y: 240 } }

  it('runs along the longer side of the drag', () => {
    expect(longerAxis(across)).toBe('x')
    expect(longerAxis({ from: { x: 0, y: 0 }, to: { x: 40, y: -90 } })).toBe('y')
    expect(runLength(across, 'x', SCALE)).toBe(40.5)
  })

  it('fits as many as the run holds, gaps between them only', () => {
    expect(fillCount(40.5, 5, 0)).toBe(8)
    expect(fillCount(40, 5, 0)).toBe(8)
    expect(fillCount(39.9, 5, 0)).toBe(7)
    expect(fillCount(16, 5, 0.5)).toBe(3)
    expect(fillCount(4, 5, 0)).toBe(0)
  })

  it('lays flags edge to edge from the start, each its length along the run', () => {
    const pieces = rowPieces(across, { axis: 'x', length: 5, width: 4, gap: 0, count: 3 }, SCALE)
    expect(pieces[0]).toEqual({ shape: 'rectangle', dimensions: { L: 5, W: 4 }, rotation: 0, sketch_x: 125, sketch_y: 220 })
    expect(pieces.map(piece => piece.sketch_x)).toEqual([125, 175, 225])
    expect(totalArea(pieces)).toBe(60)
  })

  it('goes up the page, on the other side, with gaps', () => {
    const up = { from: { x: 300, y: 500 }, to: { x: 280, y: 100 } }
    const pieces = rowPieces(up, { axis: 'y', length: 6, width: 4, gap: 1, count: 2 }, SCALE)
    expect(boundsOf(flagOutline(pieces[0], SCALE))).toEqual({ minX: 260, maxX: 300, minY: 440, maxY: 500 })
    expect(boundsOf(flagOutline(pieces[1], SCALE))).toMatchObject({ minY: 370, maxY: 430 })
    expect(pieces[0].dimensions).toEqual({ L: 6, W: 4 })
  })

  it('says how the run reads on a turned page', () => {
    expect([runsAcross('x', 0), runsAcross('x', 90), runsAcross('y', 270), runsAcross('y', 180)]).toEqual([true, false, true, false])
  })

  it('knows when it leaves the page', () => {
    const page = { width_px: 400, height_px: 400 }
    const form = { axis: 'x', length: 5, width: 4, gap: 0 }
    expect(onPage(rowPieces(across, { ...form, count: 6 }, SCALE), page)).toBe(true)
    expect(onPage(rowPieces(across, { ...form, count: 7 }, SCALE), page)).toBe(false)
  })
})

describe('snapping', () => {
  const square = px([[10, 10], [15, 10], [15, 15], [10, 15]])

  it('takes a corner before an edge, an edge within reach, and else leaves the point', () => {
    expect(snapToOutlines({ x: 153, y: 103 }, [square], 5)).toEqual({ x: 150, y: 100 })
    expect(snapToOutlines({ x: 154, y: 125 }, [square], 5)).toEqual({ x: 150, y: 125 })
    expect(snapToOutlines({ x: 160, y: 125 }, [square], 5)).toEqual({ x: 160, y: 125 })
  })

  it('draws a side level or plumb when it nearly is, and closes square', () => {
    expect(squared({ x: 300, y: 104 }, [{ x: 100, y: 100 }])).toEqual({ x: 300, y: 100 })
    expect(squared({ x: 300, y: 130 }, [{ x: 100, y: 100 }])).toEqual({ x: 300, y: 130 })
    expect(squared({ x: 101, y: 203 }, [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 200 }])).toEqual({ x: 100, y: 200 })
  })
})

describe('areas', () => {
  it('cuts a rectangle into equal rectangles', () => {
    const { pieces, problem } = areaPieces(px([[2, 3], [32, 3], [32, 8], [2, 8]]), { axis: 'x', count: 6 }, SCALE)
    expect(problem).toBeNull()
    expect(pieces).toHaveLength(6)
    expect(pieces[0]).toEqual({ shape: 'rectangle', dimensions: { L: 5, W: 5 }, rotation: 0, sketch_x: 45, sketch_y: 55 })
    expect(areas(pieces)).toEqual(Array(6).fill(25))
  })

  it('cuts across the other way, the length along the run', () => {
    const { pieces } = areaPieces(px([[0, 0], [4, 0], [4, 12], [0, 12]]), { axis: 'y', count: 2 }, SCALE)
    expect(pieces[1]).toEqual({ shape: 'rectangle', dimensions: { L: 6, W: 4 }, rotation: 90, sketch_x: 20, sketch_y: 90 })
  })

  it('gives every piece of an uneven area the same area, to the cent', () => {
    const corners = px([[1.3, 2.1], [38.7, 1.2], [41.2, 7.9], [20, 6.3], [0.4, 7.7]])
    const total = areaPieces(corners, { axis: 'x', count: 1 }, SCALE)
    const { pieces, problem } = areaPieces(corners, { axis: 'x', count: 7 }, SCALE)
    expect(problem).toBeNull()
    expect(new Set(areas(pieces)).size).toBe(1)
    expect(Math.abs(areas(pieces)[0] * 7 - areas(total.pieces)[0])).toBeLessThan(0.04)
    expect(areas(total.pieces)[0]).toBeCloseTo(polygonArea(corners) / (SCALE * SCALE), 2)
    // The pieces cover the area where it is: each starts where the one before ends
    const boxes = pieces.map(piece => boundsOf(flagOutline(piece, SCALE)))
    boxes.slice(1).forEach((box, index) => expect(box.minX).toBeCloseTo(boxes[index].maxX, 1))
    expect(boxes[0].minX).toBeCloseTo(4, 1)
    expect(boxes[6].maxX).toBeCloseTo(412, 1)
  })

  it('cuts a notched area while no cut splits a piece, and refuses one that would', () => {
    const notched = px([[0, 0], [30, 0], [30, 10], [20, 10], [20, 5], [10, 5], [10, 10], [0, 10]])
    const along = areaPieces(notched, { axis: 'x', count: 5 }, SCALE)
    expect(along.problem).toBeNull()
    expect(areas(along.pieces)).toEqual(Array(5).fill(50))
    expect(areaPieces(notched, { axis: 'y', count: 5 }, SCALE)).toEqual({ pieces: [], problem: AREA_SPLIT })
  })

  it('refuses pieces under a square foot, and a figure that crosses itself', () => {
    expect(areaPieces(px([[0, 0], [5, 0], [5, 2], [0, 2]]), { axis: 'x', count: 11 }, SCALE).problem).toMatch(/0\.91 SF: at least 1 SF/)
    expect(areaPieces(px([[0, 0], [10, 10], [10, 0], [0, 6]]), { axis: 'x', count: 2 }, SCALE).problem).toMatch(/an area can't cross itself/)
  })

  it('numbers the pieces as they read on a turned page', () => {
    const corners = px([[0, 0], [20, 0], [20, 5], [0, 5]])
    const first = (rotation) => areaPieces(corners, { axis: 'x', count: 4 }, SCALE, rotation).pieces[0].sketch_x
    expect([first(0), first(90), first(180), first(270)]).toEqual([25, 25, 175, 175])
  })
})

describe('what they lie over, and their bodies', () => {
  const flag = (order, x, extra = {}) => ({
    id: `f${order}`, display_order: order, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: x, sketch_y: 25, rotation: 0, ...extra,
  })
  const pieces = rowPieces({ from: { x: 0, y: 0 }, to: { x: 100, y: 10 } }, { axis: 'x', length: 5, width: 5, gap: 0, count: 2 }, SCALE)

  it('finds overlapped flags and corner quadrants, not ones that touch', () => {
    const quadrant = flag(9, 60, { shape: 'corner_quadrant', dimensions: { H: 2, C: 8.49, R1: 6, R2: 6, A: 0, B: 0 } })
    expect(flagsUnder(pieces, [flag(3, 125)], SCALE)).toEqual({ quadrant: null, flags: [] })
    const under = flagsUnder(pieces, [quadrant, flag(4, 110), flag(2, 30)], SCALE)
    expect(under.quadrant.display_order).toBe(9)
    expect(under.flags.map(found => found.display_order)).toEqual([2, 4])
  })

  it("gives each the template's values, its own size, and the next numbers", () => {
    const bodies = laidFlags(pieces, BUILTIN_FLAG_TEMPLATES[2], [flag(7, 0)])
    expect(bodies.map(body => body.display_order)).toEqual([8, 9])
    expect(bodies[0]).toMatchObject({
      dimensions: { L: 5, W: 5 }, sketch_x: 25, classification: 'constructed_4', surveyed_mark: 'cross', surveyed_is_assessable: false,
      surveyed_non_assessable_reason: 'other', added_in_field: false,
    })
  })

  it('leaves the thickness to a template that gives only that', () => {
    const [body] = laidFlags(pieces, { patch: { surveyed_thickness: '7in' } }, [])
    expect(body).toMatchObject({ surveyed_thickness: '7in', surveyed_mark: 'number_only', surveyed_is_assessable: true })
    expect(body).not.toHaveProperty('classification')
    expect(laidFlags(pieces, { patch: { defect_codes: ['1'] } }, [])[0].classification).toBe('constructed_4')
  })
})

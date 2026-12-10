import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SketchCanvas, { claimBadgeText } from '../SketchCanvas'

const PAGE = { pir_page_id: 'p1', page_number: 1, image_url: 'https://s/p1.png', width_px: 1200, height_px: 800, scale_px_per_ft: 10 }

describe('SketchCanvas — alignment', () => {
  it.each([0, 90, 180, 270])('lays the overlay over the image in native pixels at %i°, inside the turned box', (rotation) => {
    render(<SketchCanvas page={{ ...PAGE, rotation_deg: rotation }} flags={[]} showCorners />)
    const overlay = screen.getByTestId('sketch-overlay')
    const box = screen.getByTestId('page-box')
    // The overlay and the image share the box that is turned, so they turn together
    expect(box).toContainElement(overlay)
    expect(box).toContainElement(screen.getByRole('img', { name: 'PIR page 1' }))
    expect(box.style.transform).toContain(`rotate(${rotation}deg)`)
    expect(overlay).toHaveAttribute('viewBox', '0 0 1200 800')
    // The corner marks sit at (0, 0) and (width, height) of the page
    const corners = [...screen.getByTestId('corner-marks').querySelectorAll('[data-corner]')].map(mark => mark.dataset.corner)
    expect(corners).toEqual(['0,0', '1200,800'])
  })

  it('draws no corner marks unless asked, and no flag without a scale', () => {
    render(<SketchCanvas page={{ ...PAGE, rotation_deg: 0, scale_px_per_ft: null }} flags={[{
      id: 'f1', display_order: 1, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: 10, sketch_y: 10, surveyed_thickness: '4in',
    }]} />)
    expect(screen.queryByTestId('corner-marks')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Flag #1' })).not.toBeInTheDocument()
  })
})

// A tiny SMART PIR page at 10 px/ft: three flags in a row (4", 4", then 7" not assessable), two areas on flag 1, a
// feature of each kind of symbol and two curb runs
const FLAGS = [
  { id: 'f1', display_order: 1, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: 100, sketch_y: 100, rotation: 0,
    surveyed_thickness: '4in', surveyed_is_assessable: true, defect_codes: ['1', '6A'] },
  { id: 'f2', display_order: 2, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: 150, sketch_y: 100, rotation: 0,
    surveyed_thickness: '4in', surveyed_is_assessable: true, defect_codes: [] },
  { id: 'f3', display_order: 3, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: 200, sketch_y: 100, rotation: 0,
    surveyed_thickness: '7in', surveyed_is_assessable: false, surveyed_non_assessable_reason: 'scaffolding' },
]
const AREAS = [
  { non_assessable_area_id: 'na-2', flag_id: 'f1', display_order: 2, shape: 'triangle', dimensions: { a: 2, b: 1 },
    sketch_x: 110, sketch_y: 110, rotation: 0, reason: 'grass' },
  { non_assessable_area_id: 'na-1', flag_id: 'f1', display_order: 1, shape: 'rectangle', dimensions: { L: 1, W: 2 },
    sketch_x: 90, sketch_y: 90, rotation: 0, reason: 'driveway' },
]
const FEATURES = [
  { feature_id: 'ft-1', feature_type: 'hydrant', area_impact: 'marker_only', sketch_x: 50, sketch_y: 60, label: 'H1' },
  { feature_id: 'ft-2', feature_type: 'tree_pit', area_impact: 'subtract', shape: 'circle', dimensions: { r: 1 }, sketch_x: 101, sketch_y: 101, flag_id: 'f1' },
  { feature_id: 'ft-3', feature_type: 'cellar_door', area_impact: 'sits_on_top', shape: 'rectangle', dimensions: { L: 3, W: 2 }, sketch_x: 210, sketch_y: 105 },
  { feature_id: 'ft-4', feature_type: 'detectable_warning', area_impact: 'marker_only', sketch_x: 300, sketch_y: 60 },
  { feature_id: 'ft-5', feature_type: 'pole', area_impact: 'marker_only', sketch_x: 320, sketch_y: 60 },
  { feature_id: 'ft-6', feature_type: 'grate', area_impact: 'marker_only', sketch_x: 340, sketch_y: 60 },
  { feature_id: 'ft-7', feature_type: 'telephone', area_impact: 'marker_only', sketch_x: 360, sketch_y: 60 },
]
const SEGMENTS = [
  { segment_id: 'sg-1', segment_type: 'curb_concrete', points: [{ x: 0, y: 150 }, { x: 250, y: 150 }] },
  { segment_id: 'sg-2', segment_type: 'curb_granite', points: [{ x: 250, y: 150 }, { x: 280, y: 190 }] },
]

function renderSmart(props = {}) {
  return render(
    <SketchCanvas page={{ ...PAGE, rotation_deg: 0 }} flags={FLAGS} areas={AREAS} features={FEATURES} segments={SEGMENTS} {...props} />,
  )
}

const layer = (name) => screen.getByTestId(name)

describe('SketchCanvas — the SMART PIR layers', () => {
  it("fills each flag as the DOT report does, and crosses the one that isn't assessable", () => {
    renderSmart()
    const fills = ['1', '2', '3'].map(n => screen.getByRole('button', { name: `Flag #${n}` }).dataset.fill)
    expect(fills).toEqual(['stipple', 'stipple', 'hatch'])
    // The patterned fills point at the overlay's own patterns
    const fill = screen.getByRole('button', { name: 'Flag #1' }).querySelector('polygon').getAttribute('fill')
    expect(fill).toMatch(/^url\(#sketch-.+-stipple\)$/)
    expect(layer('sketch-overlay').querySelector(`pattern[id="${fill.slice(5, -1)}"]`)).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Flag #3' }).querySelector('[data-testid="non-assessable-cross"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Flag #1' }).querySelector('[data-testid="non-assessable-cross"]')).toBeNull()
  })

  it('draws a new 7" flag white', () => {
    render(<SketchCanvas page={{ ...PAGE, rotation_deg: 0 }} flags={[{ ...FLAGS[2], surveyed_is_assessable: true }]} />)
    expect(screen.getByRole('button', { name: 'Flag #3' }).querySelector('polygon')).toHaveAttribute('fill', '#ffffff')
  })

  it('labels the non-assessable areas A1, A2 in display order, in yellow stripes', () => {
    renderSmart()
    const areas = [...layer('non-assessable-areas').querySelectorAll('[data-area-label]')]
    expect(areas.map(area => [area.dataset.areaLabel, area.querySelector('title').textContent])).toEqual([
      ['A1', 'A1: Driveway'], ['A2', 'A2: Grass'],
    ])
    expect(areas[0].querySelector('polygon').getAttribute('fill')).toMatch(/-stripes\)$/)
    // A 1 × 2 ft rectangle centred on (90, 90)
    expect(areas[0].querySelector('polygon')).toHaveAttribute('points', '85.00,80.00 95.00,80.00 95.00,100.00 85.00,100.00')
    expect(areas[0].querySelector('text')).toHaveTextContent('A1')
  })

  it("leaves out an area whose flag isn't on the page", () => {
    renderSmart({ flags: FLAGS.slice(1) })
    expect(layer('non-assessable-areas').querySelectorAll('[data-area-label]')).toHaveLength(0)
  })

  it('draws each feature by its key symbol', () => {
    renderSmart()
    const features = [...layer('features').querySelectorAll('[data-testid="feature"]')]
    expect(features.map(feature => feature.dataset.featureType)).toEqual(
      ['hydrant', 'tree_pit', 'cellar_door', 'detectable_warning', 'pole', 'grate', 'telephone'],
    )
    const glyph = (type) => layer('features').querySelector(`[data-glyph="${type}"]`)
    expect(glyph('hydrant').tagName).toBe('circle')
    expect(glyph('tree_pit')).toHaveTextContent('T')
    expect(glyph('cellar_door')).toHaveTextContent('CD')
    expect(glyph('telephone')).toHaveTextContent('TEL')
    expect(glyph('detectable_warning').querySelectorAll('circle')).toHaveLength(9)
    expect(features[0].querySelector('title')).toHaveTextContent('Hydrant H1')
    expect(features[0]).toHaveTextContent('H1')
    // A sized feature has its outline: dashed where it comes off a flag, solid where it sits on top
    expect(features[1].querySelector('polygon')).toHaveAttribute('stroke-dasharray', '4 3')
    expect(features[2].querySelector('polygon')).not.toHaveAttribute('stroke-dasharray')
    expect(features[0].querySelector('polygon')).toBeNull()
  })

  it('strokes each curb run by its type', () => {
    renderSmart()
    const lines = [...layer('segments').querySelectorAll('polyline')]
    expect(lines.map(line => [line.dataset.segmentType, line.getAttribute('points')])).toEqual([
      ['curb_concrete', '0.00,150.00 250.00,150.00'],
      ['curb_granite', '250.00,150.00 280.00,190.00'],
    ])
    expect(lines[0]).not.toHaveAttribute('stroke-dasharray')
    expect(lines[1]).toHaveAttribute('stroke-dasharray', '2 3')
    expect(lines[1].querySelector('title')).toHaveTextContent('Granite curb')
  })

  it("puts each flag's number in an orange circle and its defect codes in its middle", () => {
    renderSmart()
    const marks = layer('flag-marks')
    const first = marks.querySelector('[data-flag-marks="f1"]')
    expect(first.querySelector('circle')).toHaveAttribute('fill', '#ea580c')
    expect(first.querySelector('text')).toHaveTextContent('1')
    const codes = first.querySelector('[data-testid="defect-codes"]')
    expect(codes).toHaveTextContent('1 6A')
    expect(codes).toHaveAttribute('x', '100')
    expect(codes).toHaveAttribute('y', '100')
    expect(marks.querySelector('[data-flag-marks="f2"] [data-testid="defect-codes"]')).toBeNull()
  })

  it('labels each run of same-thickness flags', () => {
    renderSmart()
    const labels = [...layer('group-labels').querySelectorAll('text')]
    expect(labels.map(label => [label.textContent, label.dataset.run, label.getAttribute('x')])).toEqual([
      ['4" Conc.', 'f1,f2', '125'],
      ['7" Conc.', 'f3', '200'],
    ])
  })

  it('keeps the drawing out of the way of clicks', () => {
    renderSmart()
    for (const name of ['segments', 'non-assessable-areas', 'flag-marks', 'group-labels']) {
      expect(layer(name)).toHaveClass('pointer-events-none')
    }
    layer('features').querySelectorAll('[data-testid="feature"]').forEach(feature => expect(feature).toHaveClass('pointer-events-none'))
  })

  it('fills an existing flag grey and crosses out neither it nor a corner quadrant (pilot sweep #3)', () => {
    const flags = [{ ...FLAGS[2], is_existing: true }, { ...FLAGS[0], shape: 'corner_quadrant', surveyed_is_assessable: false,
      dimensions: { H: 2, C: 8, R1: 6, R2: 6, A: 0, B: 0 } }]
    renderSmart({ flags })
    const existing = screen.getByRole('button', { name: `Flag #${FLAGS[2].display_order}` })
    expect(existing.dataset.fill).toBe('existing')
    expect(existing.querySelector('polygon').getAttribute('fill')).toBe('#e5e7eb')
    expect(existing.querySelector('[data-testid="non-assessable-cross"]')).toBeNull()
    const quadrant = screen.getByRole('button', { name: `Flag #${FLAGS[0].display_order}` })
    expect(quadrant.dataset.fill).toBe('white')
    expect(quadrant.querySelector('[data-testid="non-assessable-cross"]')).toBeNull()
    expect(layer('group-labels')).toHaveTextContent('Existing')
    expect(layer('group-labels')).toHaveTextContent('Corner Qd')
  })

  it('shows the legend in the lower-left, unturned, on every page', () => {
    renderSmart({ page: { ...PAGE, rotation_deg: 90 } })
    const legend = screen.getByRole('note', { name: 'Sketch legend' })
    expect(screen.getByTestId('page-box')).not.toContainElement(legend)
    expect(screen.getByTestId('rotated-page')).toContainElement(legend)
    expect(legend).toHaveClass('bottom-2', 'left-2')
    expect(legend).toHaveTextContent('New 4" (assessable)')
    expect(legend).toHaveTextContent('New 7" (assessable)')
    expect(legend).not.toHaveTextContent('Existing / non-assessable')
    const rows = within(legend).getAllByRole('listitem').map(item => item.textContent)
    // Pilot sweep #3: existing and non-assessable are rows of their own, and the corner quadrant has one
    expect(rows).toEqual(expect.arrayContaining(['Non-assessable', 'Existing', 'Non-assessable flag',
      'Corner quadrant (non-assessable)']))
    expect(legend).toHaveTextContent('Non-assessable area')
    expect(legend).toHaveTextContent('North')
  })

  it.each(['segments', 'features', 'flag-marks', 'group-labels'])('draws the %s layer of the fixture as before', (name) => {
    renderSmart()
    expect(layer(name)).toMatchSnapshot()
  })
})

describe('SketchCanvas — flags an approved IDR claimed', () => {
  const claimed = { ...FLAGS[0], claimed_by_idr_id: 'idr-9', claimed_by_idr_number: '042', constructed_on: '2026-10-03' }

  it('badges a claimed flag "IDR #042" and leaves the rest alone', () => {
    render(<SketchCanvas page={{ ...PAGE, rotation_deg: 0 }} flags={[claimed, FLAGS[1]]} />)
    const badges = screen.getByTestId('claim-badges').querySelectorAll('[data-claim-badge]')
    expect([...badges].map(badge => badge.dataset.claimBadge)).toEqual(['f1'])
    expect(screen.getByRole('link', { name: 'Open IDR 042, which claimed flag #1' })).toHaveTextContent('IDR #042')
  })

  it('opens the IDR on a click or Enter, without touching the selection', async () => {
    const onOpenIdr = vi.fn()
    const onSelect = vi.fn()
    render(<SketchCanvas page={{ ...PAGE, rotation_deg: 0 }} flags={[claimed]} onOpenIdr={onOpenIdr} onSelect={onSelect} />)
    const badge = screen.getByRole('link', { name: /Open IDR 042/ })
    fireEvent.pointerDown(badge)
    await userEvent.click(badge)
    expect(onOpenIdr).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1', claimed_by_idr_id: 'idr-9' }))
    expect(onSelect).not.toHaveBeenCalled()
    fireEvent.keyDown(badge, { key: 'Enter' })
    expect(onOpenIdr).toHaveBeenCalledTimes(2)
  })

  it('reads "IDR" for a claim without a number', () => {
    expect(claimBadgeText({ claimed_by_idr_number: null })).toBe('IDR')
    expect(claimBadgeText({ claimed_by_idr_number: '042' })).toBe('IDR #042')
  })
})

describe('SketchCanvas — match lines (Slice Y4b)', () => {
  const A1 = { match_line_id: 'a1', pir_page_id: 'p1', page_number: 1, label: 'A', x1: 100, y1: 700, x2: 1100, y2: 700 }
  const A2 = { match_line_id: 'a2', pir_page_id: 'p2', page_number: 2, label: 'A', x1: 100, y1: 50, x2: 1100, y2: 50 }
  const B1 = { match_line_id: 'b1', pir_page_id: 'p1', page_number: 1, label: 'B', x1: 50, y1: 100, x2: 50, y2: 600 }
  const LINES = [
    { line: A1, partner: A2, caption: 'MATCH LINE "A" — SEE PAGE 2' },
    { line: B1, partner: null, caption: 'MATCH LINE "B"' },
  ]
  const draw = (props = {}) => render(<SketchCanvas page={{ ...PAGE, rotation_deg: 0 }} flags={[]} matchLines={LINES} {...props} />)

  it('draws each line dashed, its letter circled at both ends, and its caption', () => {
    draw()
    const a = screen.getByTestId('match-lines').querySelector('[data-match-line-id="a1"]')
    expect(a.querySelector('line')).toHaveAttribute('stroke-dasharray')
    expect([...a.querySelectorAll('circle')]).toHaveLength(2)
    expect(a).toHaveTextContent('MATCH LINE "A" — SEE PAGE 2')
    expect(screen.getByTestId('match-lines')).toHaveTextContent('MATCH LINE "B"')
  })

  it('makes a caption with a partner a button, by click or by key; one without is not', async () => {
    const onMatchLineClick = vi.fn()
    draw({ onMatchLineClick })
    const go = screen.getByRole('button', { name: 'MATCH LINE "A" — SEE PAGE 2: go to page 2' })
    await userEvent.click(go)
    expect(onMatchLineClick).toHaveBeenCalledWith(A1, A2)
    go.focus()
    await userEvent.keyboard('{Enter}')
    expect(onMatchLineClick).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: /MATCH LINE "B"/ })).not.toBeInTheDocument()
  })

  it('lights up the caption scrolled to', () => {
    draw({ highlightedLineId: 'a1' })
    const caption = (id) => screen.getByTestId('match-lines').querySelector(`[data-match-caption="${id}"] text`)
    expect(caption('a1')).toHaveAttribute('fill', '#d97706')
    expect(caption('b1')).toHaveAttribute('fill', '#111827')
  })

  it("turns a vertical line's caption to run along it, reading bottom to top; a level one's stays level", () => {
    draw()
    const caption = (id) => screen.getByTestId('match-lines').querySelector(`[data-match-caption="${id}"] text`)
    // B1 runs down the page's left edge: turned a quarter anticlockwise, and slid onto the page
    expect(caption('b1').getAttribute('transform')).toMatch(/^rotate\(-90 /)
    expect(Number(caption('b1').getAttribute('x'))).toBeGreaterThan(0)
    expect(caption('a1').getAttribute('transform')).toMatch(/^rotate\(0 /)
  })
})

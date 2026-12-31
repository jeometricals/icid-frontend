import { describe, it, expect, vi, beforeEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TitleBlockEditor, {
  DELETED_TITLE, DEMO_TITLE, HALF_DATE, MANUAL_NOTE, ORDER_WARNING, PAGE_1_NOTE, WIDTH_ERROR,
} from '../TitleBlockEditor'
import * as api from '../../services/api'

vi.mock('../../services/api', () => ({ updatePirTitleBlock: vi.fn() }))

const PIR_ID = 'e0000000-0000-4000-8000-000000000001'
const BLOCK = { contract_no: 'HWS2014Q', date_notice_issued: null, date_excavated: '2026-10-01',
  date_constructed: null, north_bearing: null, cross_street_left: '139 AVENUE', cross_street_right: null,
  frontage_street: '227 STREET', tax_map_width_ft: 40, cc_curb_to_curb_ft: null }

let props
function renderEditor(overrides = {}) {
  props = { pirId: PIR_ID, titleBlock: BLOCK, canEdit: true, onSaved: vi.fn(), onGone: vi.fn(), onClose: vi.fn(), ...overrides }
  render(<TitleBlockEditor {...props} />)
}
const field = (label) => screen.getByLabelText(label)
const save = () => screen.getByRole('button', { name: 'Save' })

beforeEach(() => { vi.clearAllMocks() })

describe('TitleBlockEditor', () => {
  it('opens on page 1 with the current values', () => {
    renderEditor()
    expect(screen.getByRole('dialog', { name: 'Title block — Page 1' })).toBeInTheDocument()
    expect(field('Contract No.')).toHaveValue('HWS2014Q')
    expect(field('Date Excavated')).toHaveValue('2026-10-01')
    expect(field('Date Constructed')).toHaveValue('')
    expect(field('North Bearing')).toHaveValue('')
    expect([...field('North Bearing').options].map(o => o.textContent)).toEqual(['—', 'N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'])
  })

  it('keeps Save off until something changes', async () => {
    renderEditor()
    expect(save()).toBeDisabled()
    await userEvent.selectOptions(field('North Bearing'), 'N')
    expect(save()).toBeEnabled()
  })

  it('sends only what changed, a cleared field as null', async () => {
    api.updatePirTitleBlock.mockResolvedValue({ ...BLOCK, pir_id: PIR_ID })
    renderEditor()
    await userEvent.clear(field('Contract No.'))
    fireEvent.change(field('Date Constructed'), { target: { value: '2026-10-05' } })
    await userEvent.selectOptions(field('North Bearing'), 'NE')
    await userEvent.click(save())
    expect(api.updatePirTitleBlock).toHaveBeenCalledWith(PIR_ID,
      { contract_no: null, date_constructed: '2026-10-05', north_bearing: 'NE' })
    expect(props.onSaved).toHaveBeenCalledWith({ ...BLOCK, pir_id: PIR_ID })
  })

  it('shows a refusal under Save and stays open', async () => {
    api.updatePirTitleBlock.mockRejectedValue(Object.assign(new Error('date_constructed must be a date (YYYY-MM-DD)'), { status: 400 }))
    renderEditor()
    fireEvent.change(field('Date Constructed'), { target: { value: '2026-10-05' } })
    await userEvent.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('date_constructed must be a date (YYYY-MM-DD)')
    expect(props.onSaved).not.toHaveBeenCalled()
    expect(save()).toBeEnabled()
  })

  it('hands a 404 to onGone', async () => {
    api.updatePirTitleBlock.mockRejectedValue(Object.assign(new Error('PIR not found'), { status: 404 }))
    renderEditor()
    await userEvent.selectOptions(field('North Bearing'), 'S')
    await userEvent.click(save())
    expect(props.onGone).toHaveBeenCalledWith('PIR not found')
  })

  it('warns, softly, when Date Excavated is after Date Constructed', () => {
    renderEditor()
    expect(screen.queryByText(ORDER_WARNING)).not.toBeInTheDocument()
    fireEvent.change(field('Date Constructed'), { target: { value: '2026-09-30' } })
    expect(screen.getByText(ORDER_WARNING)).toBeInTheDocument()
    expect(save()).toBeEnabled()
  })

  it('is read-only for a reader: fields off, no Save, Close', async () => {
    renderEditor({ canEdit: false })
    expect(screen.getByText(DEMO_TITLE)).toBeInTheDocument()
    for (const label of ['Contract No.', 'Date Notice Issued', 'Date Excavated', 'Date Constructed', 'North Bearing',
      /Left street/, /Frontage street/, /Tax map width/]) {
      expect(field(label)).toBeDisabled()
    }
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByText('Close', { selector: 'button' })) // the footer's, not the X
    expect(props.onClose).toHaveBeenCalled()
  })

  it('has a Streets group seeded with the streets, and a width as its number', () => {
    renderEditor()
    expect(screen.getByRole('group', { name: 'Streets' })).toBeInTheDocument()
    expect(field(/Left street/)).toHaveValue('139 AVENUE')
    expect(field(/Right street/)).toHaveValue('')
    expect(field(/Frontage street/)).toHaveValue('227 STREET')
    expect(field(/Tax map width/)).toHaveValue('40')
    expect(field(/Curb to curb/)).toHaveValue('')
    expect(field(/Left street/)).toHaveAttribute('maxLength', '60')
  })

  it('sends only the streets and widths changed, a width as typed and a cleared street as null', async () => {
    api.updatePirTitleBlock.mockResolvedValue({ ...BLOCK, pir_id: PIR_ID })
    renderEditor()
    await userEvent.type(field(/Right street/), '138 AVENUE')
    await userEvent.clear(field(/Frontage street/))
    await userEvent.type(field(/Curb to curb/), '34.25')
    await userEvent.click(save())
    expect(api.updatePirTitleBlock).toHaveBeenCalledWith(PIR_ID,
      { cross_street_right: '138 AVENUE', frontage_street: null, cc_curb_to_curb_ft: '34.25' })
  })

  it('shows a width the backend refuses under Save', async () => {
    api.updatePirTitleBlock.mockRejectedValue(Object.assign(
      new Error('tax_map_width_ft must be a number of feet, at least 0, with at most 2 decimal places'), { status: 400 }))
    renderEditor()
    await userEvent.clear(field(/Tax map width/))
    await userEvent.type(field(/Tax map width/), '4')
    await userEvent.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('tax_map_width_ft must be a number of feet')
  })
})

describe('TitleBlockEditor: the tax-map width source (Slice Y1)', () => {
  it('says where the width came from', () => {
    renderEditor({ titleBlock: { ...BLOCK, tax_map_source: 'mappluto_26v2' } })
    expect(screen.getByText('Tax map width, current source: MapPLUTO 26v2')).toBeInTheDocument()
  })

  it('says Manual for one typed by hand', () => {
    renderEditor({ titleBlock: { ...BLOCK, tax_map_source: 'manual' } })
    expect(screen.getByText('Tax map width, current source: Manual')).toBeInTheDocument()
  })

  it('says nothing without a source, and never sends one', async () => {
    api.updatePirTitleBlock.mockResolvedValue({ ...BLOCK, tax_map_width_ft: 41, tax_map_source: 'manual' })
    renderEditor()
    expect(screen.queryByText(/current source/)).not.toBeInTheDocument()
    fireEvent.change(field('Tax map width (ft) (optional)'), { target: { value: '41' } })
    await userEvent.click(save())
    expect(api.updatePirTitleBlock).toHaveBeenCalledWith(PIR_ID, { tax_map_width_ft: '41' })
  })
})

describe('TitleBlockEditor: mistakes caught before saving', () => {
  it.each(['-4', 'abc', '16.675', '1e2', '1,200', '.', '100000000'])("a width of %s is refused in plain words, and can't be saved", async (typed) => {
    renderEditor()
    fireEvent.change(field(/Tax map width/), { target: { value: typed } })
    expect(screen.getByText(WIDTH_ERROR)).toBeInTheDocument()
    expect(field(/Tax map width/)).toHaveAccessibleDescription(WIDTH_ERROR)
    expect(save()).toBeDisabled()
    fireEvent.change(field(/Tax map width/), { target: { value: '16.67' } })
    expect(screen.queryByText(WIDTH_ERROR)).not.toBeInTheDocument()
    expect(field(/Tax map width/)).not.toHaveAttribute('aria-invalid')
    expect(save()).toBeEnabled()
  })

  it.each(['0', '25', '16.6', '16.67', '16.', '.5', '40.000', ' 41 '])('a width of "%s" is fine', (typed) => {
    renderEditor()
    fireEvent.change(field(/Curb to curb/), { target: { value: typed } })
    expect(screen.queryByText(WIDTH_ERROR)).not.toBeInTheDocument()
    expect(save()).toBeEnabled()
  })

  it('a width cleared is fine, and is sent as null', async () => {
    api.updatePirTitleBlock.mockResolvedValue({ ...BLOCK, tax_map_width_ft: null })
    renderEditor()
    await userEvent.clear(field(/Tax map width/))
    await userEvent.click(save())
    expect(api.updatePirTitleBlock).toHaveBeenCalledWith(PIR_ID, { tax_map_width_ft: null })
  })

  // The browser gives a date with a part missing as '' with badInput set (jsdom has no such state of its own)
  const half = (input, bad) => Object.defineProperty(input, 'validity', { configurable: true, value: { badInput: bad } })

  it("a saved date with a part deleted isn't taken as cleared: Save is off until it is whole or empty", async () => {
    api.updatePirTitleBlock.mockResolvedValue({ ...BLOCK, date_excavated: null })
    renderEditor()
    const date = field('Date Excavated')
    half(date, true)
    fireEvent.input(date, { target: { value: '' } })
    expect(date).toHaveAccessibleDescription(HALF_DATE)
    expect(save()).toBeDisabled()
    half(date, false)
    fireEvent.keyUp(date)
    expect(screen.queryByText(HALF_DATE)).not.toBeInTheDocument()
    await userEvent.click(save())
    expect(api.updatePirTitleBlock).toHaveBeenCalledWith(PIR_ID, { date_excavated: null }) // cleared on purpose
  })

  it('an empty date half typed is caught as it is left, or at Save', async () => {
    renderEditor()
    await userEvent.selectOptions(field('North Bearing'), 'N')
    half(field('Date Constructed'), true)
    expect(save()).toBeEnabled() // the browser said nothing yet
    await userEvent.click(save())
    expect(api.updatePirTitleBlock).not.toHaveBeenCalled()
    expect(screen.getByText(HALF_DATE)).toBeInTheDocument()
    half(field('Date Constructed'), false)
    fireEvent.blur(field('Date Constructed'))
    expect(save()).toBeEnabled()
    half(field('Date Notice Issued'), true)
    fireEvent.blur(field('Date Notice Issued'))
    expect(field('Date Notice Issued')).toHaveAttribute('aria-invalid', 'true')
    expect(save()).toBeDisabled()
  })
})

describe('TitleBlockEditor: what it tells', () => {
  const MAPPLUTO = { ...BLOCK, tax_map_source: 'mappluto_26v2', tax_map_fetched_at: '2026-10-27T14:00:00Z' }

  it("says when the width came, and that changing it marks it Manual, more loudly once it changes", () => {
    renderEditor({ titleBlock: MAPPLUTO })
    expect(screen.getByText('Tax map width, current source: MapPLUTO 26v2 · fetched 2026-10-27')).toBeInTheDocument()
    expect(screen.getByText(MANUAL_NOTE)).toHaveClass('text-gray-500')
    fireEvent.change(field(/Tax map width/), { target: { value: '41' } })
    expect(screen.getByText(MANUAL_NOTE)).toHaveClass('text-amber-700')
  })

  it('has no such warning for a Manual width, nor for a reader', () => {
    renderEditor({ titleBlock: { ...MAPPLUTO, tax_map_source: 'manual' } })
    expect(screen.getByText('Tax map width, current source: Manual · set 2026-10-27')).toBeInTheDocument()
    expect(screen.queryByText(MANUAL_NOTE)).not.toBeInTheDocument()
    cleanup()
    renderEditor({ titleBlock: MAPPLUTO, canEdit: false })
    expect(screen.queryByText(MANUAL_NOTE)).not.toBeInTheDocument()
  })

  it('says the block is page 1\'s only on a PIR of several pages', () => {
    renderEditor()
    expect(screen.queryByText(PAGE_1_NOTE)).not.toBeInTheDocument()
    cleanup()
    renderEditor({ pageCount: 2 })
    expect(screen.getByText(PAGE_1_NOTE)).toBeInTheDocument()
  })

  it('tells a reader why, as the page gives it', () => {
    renderEditor({ canEdit: false, readOnlyNote: DELETED_TITLE })
    expect(screen.getByText(DELETED_TITLE)).toBeInTheDocument()
    expect(screen.queryByText(DEMO_TITLE)).not.toBeInTheDocument()
  })
})

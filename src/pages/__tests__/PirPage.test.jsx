import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import PirPage, { IMAGE_FAILED_TEXT, NO_PAGES_READ_ONLY, NO_PIR_TEXT, scaleText } from '../PirPage'
import { UPLOAD_PROMPT } from '../../components/PirUploadModal'
import { PIR_DEMO_NOTE } from '../../lib/pirs'
import { DELETED_TITLE, DEMO_TITLE, PAGE_1_NOTE } from '../../components/TitleBlockEditor'
import * as api from '../../services/api'
import * as AuthContext from '../../contexts/AuthContext'
import { DEMO_USER, TEST_USER } from '../../test/users'

vi.mock('../../services/api', async (importOriginal) => {
  const { nextRotation } = await importOriginal()
  return {
    nextRotation,
    getProperty: vi.fn(), getPirByProperty: vi.fn(), listPirPages: vi.fn(), deletePirPages: vi.fn(),
    setPirPageRotation: vi.fn(), setPirPageScale: vi.fn(),
    listFlags: vi.fn(), getContractItems: vi.fn(), createFlagOnPage: vi.fn(), updateFlag: vi.fn(), deleteFlag: vi.fn(),
    listPirFeatures: vi.fn(), listPirSegments: vi.fn(), listFlagNonAssessableAreas: vi.fn(), listPirMatchLines: vi.fn(),
    getPageTitleBlock: vi.fn(), updatePirTitleBlock: vi.fn(),
    getPropertyPayItemSummary: vi.fn(),
    getIdr: vi.fn(), listReportSites: vi.fn(), getIdrFlags: vi.fn(), getIdrFeatures: vi.fn(async () => ({ features: [] })), getIdrSegments: vi.fn(),
    listSitePayItems: vi.fn(), addSitePayItem: vi.fn(),
  }
})
vi.mock('../../components/PirUploadModal', async (importOriginal) => ({
  ...(await importOriginal()),
  default: ({ replacing, onUploaded, onClose }) => (
    <div role="dialog" aria-label={replacing ? 'Replace PIR' : 'Upload PIR'}>
      <button type="button" onClick={() => onUploaded({ id: 'pir', pages: [page(1, { pir_page_id: 'new-1' }), page(2, { pir_page_id: 'new-2' })] })}>
        Finish upload
      </button>
      <button type="button" onClick={onClose}>Close</button>
    </div>
  ),
}))

const ADMIN = { ...TEST_USER, role: 'admin' }
const PROPERTY_ID = 'c0000000-0000-4000-8000-000000000001'
const REPORT_URL = '/project/HWS0023/idr/idr-1/swcb/rep-1'
const PIR = { id: 'e0000000-0000-4000-8000-000000000001', property_id: PROPERTY_ID, project_id: 'HWS0023', as_built_signed_at: null }
const page = (number, extra = {}) => ({
  pir_page_id: `page-${number}`, pir_id: PIR.id, page_number: number, image_url: `https://s/p${number}.png`,
  width_px: 1200, height_px: 800, scale_px_per_ft: 15, rotation_deg: 0, ...extra,
})

let property
let pages

beforeEach(() => {
  vi.clearAllMocks()
  api.getPropertyPayItemSummary.mockResolvedValue([])
  property = { id: PROPERTY_ID, project_id: 'HWS0023', kind: 'sidewalk', boro: 'Queens', block: '123', lot: '45', address: '12 Main St',
    display_address: '12 Main St', deleted_at: null }
  pages = [page(1), page(2, { scale_px_per_ft: null }), page(3)]
  api.getProperty.mockImplementation(async () => structuredClone(property))
  api.getPirByProperty.mockResolvedValue(PIR)
  api.listPirPages.mockImplementation(async () => structuredClone(pages))
  api.setPirPageRotation.mockImplementation(async (id, rotation) => ({ ...pages.find(p => p.pir_page_id === id), rotation_deg: rotation }))
  api.setPirPageScale.mockImplementation(async (id, scale) => ({ ...pages.find(p => p.pir_page_id === id), scale_px_per_ft: scale }))
  api.deletePirPages.mockResolvedValue(undefined)
  api.listFlags.mockResolvedValue([])
  api.getContractItems.mockResolvedValue([])
  api.listPirFeatures.mockResolvedValue([])
  api.listPirSegments.mockResolvedValue([])
  api.listPirMatchLines.mockResolvedValue([])
  api.getPageTitleBlock.mockResolvedValue(null) // page 1 has no title block unless a test gives it one
})

function CurrentUrl() {
  const location = useLocation()
  return <div data-testid="url">{location.pathname}{location.search}</div>
}

function renderPage({ user = TEST_USER, search = '' } = {}) {
  vi.spyOn(AuthContext, 'useAuth').mockReturnValue({ user })
  return render(
    <MemoryRouter initialEntries={[`/project/HWS0023/properties/${PROPERTY_ID}/pir${search}`]}>
      <Routes>
        <Route path="/project/:projectId/properties/:propertyId/pir" element={<><PirPage /><CurrentUrl /></>} />
        <Route path="*" element={<CurrentUrl />} />
      </Routes>
    </MemoryRouter>
  )
}

async function renderLoaded(options) {
  renderPage(options)
  await screen.findByRole('heading', { name: /PIR · 12 Main St/ })
}

const pageImage = (number = 1) => screen.getByRole('img', { name: `PIR page ${number}` })
const pageBlock = (number = 1) => screen.getByRole('region', { name: `Page ${number}` })
const pageBox = (number = 1) => within(pageBlock(number)).getByTestId('page-box')

describe('PirPage — loading', () => {
  it('reads the site, its live PIR and its pages, and draws every page under its own header', async () => {
    await renderLoaded()
    expect(api.getProperty).toHaveBeenCalledWith(PROPERTY_ID)
    expect(api.getPirByProperty).toHaveBeenCalledWith(PROPERTY_ID)
    expect(api.listPirPages).toHaveBeenCalledWith(PIR.id)
    expect(screen.getByText('3 pages')).toBeInTheDocument()
    for (const number of [1, 2, 3]) {
      expect(within(screen.getByTestId(`page-header-${number}`)).getByText(`Page ${number} of 3`)).toBeInTheDocument()
      expect(pageImage(number)).toHaveAttribute('src', `https://s/p${number}.png`)
    }
    expect(within(screen.getByTestId('page-header-1')).getByText('Scale: 15 px/ft')).toBeInTheDocument()
    expect(within(screen.getByTestId('page-header-2')).getByText('Scale: not set')).toBeInTheDocument()
  })

  it("shows a non-member's 403 as the load error, with Retry", async () => {
    api.getProperty.mockRejectedValueOnce(Object.assign(new Error('Not a member of this project'), { status: 403 }))
    renderPage()
    expect(await screen.findByText("Couldn't load the PIR: Not a member of this project")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument()
  })

  it('says so when the site has no PIR', async () => {
    api.getPirByProperty.mockResolvedValue(null)
    await renderLoaded()
    expect(screen.getByText(NO_PIR_TEXT)).toBeInTheDocument()
    expect(api.listPirPages).not.toHaveBeenCalled()
  })

  it('goes back to the site, or to the project', async () => {
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Back to Site Queens Block 123 Lot 45' }))
    expect(screen.getByTestId('url')).toHaveTextContent(`/project/HWS0023/properties/${PROPERTY_ID}`)
  })

  it('offers no Back to report without a returnTo', async () => {
    await renderLoaded()
    expect(screen.queryByRole('button', { name: 'Back to report' })).not.toBeInTheDocument()
  })

  it('goes back to the report it was opened from, keeping its own back buttons', async () => {
    await renderLoaded({ search: `?page=2&returnTo=${encodeURIComponent(REPORT_URL)}` })
    expect(screen.getByRole('button', { name: 'Back to Site Queens Block 123 Lot 45' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back to report' }))
    expect(screen.getByTestId('url')).toHaveTextContent(REPORT_URL)
  })

  it('carries returnTo along on Back to Site', async () => {
    await renderLoaded({ search: `?returnTo=${encodeURIComponent(REPORT_URL)}` })
    await userEvent.click(screen.getByRole('button', { name: 'Back to Site Queens Block 123 Lot 45' }))
    expect(screen.getByTestId('url')).toHaveTextContent(
      `/project/HWS0023/properties/${PROPERTY_ID}?returnTo=${encodeURIComponent(REPORT_URL)}`)
  })

  it('ignores a returnTo outside the app', async () => {
    await renderLoaded({ search: `?returnTo=${encodeURIComponent('https://evil.example/project/x')}` })
    expect(screen.queryByRole('button', { name: 'Back to report' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Back to Site Queens Block 123 Lot 45' }))
    expect(screen.getByTestId('url').textContent).toBe(`/project/HWS0023/properties/${PROPERTY_ID}`)
  })

  it("heads a ped ramp's workspace with its intersection, and names it so on Back", async () => {
    const name = 'Atlantic Ave & Court St — NE Quadrant (Facing Court St)'
    property = { ...property, kind: 'ped_ramp', block: null, lot: null, address: null, display_address: name }
    renderPage()
    expect(await screen.findByRole('heading', { name: `PIR · ${name} Signed by DOT` })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `Back to Site ${name}` })).toBeInTheDocument()
  })

  it('offers "Reload pages" when an image fails to load (an expired link), which reads the pages again', async () => {
    await renderLoaded()
    fireEvent.error(pageImage(2))
    expect(screen.getByText(IMAGE_FAILED_TEXT)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reload pages' }))
    expect(await screen.findByRole('img', { name: 'PIR page 1' })).toBeInTheDocument()
    expect(api.listPirPages).toHaveBeenCalledTimes(2)
  })
})

describe('PirPage — scrolling between pages (Slice Y4b)', () => {
  it('opens on page 1 without scrolling', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await renderLoaded()
    expect(pageImage(1)).toBeInTheDocument()
    expect(scrollTo).not.toHaveBeenCalled()
    expect(screen.getByTestId('url').textContent).not.toContain('page=')
  })

  it.each([['?page=3', '?page=3'], ['?page=9', '?page=3'], ['?page=2', '?page=2']])(
    'opens %s scrolled to its page, keeping %s in the URL', async (search, kept) => {
      const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
      await renderLoaded({ search })
      await waitFor(() => expect(scrollTo).toHaveBeenCalled())
      await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent(kept))
    })

  it('scrolls with the ] and [ and number keys, keeping the page in ?page=, but not while a dialog is open', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await renderLoaded()
    await userEvent.keyboard(']')
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('?page=2'))
    await userEvent.keyboard('3')
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('?page=3'))
    await userEvent.keyboard('[[')
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('?page=2'))

    await userEvent.click(screen.getByRole('button', { name: 'Set the scale of page 2' }))
    await userEvent.type(screen.getByLabelText('Scale (px/ft)'), '1')
    expect(screen.getByTestId('url')).toHaveTextContent('?page=2')
  })
})

describe('PirPage — rotation', () => {
  it("turns a page a quarter at a time from its own header, saving each turn on that page, and swaps the box for 90 / 270", async () => {
    await renderLoaded()
    expect(pageBox(1).style.transform).toContain('rotate(0deg)')
    expect(within(pageBlock(1)).getByTestId('rotated-page')).toHaveAttribute('data-width', '1200')

    await userEvent.click(screen.getByRole('button', { name: 'Rotate page 1' }))
    expect(api.setPirPageRotation).toHaveBeenCalledWith('page-1', 90)
    await waitFor(() => expect(pageBox(1).style.transform).toContain('rotate(90deg)'))
    expect(within(pageBlock(1)).getByTestId('rotated-page')).toHaveAttribute('data-width', '800')
    expect(within(pageBlock(1)).getByTestId('rotated-page')).toHaveAttribute('data-height', '1200')
    expect(pageBox(2).style.transform).toContain('rotate(0deg)')
  })

  it('turns page 3 from its header, not page 1', async () => {
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Rotate page 3' }))
    expect(api.setPirPageRotation).toHaveBeenCalledWith('page-3', 90)
    await waitFor(() => expect(pageBox(3).style.transform).toContain('rotate(90deg)'))
    expect(pageBox(1).style.transform).toContain('rotate(0deg)')
  })

  it.each([[90, 180], [180, 270], [270, 0]])('goes from %i to %i', async (from, to) => {
    pages[0].rotation_deg = from
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Rotate page 1' }))
    expect(api.setPirPageRotation).toHaveBeenCalledWith('page-1', to)
  })

  it('says so when the turn is refused, and leaves the page as it was', async () => {
    api.setPirPageRotation.mockRejectedValue(new Error('Page is deleted'))
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Rotate page 1' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't rotate page 1: Page is deleted")
    expect(pageBox(1).style.transform).toContain('rotate(0deg)')
  })
})

describe('PirPage — scale per page', () => {
  it("sets one page's scale from its header only, saying which page it applies to", async () => {
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Set the scale of page 2' }))
    const dialog = screen.getByRole('dialog', { name: 'Page scale' })
    expect(within(dialog).getByText('Applies to page 2.')).toBeInTheDocument()
    await userEvent.type(within(dialog).getByLabelText('Scale (px/ft)'), '22.5')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(api.setPirPageScale).toHaveBeenCalledWith('page-2', 22.5)
    expect(await within(screen.getByTestId('page-header-2')).findByText('Scale: 22.5 px/ft')).toBeInTheDocument()
    expect(screen.getByText('Page 2 scale set to 22.5 px/ft.')).toBeInTheDocument()
    expect(within(screen.getByTestId('page-header-1')).getByText('Scale: 15 px/ft')).toBeInTheDocument()
  })

  it('keeps a refused scale in the dialog', async () => {
    api.setPirPageScale.mockRejectedValue(new Error('scale must be a positive number'))
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Set the scale of page 1' }))
    const dialog = screen.getByRole('dialog', { name: 'Page scale' })
    await userEvent.clear(within(dialog).getByLabelText('Scale (px/ft)'))
    await userEvent.type(within(dialog).getByLabelText('Scale (px/ft)'), '20')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('scale must be a positive number')
  })

  it('prints a scale with up to two decimals', () => {
    expect(scaleText(15)).toBe('15 px/ft')
    expect(scaleText(12.345)).toBe('12.35 px/ft')
    expect(scaleText(null)).toBe('not set')
  })
})

describe('PirPage — upload, replace and remove', () => {
  it('prompts an upload when the PIR has no pages, then lands on page 1 of the new count', async () => {
    pages = []
    await renderLoaded({ search: '?page=3' })
    expect(screen.getByText(UPLOAD_PROMPT)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Upload PIR' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Upload PIR' })).getByRole('button', { name: 'Finish upload' }))
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument()
    expect(screen.getByTestId('url')).toHaveTextContent('?page=1')
    expect(screen.getByText('PIR uploaded: 2 pages.')).toBeInTheDocument()
  })

  it('replaces the pages through the same dialog, titled for a replacement', async () => {
    await renderLoaded({ search: '?page=3' })
    await userEvent.click(screen.getByRole('button', { name: 'Replace PIR' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Replace PIR' })).getByRole('button', { name: 'Finish upload' }))
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument()
    expect(screen.getByText('PIR replaced: 2 pages.')).toBeInTheDocument()
  })

  it('removes the pages once confirmed', async () => {
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Remove pages' }))
    const dialog = screen.getByRole('dialog', { name: "Remove the PIR's pages?" })
    expect(dialog).toHaveTextContent('All 3 pages and the flags drawn on them are deleted.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove' }))
    expect(api.deletePirPages).toHaveBeenCalledWith(PIR.id)
    expect(await screen.findByText(UPLOAD_PROMPT)).toBeInTheDocument()
    expect(screen.getByText('PIR pages removed.')).toBeInTheDocument()
  })
})

describe('PirPage — read-only', () => {
  it('gives a demo user the pages and navigation, with the note and every change disabled', async () => {
    await renderLoaded({ user: DEMO_USER })
    expect(screen.getByText(PIR_DEMO_NOTE)).toBeInTheDocument()
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    for (const name of ['Rotate page 1', 'Set the scale of page 1', 'Replace PIR', 'Remove pages', 'Rectangle', 'Shapes']) {
      expect(screen.getByRole('button', { name })).toBeDisabled()
    }
    for (const button of screen.getAllByRole('button', { name: /Calibrate/ })) expect(button).toBeDisabled()
    await userEvent.keyboard(']')
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('?page=2'))
  })

  it('gives a demo user no upload when there are no pages', async () => {
    pages = []
    await renderLoaded({ user: DEMO_USER })
    expect(screen.getByText(NO_PAGES_READ_ONLY)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Upload PIR' })).not.toBeInTheDocument()
  })

  it("keeps a deleted site's pages from a member, but not from an admin", async () => {
    property.deleted_at = '2026-10-02T09:00:00'
    await renderLoaded()
    expect(screen.getByRole('button', { name: 'Rotate page 1' })).toBeDisabled()
  })

  it('lets an admin change a deleted site\'s pages', async () => {
    property.deleted_at = '2026-10-02T09:00:00'
    await renderLoaded({ user: ADMIN })
    expect(screen.getByRole('button', { name: 'Rotate page 1' })).toBeEnabled()
  })
})

describe('PirPage — the sketch workspace', () => {
  it("scrolls from the flags list to a flag's page, in the URL, and selects it there", async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    api.listFlags.mockResolvedValue([{
      id: 'f9', pir_id: PIR.id, pir_page_id: 'page-3', display_order: 7, shape: 'rectangle', dimensions: { L: 5, W: 5 },
      sketch_x: 100, sketch_y: 100, rotation: 0, surveyed_mark: 'number_only', surveyed_is_assessable: true,
      surveyed_non_assessable_reason: null, surveyed_thickness: '4in', added_in_field: false, pay_item_id: null,
      computed_quantity: 25, reported_quantity: null, quantity_delta_reason: null,
    }])
    await renderLoaded()
    const list = await screen.findByRole('region', { name: 'All flags' })
    await userEvent.click(within(list).getAllByRole('row')[1])
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('?page=3'))
    expect(screen.getByRole('button', { name: 'Flag #7' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('complementary', { name: 'Flag #7' })).toBeInTheDocument()
  })

  const FLAG_ON_3 = {
    id: 'f9', pir_id: PIR.id, project_id: 'HWS0023', pir_page_id: 'page-3', display_order: 7, shape: 'rectangle',
    dimensions: { L: 5, W: 5 }, sketch_x: 100, sketch_y: 100, rotation: 0, surveyed_mark: 'number_only',
    surveyed_is_assessable: true, surveyed_non_assessable_reason: null, surveyed_thickness: '4in', added_in_field: false,
    pay_item_id: null, computed_quantity: 25, reported_quantity: null, quantity_delta_reason: null,
  }

  it("opens on the page and flag the URL names (the IDR page's View in sketch)", async () => {
    api.listFlags.mockResolvedValue([FLAG_ON_3])
    await renderLoaded({ search: '?page=3&flag=f9' })
    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument()
    expect(await screen.findByRole('complementary', { name: 'Flag #7' })).toBeInTheDocument()
  })

  it("opens the IDR that claimed a flag from its badge", async () => {
    api.listFlags.mockResolvedValue([{ ...FLAG_ON_3, claimed_by_idr_id: 'idr-9', claimed_by_idr_number: '042' }])
    await renderLoaded({ search: '?page=3' })
    await userEvent.click(await screen.findByRole('link', { name: /Open IDR 042/ }))
    expect(screen.getByTestId('url')).toHaveTextContent('/project/HWS0023/idr/idr-9')
  })

  it('keeps the shape tools off while no page has a scale', async () => {
    pages = pages.map(found => ({ ...found, scale_px_per_ft: null }))
    await renderLoaded()
    expect(screen.getByRole('button', { name: 'Rectangle' })).toBeDisabled()
  })
})

// ---------------------------------------------------------------------------
// The title block (R1h.2)
// ---------------------------------------------------------------------------

describe('PirPage — title block', () => {
  const banner = () => screen.getByLabelText('Title block')
  const editButton = () => screen.getByRole('button', { name: 'Edit title block' })
  const editor = () => screen.getByRole('dialog', { name: 'Title block — Page 1' })

  it("shows page 1's title block and the PIR's bearing in one line", async () => {
    api.getPirByProperty.mockResolvedValue({ ...PIR, north_bearing: 'NE' })
    api.getPageTitleBlock.mockResolvedValue({ pir_page_id: 'page-1', contract_no: 'HWS0023', date_constructed: '2026-10-05' })
    await renderLoaded()
    expect(await screen.findByText('Contract: HWS0023 · Constructed: 2026-10-05 · ↑ NE')).toBeInTheDocument()
    expect(api.getPageTitleBlock).toHaveBeenCalledWith('page-1')
  })

  it('reads dashes for what is not set', async () => {
    await renderLoaded()
    expect(banner()).toHaveTextContent('Contract: — · Constructed: — · ↑ —')
    expect(screen.getByLabelText('Streets')).toHaveTextContent('Streets: — / — / —')
  })

  it('shows the streets left, frontage, right, a long one cut short', async () => {
    api.getPageTitleBlock.mockResolvedValue({ pir_page_id: 'page-1', cross_street_left: '139 AVENUE',
      frontage_street: 'A VERY LONG BOULEVARD NAME INDEED', cross_street_right: '138 AVENUE' })
    await renderLoaded()
    expect(screen.getByLabelText('Streets')).toHaveTextContent('Streets: 139 AVENUE / A VERY LONG BOULEVA… / 138 AVENUE')
  })

  it('shows saved streets in the banner', async () => {
    api.updatePirTitleBlock.mockResolvedValue({ pir_id: PIR.id, contract_no: null, date_notice_issued: null,
      date_excavated: null, date_constructed: null, north_bearing: null, cross_street_left: null,
      cross_street_right: null, frontage_street: 'MAIN ST', tax_map_width_ft: null, cc_curb_to_curb_ft: null })
    await renderLoaded()
    await userEvent.click(editButton())
    await userEvent.type(within(editor()).getByLabelText(/Frontage street/), 'MAIN ST')
    await userEvent.click(within(editor()).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByLabelText('Streets')).toHaveTextContent('Streets: — / MAIN ST / —')
  })

  it('opens the editor seeded with the current values, and a save shows in the banner', async () => {
    api.getPageTitleBlock.mockResolvedValue({ pir_page_id: 'page-1', contract_no: 'HWS2014Q' })
    api.updatePirTitleBlock.mockResolvedValue({ pir_id: PIR.id, contract_no: 'HWS0023', date_notice_issued: null,
      date_excavated: null, date_constructed: '2026-10-05', north_bearing: 'NE' })
    await renderLoaded()
    await userEvent.click(editButton())
    expect(within(editor()).getByLabelText('Contract No.')).toHaveValue('HWS2014Q')
    await userEvent.clear(within(editor()).getByLabelText('Contract No.'))
    await userEvent.type(within(editor()).getByLabelText('Contract No.'), 'HWS0023')
    fireEvent.change(within(editor()).getByLabelText('Date Constructed'), { target: { value: '2026-10-05' } })
    await userEvent.selectOptions(within(editor()).getByLabelText('North Bearing'), 'NE')
    await userEvent.click(within(editor()).getByRole('button', { name: 'Save' }))
    expect(api.updatePirTitleBlock).toHaveBeenCalledWith(PIR.id,
      { contract_no: 'HWS0023', date_constructed: '2026-10-05', north_bearing: 'NE' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(banner()).toHaveTextContent('Contract: HWS0023 · Constructed: 2026-10-05 · ↑ NE')
    expect(await screen.findByText('Title block saved')).toBeInTheDocument()
  })

  it('opens read-only for a demo user, with no Save', async () => {
    await renderLoaded({ user: DEMO_USER })
    await userEvent.click(editButton())
    expect(within(editor()).getByLabelText('Contract No.')).toBeDisabled()
    expect(within(editor()).queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it("tells a member of a deleted site why they can't edit, not that this is demo mode", async () => {
    property.deleted_at = '2026-10-02T09:00:00'
    await renderLoaded()
    await userEvent.click(editButton())
    expect(within(editor()).getByText(DELETED_TITLE)).toBeInTheDocument()
    expect(within(editor()).queryByText(DEMO_TITLE)).not.toBeInTheDocument()
  })

  it('says Nothing changed when what was typed is what was saved', async () => {
    const block = { pir_page_id: 'page-1', contract_no: 'HWS0023', tax_map_width_ft: 40, tax_map_source: 'mappluto_26v2',
      tax_map_fetched_at: '2026-10-27T14:00:00Z' }
    api.getPageTitleBlock.mockResolvedValue(block)
    api.updatePirTitleBlock.mockResolvedValue({ ...block, pir_id: PIR.id, north_bearing: null })
    await renderLoaded()
    await userEvent.click(editButton())
    expect(within(editor()).getByText('Tax map width, current source: MapPLUTO 26v2 · fetched 2026-10-27')).toBeInTheDocument()
    expect(within(editor()).getByText(PAGE_1_NOTE)).toBeInTheDocument() // the PIR has several pages
    await userEvent.type(within(editor()).getByLabelText(/Tax map width/), '.0')
    await userEvent.click(within(editor()).getByRole('button', { name: 'Save' }))
    expect(api.updatePirTitleBlock).toHaveBeenCalledWith(PIR.id, { tax_map_width_ft: '40.0' })
    expect(await screen.findByText('Nothing changed')).toBeInTheDocument()
    expect(screen.queryByText('Title block saved')).not.toBeInTheDocument()
  })

  it('closes and says so when the PIR is gone (404)', async () => {
    api.updatePirTitleBlock.mockRejectedValue(Object.assign(new Error('PIR not found'), { status: 404 }))
    await renderLoaded()
    await userEvent.click(editButton())
    await userEvent.selectOptions(within(editor()).getByLabelText('North Bearing'), 'N')
    await userEvent.click(within(editor()).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('alert')).toHaveTextContent('PIR not found')
  })

  it('has no title block line without pages', async () => {
    pages = []
    await renderLoaded()
    expect(screen.queryByRole('button', { name: 'Edit title block' })).not.toBeInTheDocument()
    expect(api.getPageTitleBlock).not.toHaveBeenCalled()
  })

  it("says so when the title block can't be read, and the page still works", async () => {
    api.getPageTitleBlock.mockRejectedValue(new Error('Network down'))
    await renderLoaded()
    expect(banner()).toHaveTextContent('Title block not loaded: Network down')
    expect(editButton()).toBeDisabled()
  })
})

describe('PirPage — Pay Items Reported', () => {
  const SUMMARY = [{
    contract_item_id: 'ci-1', pay_item_ref: '4.13 AAS', budget_code: 'HW-200(S)', description: '4in sidewalk', unit: 'SF',
    total: 140, idrs: [
      { idr_id: 'idr-2', idr_number: null, report_date: '2026-10-21', status: 'draft', inspector: 'Jane Doe', quantity: 40 },
      { idr_id: 'idr-1', idr_number: 'IDR-001', report_date: '2026-10-19', status: 'approved', inspector: 'Genghis Khan', quantity: 100 },
    ],
  }]

  it('lists each pay item with its total and expands to each IDR, newest first', async () => {
    api.getPropertyPayItemSummary.mockResolvedValue(SUMMARY)
    const user = userEvent.setup()
    renderPage()
    const section = await screen.findByRole('region', { name: 'Pay Items Reported' })
    expect(await within(section).findByText('140 SF')).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: '2 IDRs' }))
    const items = within(screen.getByRole('list', { name: 'IDRs reporting 4.13 AAS' })).getAllByRole('listitem')
    expect(items.map(item => item.textContent)).toEqual([
      'Draft · 10/21/26 · 40 SF · Jane Doe(in progress)',
      'IDR-001 · 10/19/26 · 100 SF · Genghis Khan',
    ])
    expect(within(items[1]).getByRole('link', { name: 'IDR-001' })).toHaveAttribute('href', '/project/HWS0023/idr/idr-1')
    expect(api.getPropertyPayItemSummary).toHaveBeenCalledWith(PROPERTY_ID)
  })

  it('counts the IDRs behind each pay item, one IDR in the singular, and folds them away again', async () => {
    const one = { ...SUMMARY[0], contract_item_id: 'ci-2', pay_item_ref: '4.08 AA', total: 40, idrs: [SUMMARY[0].idrs[0]] }
    const three = { ...SUMMARY[0], idrs: [...SUMMARY[0].idrs, { ...SUMMARY[0].idrs[1], idr_id: 'idr-0' }] }
    api.getPropertyPayItemSummary.mockResolvedValue([three, one])
    const user = userEvent.setup()
    renderPage()
    const section = await screen.findByRole('region', { name: 'Pay Items Reported' })
    const button = await within(section).findByRole('button', { name: '3 IDRs' })
    expect(within(section).getByRole('button', { name: '1 IDR' })).toHaveAttribute('aria-expanded', 'false')
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(within(screen.getByRole('list', { name: 'IDRs reporting 4.13 AAS' })).getAllByRole('listitem')).toHaveLength(3)
    await user.click(within(section).getByRole('button', { name: 'Hide IDRs' }))
    expect(screen.queryByRole('list', { name: 'IDRs reporting 4.13 AAS' })).not.toBeInTheDocument()
  })

  it('says when no IDR has reported pay items here', async () => {
    renderPage()
    expect(await screen.findByText('No IDR has reported pay items here yet.')).toBeInTheDocument()
  })
})

describe("PirPage — the site's pay items for an IDR (W3)", () => {
  const CONTEXT = '?returnTo=%2Fproject%2FHWS0023%2Fidr%2Fidr-1%2Fswcb%2Frep-1&idrId=idr-1&reportId=rep-1'

  beforeEach(() => {
    api.getIdr.mockResolvedValue({ idr_id: 'idr-1', status: 'draft', idr_number: 'IDR-005', reporter_uuid: TEST_USER.uuid,
      deleted_at: null })
    api.listReportSites.mockResolvedValue([{ id: 'site-1', property_id: PROPERTY_ID, display_address: '12 Main St' }])
    api.getIdrFlags.mockResolvedValue({ flags: [] })
    api.getIdrSegments.mockResolvedValue({ segments: [] })
    api.listSitePayItems.mockResolvedValue({ rows: [], audit: [] })
    api.getContractItems.mockResolvedValue([{ contract_item_id: 'ci-1', item_no: '4.13 AAS', budget_code: 'HW-200(S)',
      description: '4in sidewalk' }])
    api.addSitePayItem.mockResolvedValue({ id: 'spi-1', quantity: 12, note: null, pay_item_ref: '4.13 AAS',
      budget_code: 'HW-200(S)', description: '4in sidewalk', unit: 'SF' })
  })

  const OTHERS = [
    { contract_item_id: 'ci-1', pay_item_ref: '4.13 AAS', budget_code: 'HW-200(S)', description: '4in sidewalk', unit: 'SF',
      total: 140, idrs: [
        { idr_id: 'idr-1', idr_number: 'IDR-005', report_date: '2026-10-21', status: 'draft', inspector: 'Jane Doe', quantity: 40 },
        { idr_id: 'idr-0', idr_number: 'IDR-001', report_date: '2026-10-16', status: 'approved', inspector: 'Genghis Khan', quantity: 100 },
      ] },
    { contract_item_id: 'ci-2', pay_item_ref: '6.70 AB', budget_code: 'HW-200(S)', description: 'MTP', unit: 'EA',
      total: 1, idrs: [
        { idr_id: 'idr-1', idr_number: 'IDR-005', report_date: '2026-10-21', status: 'draft', inspector: 'Jane Doe', quantity: 1 },
      ] },
  ]

  it('shows them, then the other IDRs folded as a footer, read again after an add', async () => {
    api.getPropertyPayItemSummary.mockResolvedValue(OTHERS)
    const user = userEvent.setup()
    renderPage({ search: CONTEXT })
    const section = await screen.findByRole('region', { name: 'Pay items for this site' })
    const footer = await screen.findByRole('region', { name: 'Previously reported in other IDRs' })
    expect(section.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Pay Items Reported' })).not.toBeInTheDocument()
    const toggle = within(footer).getByRole('button', { name: 'Previously reported in other IDRs' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(within(footer).queryByRole('table')).not.toBeInTheDocument()
    await user.click(toggle)
    // Only IDR-001's entry: the item this IDR alone reports is gone, the other's total is IDR-001's
    const rows = within(within(footer).getByRole('table')).getAllByRole('row').slice(1)
    expect(rows.map(row => row.textContent)).toEqual(['4.13 AAS (HW-200(S))4in sidewalk100 SF1 IDR'])
    expect(api.getPropertyPayItemSummary).toHaveBeenCalledTimes(1)
    await user.selectOptions(await within(section).findByLabelText('Pay item'), 'ci-1')
    await user.type(within(section).getByLabelText('Quantity'), '12')
    await user.click(within(section).getByRole('button', { name: '+ Add pay item' }))
    await waitFor(() => expect(api.getPropertyPayItemSummary).toHaveBeenCalledTimes(2))
  })

  it('leaves the footer out when no other IDR reports here', async () => {
    api.getPropertyPayItemSummary.mockResolvedValue([OTHERS[1]])
    renderPage({ search: CONTEXT })
    await screen.findByRole('region', { name: 'Pay items for this site' })
    await waitFor(() => expect(api.getPropertyPayItemSummary).toHaveBeenCalled())
    expect(screen.queryByRole('region', { name: 'Previously reported in other IDRs' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Pay Items Reported' })).not.toBeInTheDocument()
  })

  it('shows them on a site with no PIR yet', async () => {
    api.getPirByProperty.mockResolvedValue(null)
    renderPage({ search: CONTEXT })
    expect(await screen.findByText(NO_PIR_TEXT)).toBeInTheDocument()
    const section = await screen.findByRole('region', { name: 'Pay items for this site' })
    expect(await within(section).findByRole('button', { name: '+ Add pay item' })).toBeInTheDocument()
  })

  it('stays hidden without the IDR context', async () => {
    await renderLoaded()
    expect(screen.queryByRole('region', { name: 'Pay items for this site' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Previously reported in other IDRs' })).not.toBeInTheDocument()
    expect(api.getIdr).not.toHaveBeenCalled()
  })
})

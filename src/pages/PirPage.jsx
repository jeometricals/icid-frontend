/**
 * A site's PIR workspace (route params :projectId and :propertyId), at /project/:projectId/properties/:propertyId/pir,
 * for anyone on the project: the PIR's scanned pages in one scroll (Slice Y4b; SketchWorkspace: the sticky shape
 * toolbar, each page under its own header bar with its flags drawn over it, the selected flag's sticky panel, and every
 * flag listed below). The page in view is in the URL (?page=, replaced rather than pushed), and opening it there scrolls
 * to that page; the [ and ] and 1-9 keys scroll between pages. A writer (a member who isn't a demo user; while the site
 * is deleted only an admin) can use each page's Rotate (a quarter turn clockwise, saved on that page) and Set scale,
 * Replace PIR (a new upload replaces every page) and Remove pages, and draw; for a reader they are there but disabled. With no pages the card prompts an upload. The
 * heading names the site by its display_address (a ped ramp's intersection), Back by siteName. The backend refuses
 * anyone not on the project (403), which shows as the load error.
 * ?flag=<id> selects that flag to start (sketchLink in lib/idrFlags.js), and a flag's "IDR #042" badge opens
 * the IDR that claimed it. Under the heading, the title block the Construction Report prints, in one line ("Contract:
 * HWS0023 · Constructed: 2026-10-05 · ↑ NE", from page 1's title block and the PIR), with "Edit title block"
 * (TitleBlockEditor; read-only for anyone who can't write here). Opened with `?returnTo=` (an IDR report page;
 * lib/returnTo.js), it also offers Back to report (BackToReportButton), and Back to Site carries it along.
 * Under the sketch area, opened with `?idrId=&reportId=` (an imported site's link, lib/idrSiteContext.js), the site's pay
 * items for that IDR (SitePayItemsPanel, Slice W3), shown with or without a PIR, and under it, folded, what other IDRs
 * reported here (Slice X); without that context, its Pay Items Reported once it has a PIR (PayItemsReportedSection,
 * Slice V5). Either is read again after a change above.
 */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Trash2, Upload } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useProjectRoles } from '../contexts/ProjectRolesContext'
import {
  deletePirPages, getPageTitleBlock, getPirByProperty, getProperty, listPirPages, nextRotation, setPirPageRotation,
} from '../services/api'
import { isAdmin } from '../lib/reviewRoles'
import { PIR_DEMO_NOTE, scaleText } from '../lib/pirs'
import { siteName } from '../lib/properties'
import { readReturnTo, withReturnTo } from '../lib/returnTo'
import BackToReportButton from '../components/BackToReportButton'
import ConfirmDialog from '../components/ConfirmDialog'
import GoToProjectButton from '../components/GoToProjectButton'
import PageScaleModal from '../components/PageScaleModal'
import PirStatusBadge from '../components/PirStatusBadge'
import PirUploadModal, { UPLOAD_PROMPT } from '../components/PirUploadModal'
import StatusBadge from '../components/StatusBadge'
import Toast from '../components/Toast'
import PayItemsReportedSection from '../components/PayItemsReportedSection'
import SitePayItemsPanel from '../components/SitePayItemsPanel'
import { readIdrContext } from '../lib/idrSiteContext'
import TitleBlockEditor, { DELETED_TITLE, DEMO_TITLE, FIELDS as TITLE_BLOCK_FIELDS } from '../components/TitleBlockEditor'
import SketchWorkspace from '../components/sketch/SketchWorkspace'

export const NO_PIR_TEXT = 'This site has no PIR yet. Add one on the site page first.'
export const NO_PAGES_READ_ONLY = 'No PIR pages uploaded yet.'
export const IMAGE_FAILED_TEXT = "The page didn't load; its link may have expired."

// "15 px/ft", "12.35 px/ft"; "not set" for a page without a scale
export { scaleText }

// The title block the Construction Report prints: page 1's title block (null when it has none) and the PIR's bearing
const titleBlockOf = (pir, annotation) => ({
  contract_no: annotation?.contract_no ?? null,
  date_notice_issued: annotation?.date_notice_issued ?? null,
  date_excavated: annotation?.date_excavated ?? null,
  date_constructed: annotation?.date_constructed ?? null,
  north_bearing: pir?.north_bearing ?? null,
  cross_street_left: annotation?.cross_street_left ?? null,
  cross_street_right: annotation?.cross_street_right ?? null,
  frontage_street: annotation?.frontage_street ?? null,
  tax_map_width_ft: annotation?.tax_map_width_ft ?? null,
  tax_map_source: annotation?.tax_map_source ?? null,
  tax_map_fetched_at: annotation?.tax_map_fetched_at ?? null,
  cc_curb_to_curb_ft: annotation?.cc_curb_to_curb_ft ?? null,
})

// "Contract: HWS0023 · Constructed: 2026-10-05 · ↑ NE", a dash for what isn't set
export const titleBlockLine = (block) =>
  `Contract: ${block.contract_no || '—'} · Constructed: ${block.date_constructed || '—'} · ↑ ${block.north_bearing || '—'}`

// A street for the banner: cut to 20 characters, a dash when not set
const streetText = (street) => (!street ? '—' : street.length > 20 ? `${street.slice(0, 19)}…` : street)

// "Streets: 139 AVENUE / 227 STREET / 138 AVENUE": left, frontage, right, as the sketch has them
export const streetsLine = (block) =>
  `Streets: ${[block.cross_street_left, block.frontage_street, block.cross_street_right].map(streetText).join(' / ')}`

// "3 pages", "1 page"
const pagesText = (count) => `${count} ${count === 1 ? 'page' : 'pages'}`

export default function PirPage() {
  const { projectId, propertyId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const idrContext = readIdrContext(searchParams)
  const { user } = useAuth()
  const { rolesByProject } = useProjectRoles()
  const admin = isAdmin(user)

  const [property, setProperty] = useState(null)
  const [pir, setPir] = useState(null)
  const [pages, setPages] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [payItemsChanged, setPayItemsChanged] = useState(0) // bumped when the site's pay items for an IDR change
  const [attempt, setAttempt] = useState(0) // bump to retry

  const [titleBlock, setTitleBlock] = useState(null) // what the Construction Report prints; null until read
  const [titleBlockError, setTitleBlockError] = useState(null)
  const [dialog, setDialog] = useState(null) // 'upload', 'scale', 'remove' or 'title-block'
  const [scalePage, setScalePage] = useState(null) // the page Set scale was opened for
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState(null) // a failed rotate or remove
  const [imageFailed, setImageFailed] = useState(false)
  const [toast, setToast] = useState(null)

  useEffect(() => {
    let ignore = false
    setLoading(true)
    setLoadError(null)
    Promise.all([getProperty(propertyId), getPirByProperty(propertyId)])
      .then(async ([foundProperty, foundPir]) => {
        const foundPages = foundPir ? await listPirPages(foundPir.id) : []
        // Page 1's title block; a failure here is the banner's, not the page's
        const firstPage = foundPages.find(found => found.page_number === 1)
        let annotation = null
        let blockError = null
        if (firstPage) {
          try {
            annotation = await getPageTitleBlock(firstPage.pir_page_id)
          } catch (err) {
            blockError = err.message
          }
        }
        if (ignore) return
        setProperty(foundProperty)
        setPir(foundPir)
        setPages(foundPages)
        // Without what is stored, there is nothing to edit against
        setTitleBlock(firstPage && !blockError ? titleBlockOf(foundPir, annotation) : null)
        setTitleBlockError(blockError)
        setImageFailed(false)
      })
      .catch(err => { if (!ignore) setLoadError(err.message) })
      .finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [propertyId, attempt])

  // The page asked for (?page=, within 1..N, else the first): the workspace opens scrolled to it
  const count = pages.length
  const asked = Number.parseInt(searchParams.get('page') ?? '1', 10)
  const pageNumber = count === 0 ? 0 : Math.min(Math.max(Number.isNaN(asked) ? 1 : asked, 1), count)

  // The page in view, into the URL (replaced, not pushed)
  const goTo = useCallback((number) => {
    setSearchParams(prev => {
      if (prev.get('page') === String(number)) return prev
      const next = new URLSearchParams(prev)
      next.set('page', String(number))
      return next
    }, { replace: true })
  }, [setSearchParams])

  const replacePage = (saved) => setPages(current => current.map(found => (found.pir_page_id === saved.pir_page_id ? saved : found)))

  const rotate = async (page) => {
    setBusy(true)
    setActionError(null)
    try {
      replacePage(await setPirPageRotation(page.pir_page_id, nextRotation(page.rotation_deg)))
    } catch (err) {
      setActionError(`Couldn't rotate page ${page.page_number}: ${err.message}`)
    }
    setBusy(false)
  }

  const removePages = async () => {
    setBusy(true)
    setActionError(null)
    try {
      await deletePirPages(pir.id)
    } catch (err) {
      setActionError(err.message)
      setBusy(false)
      return
    }
    setBusy(false)
    setPages([])
    setDialog(null)
    setToast('PIR pages removed.')
  }

  const uploaded = (saved) => {
    const replacing = count > 0
    setPages(saved.pages ?? [])
    setDialog(null)
    setImageFailed(false)
    goTo(1)
    window.scrollTo(0, 0)
    setToast(`PIR ${replacing ? 'replaced' : 'uploaded'}: ${pagesText(saved.pages?.length ?? 0)}.`)
  }

  const header = (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-2 mb-6">
      <button
        onClick={() => navigate(withReturnTo(`/project/${projectId}/properties/${propertyId}`, readReturnTo(searchParams)))}
        className="flex items-center space-x-2 text-construction-700 hover:text-construction-800"
      >
        <ArrowLeft className="h-5 w-5" />
        <span className="font-medium">Back to Site{property ? ` ${siteName(property)}` : ''}</span>
      </button>
      <GoToProjectButton onClick={() => navigate(`/project/${projectId}`)} />
      <BackToReportButton />
    </div>
  )

  const shell = (children) => (
    <div className="flex-1 bg-gray-50">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {header}
        {children}
      </main>
    </div>
  )

  if (loading && !property) {
    return (
      <div className="flex-1 bg-gray-50 flex justify-center py-12">
        <div role="status" className="animate-spin rounded-full h-12 w-12 border-b-2 border-construction-600"></div>
      </div>
    )
  }

  if (loadError) {
    return shell(
      <div className="bg-white rounded-lg shadow-sm p-6 text-center">
        <p className="text-red-600 mb-4">Couldn't load the PIR: {loadError}</p>
        <button onClick={() => setAttempt(a => a + 1)} className="btn-primary">Retry</button>
      </div>
    )
  }

  const deleted = Boolean(property.deleted_at)
  // A demo user only reads; a deleted site is the admin's (the backend refuses anyone else with 400)
  const writer = !user?.is_demo && (!deleted || admin)
  // The sidewalk strip changes what homeowners are assessed: an OE or RE on the project, or an admin (Slice Y1.5)
  const projectRoles = rolesByProject?.[projectId] ?? []
  const stripWriter = writer && (admin || projectRoles.includes('oe') || projectRoles.includes('re'))

  return shell(
    <>
      <h2 className="text-2xl font-bold text-gray-900 mb-6 inline-flex flex-wrap items-center gap-3">
        <span className={deleted ? 'line-through text-gray-400' : ''}>PIR · {property.display_address}</span>
        <PirStatusBadge pir={pir} />
        {deleted && <StatusBadge status="deleted" />}
      </h2>

      {user?.is_demo && <p className="text-sm text-gray-600 mb-4">{PIR_DEMO_NOTE}</p>}

      {pir && pages.some(found => found.page_number === 1) && (
        <div className="flex flex-wrap items-center gap-3 mb-4 text-sm">
          <span aria-label="Title block" className="text-gray-700 tabular-nums">
            {titleBlockError ? `Title block not loaded: ${titleBlockError}` : titleBlock && titleBlockLine(titleBlock)}
          </span>
          {titleBlock && !titleBlockError && (
            <span aria-label="Streets" className="text-gray-700">{streetsLine(titleBlock)}</span>
          )}
          <button type="button" onClick={() => setDialog('title-block')} disabled={!titleBlock}
            className="btn-secondary text-sm">
            Edit title block
          </button>
        </div>
      )}

      {!pir ? (
        <section className="bg-white rounded-lg shadow-sm p-6">
          <p className="text-gray-600">{NO_PIR_TEXT}</p>
        </section>
      ) : count === 0 ? (
        <section aria-label="PIR pages" className="bg-white rounded-lg shadow-sm p-6">
          {writer ? (
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
              <p className="text-gray-700 mb-4">{UPLOAD_PROMPT}</p>
              <button type="button" onClick={() => setDialog('upload')} className="btn-primary inline-flex items-center space-x-2">
                <Upload className="h-4 w-4" />
                <span>Upload PIR</span>
              </button>
            </div>
          ) : (
            <p className="text-gray-600">{NO_PAGES_READ_ONLY}</p>
          )}
        </section>
      ) : (
        <section aria-label="PIR pages" className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <span className="text-sm font-medium text-gray-900" title="[ and ] or 1-9 scroll between pages">
              {pagesText(count)}
            </span>
            <div className="flex flex-wrap gap-2" title={writer ? undefined : 'Read-only'}>
              <button type="button" onClick={() => setDialog('upload')} disabled={busy || !writer} className="btn-secondary inline-flex items-center space-x-2">
                <Upload className="h-4 w-4" />
                <span>Replace PIR</span>
              </button>
              <button
                type="button"
                onClick={() => { setActionError(null); setDialog('remove') }}
                disabled={busy || !writer}
                className="btn-secondary inline-flex items-center space-x-2 text-red-600 hover:text-red-700"
              >
                <Trash2 className="h-4 w-4" />
                <span>Remove pages</span>
              </button>
            </div>
          </div>

          {actionError && !dialog && <p role="alert" className="text-sm text-red-600 mb-4">{actionError}</p>}

          {imageFailed ? (
            <div className="text-center py-8">
              <p className="text-gray-700 mb-4">{IMAGE_FAILED_TEXT}</p>
              <button type="button" onClick={() => setAttempt(a => a + 1)} className="btn-primary">Reload pages</button>
            </div>
          ) : (
            <SketchWorkspace
              key={pages.map(found => found.pir_page_id).join()}
              pir={pir}
              pages={pages}
              writer={writer}
              stripWriter={stripWriter}
              bundleWriter={stripWriter}
              userId={user?.uuid ?? null}
              defaultMode={stripWriter ? 'office' : 'field'}
              onPageSaved={(saved) => {
                replacePage(saved)
                setToast(`Page ${saved.page_number} scale set to ${scaleText(saved.scale_px_per_ft)}.`)
              }}
              onRotate={rotate}
              onSetScale={(page) => { setScalePage(page); setDialog('scale') }}
              pageBusy={busy}
              onImageError={() => setImageFailed(true)}
              initialFlagId={searchParams.get('flag')}
              initialPageNumber={pageNumber}
              onPageVisible={goTo}
              onOpenIdr={(flag) => navigate(`/project/${flag.project_id}/idr/${flag.claimed_by_idr_id}`)}
            />
          )}
        </section>
      )}

      {/* Opened from an IDR report (?idrId=&reportId=): the site's pay items for it, a PIR or not */}
      <SitePayItemsPanel projectId={projectId} propertyId={propertyId} onChanged={() => setPayItemsChanged(n => n + 1)} />

      {/* In an IDR's context, the other IDRs' entries as a folded footer (a PIR or not); otherwise Pay Items Reported */}
      {idrContext ? (
        <PayItemsReportedSection projectId={projectId} propertyId={propertyId} refreshKey={payItemsChanged}
          otherThanIdrId={idrContext.idrId} />
      ) : pir && <PayItemsReportedSection projectId={projectId} propertyId={propertyId} refreshKey={payItemsChanged} />}

      {dialog === 'upload' && (
        <PirUploadModal pirId={pir.id} replacing={count > 0} onUploaded={uploaded} onClose={() => setDialog(null)} />
      )}

      {dialog === 'title-block' && titleBlock && (
        <TitleBlockEditor
          pirId={pir.id}
          titleBlock={titleBlock}
          pageCount={count}
          canEdit={writer}
          readOnlyNote={user?.is_demo ? DEMO_TITLE : DELETED_TITLE}
          onSaved={(saved) => {
            const next = titleBlockOf({ north_bearing: saved.north_bearing }, saved)
            const changed = TITLE_BLOCK_FIELDS.some(field => next[field] !== titleBlock[field])
            setTitleBlock(next)
            setPir(current => ({ ...current, north_bearing: saved.north_bearing }))
            setDialog(null)
            // "40.0" typed over 40 is sent, but is the same width: the backend writes nothing
            setToast(changed ? 'Title block saved' : 'Nothing changed')
          }}
          onGone={(message) => {
            setDialog(null)
            setActionError(message)
          }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog === 'scale' && scalePage && (
        <PageScaleModal
          page={scalePage}
          onSaved={(saved) => {
            replacePage(saved)
            setDialog(null)
            setToast(`Page ${saved.page_number} scale set to ${scaleText(saved.scale_px_per_ft)}.`)
          }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog === 'remove' && (
        <ConfirmDialog
          title="Remove the PIR's pages?"
          message={`All ${pagesText(count)} and the flags drawn on them are deleted.`}
          confirmLabel="Remove"
          cancelLabel="Cancel"
          confirmClassName="btn-danger"
          onConfirm={removePages}
          onCancel={() => setDialog(null)}
          busy={busy}
          error={actionError}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}

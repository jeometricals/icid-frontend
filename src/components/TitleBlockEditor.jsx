import { useState } from 'react'
import Modal from './Modal'
import { updatePirTitleBlock } from '../services/api'
import { taxMapSourceLabel, taxMapWhen } from '../lib/taxMap'

export const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
export const FIELDS = ['contract_no', 'date_notice_issued', 'date_excavated', 'date_constructed', 'north_bearing',
  'cross_street_left', 'cross_street_right', 'frontage_street', 'tax_map_width_ft', 'cc_curb_to_curb_ft']
// The streets round the Construction Report's sketch (R1h.3): up the left and right sides, and the frontage under it
export const STREET_FIELDS = [
  ['cross_street_left', 'Left street'], ['cross_street_right', 'Right street'], ['frontage_street', 'Frontage street (bottom)'],
]
// The widths the sketch draws at scale: the lot between the PLs along the top, the curb-to-curb along the bottom
export const WIDTH_FIELDS = [['tax_map_width_ft', 'Tax map width (ft)'], ['cc_curb_to_curb_ft', 'Curb to curb, CC (ft)']]
export const MAX_STREET_LENGTH = 60
export const DEMO_TITLE = 'Demo mode: PIRs are read-only'
export const DELETED_TITLE = "This site is deleted: only an admin can change its title block"
export const PAGE_1_NOTE = 'Kept on page 1; it stands for the whole PIR, whichever page you are on.'
export const WIDTH_ERROR = 'Enter feet, 0 or more, with at most 2 decimal places (like 25 or 16.67)'
export const HALF_DATE = 'Finish the date, or clear all of it'
export const MANUAL_NOTE = 'Changing the tax map width marks it Manual, and MapPLUTO no longer updates it.'
export const ORDER_WARNING = 'Date Excavated is after Date Constructed. Saving is still allowed.'

// A width the backend takes: under 10^8 feet, to the hundredth (zeros past that are fine)
const WIDTH = /^(\d{1,8}(\.\d{0,2}0*)?|\.\d{1,2}0*)$/
const DATE_FIELDS = ['date_notice_issued', 'date_excavated', 'date_constructed']
const inputId = (field) => `title-block-${field}`
// A date with only some of its parts typed: the browser gives it as '', which would read as cleared
const halfTyped = (input) => Boolean(input?.validity?.badInput)

// The form's values from a title block: text for the inputs (a width as its number's text), '' for a field not set
const valuesOf = (block) => Object.fromEntries(FIELDS.map(field => [field, block?.[field] == null ? '' : String(block[field])]))

/**
 * The title-block editor (R1h.2), a dialog: "Title block — Page 1" with the fields the Construction Report prints
 * (Contract No., the three dates, North Bearing, and R1h.3's Streets group: the left, right and frontage streets and
 * the tax-map and curb-to-curb widths, sent as typed). Save sends only the fields changed ('' as null, which clears
 * one) and hands the saved block to onSaved; it is off until something changes. A refusal shows under Save and the
 * dialog stays open; a 404 (the PIR is gone) goes to onGone instead. A soft warning shows when Date Excavated is after
 * Date Constructed. Save is also off, with the reason under the field, while a width changed isn't one or a date is half
 * typed (it would be saved as cleared). Under the tax-map width, where it came from and when ("Tax map width, current source:
 * MapPLUTO 26v2 · fetched 2026-10-27", or "Manual · set ...", Slice Y1; nothing without one), and that changing it marks it Manual:
 * the backend does. On a PIR of several pages a line says the block is page 1's. A reader (a demo user, or anyone the
 * page doesn't let write) sees why, the fields disabled and no Save.
 * Props: pirId, titleBlock (the current values), pageCount (default 1), canEdit, readOnlyNote (why not; default the demo
 * user's), onSaved(block), onGone(message), onClose.
 */
export default function TitleBlockEditor({
  pirId, titleBlock, pageCount = 1, canEdit, readOnlyNote = DEMO_TITLE, onSaved, onGone, onClose,
}) {
  const initial = valuesOf(titleBlock)
  const [values, setValues] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [halfDates, setHalfDates] = useState([]) // the date fields half typed

  const changes = Object.fromEntries(FIELDS.filter(field => values[field].trim() !== initial[field])
    .map(field => [field, values[field].trim() === '' ? null : values[field].trim()]))
  const changed = Object.keys(changes).length > 0
  const badWidths = WIDTH_FIELDS.map(([field]) => field).filter(field => changes[field] != null && !WIDTH.test(changes[field]))
  const blocked = badWidths.length > 0 || halfDates.length > 0
  const source = taxMapSourceLabel(titleBlock?.tax_map_source)
  const outOfOrder = values.date_excavated && values.date_constructed && values.date_excavated > values.date_constructed

  const set = (field) => (e) => setValues(current => ({ ...current, [field]: e.target.value }))

  // Typing part of an empty date changes no value, so the browser sends no change: its keys and leaving it are watched too
  const checkDate = (field) => (e) => {
    const half = halfTyped(e.target)
    setHalfDates(current => (current.includes(field) === half ? current
      : half ? [...current, field] : current.filter(other => other !== field)))
  }

  const save = async () => {
    if (busy || !changed || blocked || !canEdit) return
    const half = DATE_FIELDS.filter(field => halfTyped(document.getElementById(inputId(field))))
    if (half.length > 0) {
      setHalfDates(half)
      return
    }
    setBusy(true)
    setError(null)
    try {
      onSaved(await updatePirTitleBlock(pirId, changes))
    } catch (err) {
      if (err.status === 404) {
        onGone('PIR not found')
        return
      }
      setError(err.message)
      setBusy(false)
    }
  }

  const disabled = busy || !canEdit
  // What ties a field to the problem shown under it
  const problemProps = (field, bad) => (bad ? { 'aria-invalid': true, 'aria-describedby': `${inputId(field)}-problem` } : {})
  const problem = (field, text) => <p id={`${inputId(field)}-problem`} className="mt-1 text-xs text-red-600">{text}</p>
  const dateField = (field, label) => (
    <div>
      <label htmlFor={`title-block-${field}`} className="input-label">{label}</label>
      <input id={`title-block-${field}`} type="date" className="input-field" value={values[field]} disabled={disabled}
        onChange={set(field)} onInput={checkDate(field)} onKeyUp={checkDate(field)} onBlur={checkDate(field)}
        {...problemProps(field, halfDates.includes(field))} />
      {halfDates.includes(field) && problem(field, HALF_DATE)}
    </div>
  )

  return (
    <Modal
      title="Title block — Page 1"
      onClose={onClose}
      busy={busy}
      footer={
        <div className="flex flex-col items-end gap-2 w-full">
          <div className="flex gap-3">
            <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">
              {canEdit ? 'Cancel' : 'Close'}
            </button>
            {canEdit && (
              <button type="button" onClick={save} disabled={busy || !changed || blocked} className="btn-primary">
                {busy ? 'Saving...' : 'Save'}
              </button>
            )}
          </div>
          {error && <p role="alert" className="text-sm text-red-600 text-right">{error}</p>}
        </div>
      }
    >
      <div className="space-y-4">
        {!canEdit && <p className="text-sm text-gray-600">{readOnlyNote}</p>}
        {pageCount > 1 && <p className="text-sm text-gray-600">{PAGE_1_NOTE}</p>}
        <div>
          <label htmlFor="title-block-contract_no" className="input-label">Contract No.</label>
          <input id="title-block-contract_no" type="text" maxLength={200} className="input-field"
            value={values.contract_no} disabled={disabled} onChange={set('contract_no')} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {dateField('date_notice_issued', 'Date Notice Issued')}
          {dateField('date_excavated', 'Date Excavated')}
          {dateField('date_constructed', 'Date Constructed')}
        </div>
        {outOfOrder && <p className="text-sm text-amber-700">{ORDER_WARNING}</p>}
        <div>
          <label htmlFor="title-block-north_bearing" className="input-label">North Bearing</label>
          <select id="title-block-north_bearing" className="input-field w-40" value={values.north_bearing}
            disabled={disabled} onChange={set('north_bearing')}>
            <option value="">—</option>
            {COMPASS_POINTS.map(point => <option key={point} value={point}>{point}</option>)}
          </select>
        </div>
        <fieldset className="space-y-3">
          <legend className="input-label">Streets</legend>
          <div className="grid gap-4 sm:grid-cols-3">
            {STREET_FIELDS.map(([field, label]) => (
              <div key={field}>
                <label htmlFor={`title-block-${field}`} className="input-label">
                  {label} <span className="font-normal text-gray-500">(optional)</span>
                </label>
                <input id={`title-block-${field}`} type="text" maxLength={MAX_STREET_LENGTH} className="input-field"
                  value={values[field]} disabled={disabled} onChange={set(field)} />
              </div>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {WIDTH_FIELDS.map(([field, label]) => (
              <div key={field}>
                <label htmlFor={`title-block-${field}`} className="input-label">
                  {label} <span className="font-normal text-gray-500">(optional)</span>
                </label>
                <input id={`title-block-${field}`} type="text" inputMode="decimal" className="input-field"
                  value={values[field]} disabled={disabled} onChange={set(field)}
                  {...problemProps(field, badWidths.includes(field))} />
                {badWidths.includes(field) && problem(field, WIDTH_ERROR)}
              </div>
            ))}
          </div>
          {source && (
            <div className="text-xs text-gray-500">
              <p>
                Tax map width, current source: {[source, taxMapWhen(titleBlock.tax_map_source, titleBlock.tax_map_fetched_at)].filter(Boolean).join(' · ')}
              </p>
              {titleBlock.tax_map_source !== 'manual' && canEdit && (
                <p className={'tax_map_width_ft' in changes ? 'text-amber-700' : 'text-gray-500'}>{MANUAL_NOTE}</p>
              )}
            </div>
          )}
          <p className="text-xs text-gray-500">The top of the sketch is the property line (PL).</p>
        </fieldset>
      </div>
    </Modal>
  )
}

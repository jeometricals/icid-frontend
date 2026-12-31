import { useState } from 'react'
import SketchPopover from './SketchPopover'
import { AREA_CONFIRM_OVER, MAX_LAID } from '../../lib/layFlags'
import { formatArea } from '../../lib/flagArea'

const FIELD = 'input-field mt-1 w-full px-2 py-1 text-sm'

/**
 * What the Row or the Area tool is about to add (Slice Bulk Measurement B), beside where it was drawn, the flags shown on
 * the page as it is filled in: the template they take, how many (a row starts with as many as its run holds, and goes back
 * to that with "Fill"), a row's flag length and width and the gap between them, and the way the run goes, with Turn. It says
 * the count and total area, the flags they lie over, or why they can't be added. An area of more than AREA_CONFIRM_OVER asks
 * once more.
 * Props: tool ('row' | 'area'), at, form ({templateId, length, width, gap, count}, as typed; a row's count '' fills its run),
 * fill (how many the run holds), templates, across (the run reads across the page as shown), pieces, area (square feet),
 * problem, over (the numbers of the flags it lies over), busy, error, onChange(changes), onTurn, onAdd, onClose.
 */
export default function LayPopover({
  tool, at, form, fill = 0, templates, across, pieces, area, problem, over = [], busy, error, onChange, onTurn, onAdd, onClose,
}) {
  const [asking, setAsking] = useState(false)
  const row = tool === 'row'
  const count = pieces.length
  const change = (changes) => { setAsking(false); onChange(changes) }
  const input = (key, label, extra = {}) => (
    <label className="block">
      <span className="text-xs text-gray-600">{label}</span>
      <input type="text" inputMode="decimal" value={form[key]} disabled={busy} onChange={(e) => change({ [key]: e.target.value })}
        className={FIELD} {...extra} />
    </label>
  )
  const submit = () => {
    if (busy || problem || count === 0) return
    if (!row && count > AREA_CONFIRM_OVER && !asking) setAsking(true)
    else onAdd()
  }

  return (
    <SketchPopover at={at} title={row ? 'Row of flags' : 'Flags in this area'} onClose={onClose} onSubmit={submit}>
      <label className="block">
        <span className="text-xs text-gray-600">Template</span>
        <select value={form.templateId} disabled={busy} onChange={(e) => change({ templateId: e.target.value })} className={FIELD}>
          {templates.map(template => (
            <option key={template.id} value={template.id}>
              {template.name}{template.scope ? ` (${template.scope === 'project' ? 'project' : 'personal'})` : ''}
            </option>
          ))}
        </select>
      </label>
      {row && (
        <div className="grid grid-cols-3 gap-2">
          {input('length', 'Length (ft)')}
          {input('width', 'Width (ft)')}
          {input('gap', 'Gap (ft)')}
        </div>
      )}
      <div className="flex items-end gap-2">
        <div className="flex-1">{input('count', 'How many flags', { inputMode: 'numeric', placeholder: row ? String(fill) : `1 to ${MAX_LAID}`, autoFocus: !row })}</div>
        {row && form.count !== '' && (
          <button type="button" disabled={busy} onClick={() => change({ count: '' })} className="btn-secondary px-2 py-1 text-sm">Fill ({fill})</button>
        )}
      </div>
      <p className="flex items-center justify-between text-gray-700">
        <span data-testid="lay-direction">{row ? 'Runs' : 'Cut along a run'} {across ? 'across' : 'down'} the page</span>
        <button type="button" onClick={() => { setAsking(false); onTurn() }} disabled={busy} className="font-medium underline">Turn</button>
      </p>
      {problem ? <p role="alert" className="text-red-600">{problem}</p> : (
        <p data-testid="lay-summary" className="font-medium tabular-nums text-gray-900">
          {count} flag{count === 1 ? '' : 's'} · {formatArea(area)}{!row && count > 1 ? ` · ${formatArea(area / count)} each` : ''}
        </p>
      )}
      {!problem && over.length > 0 && (
        <p className="text-amber-800">Overlaps flag{over.length === 1 ? '' : 's'} {over.map(number => `#${number}`).join(', ')}.</p>
      )}
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {asking && <p className="font-medium text-gray-900">This will add {count} flags. Are you sure?</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} disabled={busy} className="btn-secondary px-3 py-1 text-sm">Cancel</button>
        <button type="submit" disabled={busy || Boolean(problem) || count === 0} className="btn-primary px-3 py-1 text-sm">
          {busy ? 'Adding...' : asking ? `Yes, add ${count}` : `Add ${count} flag${count === 1 ? '' : 's'}`}
        </button>
      </div>
    </SketchPopover>
  )
}

import { FilePlus2, Disc } from 'lucide-react'
import { FLAG_SHAPES } from '../../data/flagEnums'

// A small outline of each shape for its button, in a 20 × 20 box
const ICONS = {
  rectangle: <rect x="3" y="5" width="14" height="10" />,
  trapezoid: <polygon points="6,5 14,5 18,15 2,15" />,
  triangle: <polygon points="3,3 3,17 17,17" />,
  polygon: <polygon points="10,2 18,8 15,17 5,17 2,8" />,
  arc: <path d="M2 14 A9 9 0 0 1 18 14 Z" />,
  // A right angle at the bottom left, its notch, and the arc over the hypotenuse
  corner_quadrant: <path d="M3 3 V13 H7 V17 H17 A14 14 0 0 0 3 3 Z" />,
}

/**
 * The sketch's shape tools. One toggle button per shape (rectangle, trapezoid, right
 * triangle, polygon, arc, corner quadrant); picking one arms it (clicking the page then places that shape), picking it again or Esc
 * disarms it. With `dwu`, a "DWU" button arms the detectable warning unit template the same way (pilot sweep #3 D':
 * onPick('dwu'); clicking the page places a 2' x 4' unit), "Add flag" a flag the survey doesn't have ('add') and
 * "Cover" a utility cover ('cover'; Simplified Smart PIR).
 * Props: activeShape (or null, 'dwu', 'add' or 'cover'), onPick(shape or null), disabled, disabledReason (shown under the buttons),
 * dwu (show those three buttons), office (false: field mode, which puts "Add flag" and "Cover" first).
 */
export default function ShapeToolbar({ activeShape, onPick, disabled = false, disabledReason = null, dwu = false, office = true }) {
  const placers = dwu && [['add', 'Add flag', FilePlus2, "A flag the survey doesn't have: click the page, then pick what it is"],
    ['cover', 'Cover', Disc, 'Utility cover: click a flag to take it off its area, or anywhere for a marker']].map(([value, label, Icon, title]) => (
      <button key={value} type="button" aria-pressed={activeShape === value} disabled={disabled} title={title}
        onClick={() => onPick(activeShape === value ? null : value)}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed ${
          activeShape === value
            ? 'border-construction-600 bg-construction-50 text-construction-800'
            : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
        }`}>
        <Icon className="h-4 w-4" />
        <span>{label}</span>
      </button>
  ))
  return (
    <div className="shrink-0 space-y-2">
      <div role="toolbar" aria-label="Shapes" className="flex flex-nowrap items-center gap-2">
        {!office && placers}
        {FLAG_SHAPES.map(({ value, label }) => {
          const active = activeShape === value
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onPick(active ? null : value)}
              title={`${label}: click the page to place one`}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed ${
                active
                  ? 'border-construction-600 bg-construction-50 text-construction-800'
                  : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                {ICONS[value]}
              </svg>
              <span>{label}</span>
            </button>
          )
        })}
        {dwu && (
          <button
            type="button"
            aria-pressed={activeShape === 'dwu'}
            disabled={disabled}
            onClick={() => onPick(activeShape === 'dwu' ? null : 'dwu')}
            title="Detectable warning unit: click the page to place a 2' × 4' unit"
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed ${
              activeShape === 'dwu'
                ? 'border-violet-600 bg-violet-50 text-violet-800'
                : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
              <rect x="5" y="2" width="10" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" />
              {[6, 10, 14].flatMap(y => [8, 12].map(x => <circle key={`${x},${y}`} cx={x} cy={y} r="1.1" />))}
            </svg>
            <span>DWU</span>
          </button>
        )}
        {office && placers}
      </div>
      {disabled && disabledReason && <p className="text-xs text-gray-500">{disabledReason}</p>}
    </div>
  )
}

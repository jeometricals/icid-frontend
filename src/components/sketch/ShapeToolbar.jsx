import { FilePlus2, Disc } from 'lucide-react'
import { FLAG_SHAPES } from '../../data/flagEnums'
import ShapesMenu from './ShapesMenu'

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
const shapeIcon = (value) => (
  <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    {ICONS[value]}
  </svg>
)
const DWU_ICON = (
  <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
    <rect x="5" y="2" width="10" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" />
    {[6, 10, 14].flatMap(y => [8, 12].map(x => <circle key={`${x},${y}`} cx={x} cy={y} r="1.1" />))}
  </svg>
)
const MENU_SHAPES = FLAG_SHAPES.filter(({ value }) => value !== 'rectangle')
  .map(({ value, label }) => ({ value, label, icon: shapeIcon(value) }))
const GROUP = 'flex items-center gap-1.5'

/**
 * The sketch's shape tools: "Rectangle", nearly every flag's, and the other shapes in a menu (ShapesMenu). Picking one arms
 * it (clicking the page then places that shape), picking it again or Esc disarms it. `children` (Row and Area) follow them.
 * With `dwu`, "Add flag" arms a flag the survey doesn't have ('add'), "Cover" a utility cover ('cover'; Simplified Smart
 * PIR) and "DWU" the detectable warning unit template (pilot sweep #3 D': onPick('dwu'); clicking the page places a
 * 2' x 4' unit). A gap sets each group apart.
 * Props: activeShape (or null, 'dwu', 'add' or 'cover'), onPick(shape or null), disabled, dwu (show those three buttons),
 * office (false: field mode, which puts "Add flag" and "Cover" first), children.
 */
export default function ShapeToolbar({ activeShape, onPick, disabled = false, dwu = false, office = true, children }) {
  const tool = (value, label, icon, title, on = 'border-construction-600 bg-construction-50 text-construction-800') => (
    <button key={value} type="button" aria-pressed={activeShape === value} disabled={disabled} title={title}
      onClick={() => onPick(activeShape === value ? null : value)}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1.5 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed ${
        activeShape === value ? on : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}>
      {icon}
      <span>{label}</span>
    </button>
  )
  const placers = dwu && [
    tool('add', 'Add flag', <FilePlus2 className="h-4 w-4" />, "A flag the survey doesn't have: click the page, then pick what it is"),
    tool('cover', 'Cover', <Disc className="h-4 w-4" />, 'Utility cover: click a flag to take it off its area, or anywhere for a marker'),
  ]
  return (
    <div role="toolbar" aria-label="Shapes" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {!office && placers && <div className={GROUP}>{placers}</div>}
      <div className={GROUP}>
        {tool('rectangle', 'Rectangle', shapeIcon('rectangle'), 'Rectangle: click the page to place one')}
        <ShapesMenu shapes={MENU_SHAPES} activeShape={activeShape} onPick={onPick} disabled={disabled} />
        {children}
      </div>
      {dwu && (
        <div className={GROUP}>
          {office && placers}
          {tool('dwu', 'DWU', DWU_ICON, "Detectable warning unit: click the page to place a 2' × 4' unit",
            'border-violet-600 bg-violet-50 text-violet-800')}
        </div>
      )}
    </div>
  )
}

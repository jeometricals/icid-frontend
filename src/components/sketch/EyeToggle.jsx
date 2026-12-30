/**
 * The eye on the sketch that hides or shows a shape's measurements (a corner quadrant's, a drawn outline's), struck
 * through while they are hidden.
 * Props: at ({x, y} in page pixels), size (its lettering's), radius (its circle's), shown, label (what it measures),
 * onToggle.
 */
export default function EyeToggle({ at, size, radius, shown, label, onToggle }) {
  return (
    <g
      role="button"
      aria-label={`${shown ? 'Hide' : 'Show'} the measurements of ${label}`}
      aria-pressed={!shown}
      className="cursor-pointer"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onToggle}
    >
      <circle cx={at.x} cy={at.y} r={radius} fill="#ffffff" stroke="#6b7280" strokeWidth="1"
        vectorEffect="non-scaling-stroke" />
      <ellipse cx={at.x} cy={at.y} rx={size * 0.55} ry={size * 0.32} fill="none" stroke="#374151"
        strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
      <circle cx={at.x} cy={at.y} r={size * 0.15} fill="#374151" />
      {!shown && (
        <line x1={at.x - size * 0.6} y1={at.y + size * 0.6} x2={at.x + size * 0.6} y2={at.y - size * 0.6}
          stroke="#374151" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      )}
    </g>
  )
}

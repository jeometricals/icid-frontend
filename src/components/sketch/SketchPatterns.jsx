// The sketch's fills (Simplified Smart PIR), by what a flag is: light-blue stipple (constructed 4"), tan (constructed 7"),
// white (existing, or a corner quadrant), green (a tree); and yellow stripes for a non-assessable area
export const SKETCH_FILLS = {
  stipple: { background: '#dbeafe', ink: '#3b82f6' },
  white: { background: '#ffffff', ink: null },
  tan: { background: '#eed9b0', ink: null },
  tree: { background: '#bbf7d0', ink: null },
  stripes: { background: '#fef9c3', ink: '#eab308' },
}

// The circle a flag's number sits in, and the cross over a flag that isn't assessable
export const FLAG_NUMBER_COLOR = '#ea580c'
export const NON_ASSESSABLE_INK = '#7c5a2e'
// The diagonals over a flag a corner quadrant claims (Slice Corner Quadrant Refinements)
export const CQ_CLAIM_INK = '#a8804a'

/** The `fill` that paints one of SKETCH_FILLS, given the prefix its SketchPatterns was rendered with. */
export const fillUrl = (prefix, fill) => (SKETCH_FILLS[fill]?.ink === null
  ? SKETCH_FILLS[fill].background : `url(#${prefix}-${fill})`)

/**
 * The SVG <defs> of the sketch's patterned fills (stipple, stripes and the corner quadrant's claim; the others are plain colours), each with
 * the id `<prefix>-<fill>`. Render it inside the <svg> that uses them, and paint with fillUrl(prefix, fill).
 * Props: prefix (unique on the page), unit (the pattern's tile, in the svg's user units).
 */
export default function SketchPatterns({ prefix, unit }) {
  const { stipple, stripes } = SKETCH_FILLS
  return (
    <defs>
      <pattern id={`${prefix}-stipple`} patternUnits="userSpaceOnUse" width={unit} height={unit}>
        <rect width={unit} height={unit} fill={stipple.background} />
        <circle cx={unit / 4} cy={unit / 4} r={unit / 10} fill={stipple.ink} />
        <circle cx={(3 * unit) / 4} cy={(3 * unit) / 4} r={unit / 10} fill={stipple.ink} />
      </pattern>
      {/* A flag a corner quadrant claims: thin tan diagonals over its own fill, see-through between them */}
      <pattern id={`${prefix}-cq-claim`} patternUnits="userSpaceOnUse" width={unit} height={unit} patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2={unit} stroke={CQ_CLAIM_INK} strokeWidth={unit / 5} strokeOpacity="0.85" />
      </pattern>
      <pattern id={`${prefix}-stripes`} patternUnits="userSpaceOnUse" width={unit} height={unit} patternTransform="rotate(-45)">
        <rect width={unit} height={unit} fill={stripes.background} />
        <rect width={unit / 2} height={unit} fill={stripes.ink} />
      </pattern>
    </defs>
  )
}

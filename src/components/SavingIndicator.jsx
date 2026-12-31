import { useEffect, useState } from 'react'

// How long a save runs before it says it is still going
export const SLOW_SAVE_MS = 15000
export const STILL_SAVING = 'Still saving… this is taking longer than usual'

/** A button's label while its action runs (Phase 2c): a small spinner and the words. Props: children (the words). */
export function BusyLabel({ children }) {
  return (
    <>
      <span aria-hidden="true" data-testid="busy-spinner"
        className="inline-block h-4 w-4 mr-2 align-[-2px] rounded-full border-2 border-current border-t-transparent animate-spin" />
      {children}
    </>
  )
}

/** Reassures whoever waits on a save that has run past SLOW_SAVE_MS (Phase 2c); nothing before. Shown only while saving. */
export function SlowSaveNote() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_SAVE_MS)
    return () => clearTimeout(timer)
  }, [])
  return <p role="status" className="mt-3 text-sm text-gray-600">{slow ? STILL_SAVING : ''}</p>
}

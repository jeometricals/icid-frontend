// The last flag a person saved in any PIR (Slice Bulk Measurement B), kept in this browser: the first flag of a new PIR
// (one without flags) starts from it. On unless they turn it off in the user menu. Storage that can't be read or written
// is no storage.

import { classificationOf } from './classification'
import { inheritsFrom } from './flags'

const lastKey = (userId) => `${userId ?? 'anyone'}:last_flag`
const seedKey = (userId) => `${userId ?? 'anyone'}:seed_first_flag`

// What is kept of it: what newFlagValues takes from a last flag, but its pay item, which is its project's
const KEPT = ['shape', 'dimensions', 'rotation', 'surveyed_mark', 'surveyed_is_assessable', 'surveyed_non_assessable_reason',
  'surveyed_thickness', 'defect_codes', 'is_assessable_override']

/** Whether a new PIR's first flag starts from the last one saved: yes until the user turns it off. */
export function seedsFirstFlag(userId) {
  try {
    return window.localStorage.getItem(seedKey(userId)) !== 'off'
  } catch {
    return true
  }
}

/** Keeps whether a new PIR's first flag starts from the last one saved. */
export function storeSeedsFirstFlag(userId, on) {
  try {
    window.localStorage.setItem(seedKey(userId), on ? 'on' : 'off')
  } catch {
    // Private browsing or a full store: it stays on
  }
}

/** Keeps a saved flag as the user's last. A corner quadrant, an existing flag or a tree isn't one: the last before it stands. */
export function storeLastFlag(userId, flag) {
  const classification = flag && classificationOf(flag)
  if (!inheritsFrom(flag) || classification === 'existing' || classification === 'tree') return
  const kept = Object.fromEntries(KEPT.filter(key => flag[key] !== undefined).map(key => [key, flag[key]]))
  try {
    window.localStorage.setItem(lastKey(userId), JSON.stringify({ ...kept, classification }))
  } catch {
    // Nothing kept: the next PIR's first flag starts from the defaults
  }
}

/** The flag a new PIR's first one starts from (newFlagValues' `last`), or null: none kept, or turned off. */
export function firstFlagSeed(userId) {
  if (!seedsFirstFlag(userId)) return null
  try {
    const found = JSON.parse(window.localStorage.getItem(lastKey(userId)))
    return found?.shape && found.dimensions ? found : null
  } catch {
    return null
  }
}

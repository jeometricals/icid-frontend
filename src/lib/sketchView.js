// How a person sees the sketch workspace: field or office mode (kept per user), where its legend sits (kept per user and
// PIR) and its zoom (not kept: 100% on every load). Storage that can't be read or written is no storage.

export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 4
// The stops the − and + buttons go through
export const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4]
// How close (screen px) to an edge of the window a dropped legend snaps to it
export const LEGEND_SNAP_PX = 20

const read = (key) => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key, value) => {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    // Private browsing or a full store: the choice lasts until the page closes
  }
}

const modeKey = (userId) => `${userId ?? 'anyone'}:sketch_mode`
const legendKey = (userId, pirId) => `${userId ?? 'anyone'}:${pirId}:legend_position`

/** The mode a user last picked: 'field' or 'office', or null when they never did. */
export function storedMode(userId) {
  const found = read(modeKey(userId))
  return found === 'field' || found === 'office' ? found : null
}

/** Keeps the mode a user picked. */
export const storeMode = (userId, mode) => write(modeKey(userId), mode)

/** Where a user left a PIR's legend: {x, y}, its top left corner in the window (screen px), or null. */
export function storedLegend(userId, pirId) {
  try {
    const found = JSON.parse(read(legendKey(userId, pirId)))
    return Number.isFinite(found?.x) && Number.isFinite(found?.y) ? { x: found.x, y: found.y } : null
  } catch {
    return null
  }
}

/** Keeps where a user left a PIR's legend; null forgets it. */
export const storeLegend = (userId, pirId, at) => write(legendKey(userId, pirId), at && JSON.stringify(at))

/** Whether a legend at {x, y} of the given size lies wholly in the window ({width, height}). */
export const legendFits = (at, size, view) => at.x >= 0 && at.y >= 0
  && at.x + size.width <= view.width && at.y + size.height <= view.height

/** Where a legend being dragged goes: kept in the window, and onto an edge within LEGEND_SNAP_PX of it. */
export function placeLegend(at, size, view) {
  const along = (value, length, room) => {
    const last = Math.max(0, room - length)
    if (value <= LEGEND_SNAP_PX) return 0
    return value >= last - LEGEND_SNAP_PX ? last : value
  }
  return { x: along(at.x, size.width, view.width), y: along(at.y, size.height, view.height) }
}

/** A zoom within MIN_ZOOM and MAX_ZOOM, to a tenth of a percent. */
export const clampZoom = (zoom) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 1000) / 1000))

/** The next stop up (direction 1) or down (-1) from a zoom. */
export function steppedZoom(zoom, direction) {
  const steps = direction > 0 ? ZOOM_STEPS : [...ZOOM_STEPS].reverse()
  return steps.find(step => (direction > 0 ? step > zoom + 0.001 : step < zoom - 0.001)) ?? steps[steps.length - 1]
}

/** The zoom a wheel turn or a trackpad pinch (a wheel event with Ctrl) goes to: a mouse's notch is about a fifth. */
export function wheelZoom(zoom, { deltaY, deltaMode = 0 }) {
  const pixels = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 400 : 1)
  return clampZoom(zoom * Math.exp(-Math.max(-20, Math.min(20, pixels)) / 100))
}

/**
 * The zoom at which a whole page shows. Takes the page's size on screen now ({width, height}), the zoom it is at, and the
 * room there is ({width, height}).
 */
export function fitZoom(shown, zoom, room) {
  if (!(shown.width > 0) || !(shown.height > 0) || !(room.height > 0)) return 1
  return clampZoom(Math.min((room.width * zoom) / shown.width, (room.height * zoom) / shown.height))
}

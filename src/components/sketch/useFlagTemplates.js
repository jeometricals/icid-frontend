import { useCallback, useRef, useState } from 'react'
import { createFlagTemplate, deleteFlagTemplate, listFlagTemplates, updateFlagTemplate } from '../../services/api'
import { asMenuTemplate } from '../../lib/flagTemplates'

/**
 * The saved templates a person can apply on a project (Slice Bulk Measurement B), read when first asked for (`load`, called
 * again whenever they are about to be shown, so another person's come in). Takes the project's id.
 * Returns {saved (as the menu applies them; null until read), error, load, create(data), update(id, data), remove(id)}; the
 * last three throw when refused and else leave `saved` in the backend's order.
 */
export default function useFlagTemplates(projectId) {
  const [saved, setSaved] = useState(null)
  const [error, setError] = useState(null)
  const asked = useRef(0) // only the latest read counts

  const load = useCallback(async () => {
    asked.current += 1
    const mine = asked.current
    try {
      const found = await listFlagTemplates(projectId)
      if (mine !== asked.current) return
      setSaved(found.map(asMenuTemplate))
      setError(null)
    } catch (err) {
      if (mine === asked.current) setError(err.message)
    }
  }, [projectId])

  const then = async (action) => {
    const result = await action
    await load()
    return result
  }
  return {
    saved,
    error,
    load,
    create: (data) => then(createFlagTemplate(projectId, data)),
    update: (id, data) => then(updateFlagTemplate(id, data)),
    remove: (id) => then(deleteFlagTemplate(id)),
  }
}

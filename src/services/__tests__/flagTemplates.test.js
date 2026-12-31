import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createFlagTemplate, deleteFlagTemplate, listFlagTemplates, updateFlagTemplate } from '../flagTemplates'
import { mockFetch, mockFetchNoContent, fetchUrl, fetchInit } from '../../test/mockFetch'

const TEMPLATE = { template_id: 't1', scope: 'user', project_id: null, name: 'Mine', patch: { surveyed_thickness: '7in' }, can_edit: true }

describe('flag templates (Slice Bulk Measurement B)', () => {
  beforeEach(() => vi.restoreAllMocks())

  it("GETs a project's", async () => {
    mockFetch(200, { data: [TEMPLATE] })
    expect(await listFlagTemplates('HWS0023')).toEqual([TEMPLATE])
    expect(fetchUrl().pathname).toBe('/v1/projects/HWS0023/flag-templates')
  })

  it('POSTs a new one', async () => {
    mockFetch(201, { data: TEMPLATE })
    const values = { scope: 'user', name: 'Mine', patch: { surveyed_thickness: '7in' } }
    expect(await createFlagTemplate('HWS0023', values)).toEqual(TEMPLATE)
    expect(fetchInit().method).toBe('POST')
    expect(JSON.parse(fetchInit().body)).toEqual(values)
  })

  it('PATCHes one, passing a taken name on', async () => {
    mockFetch(200, { data: TEMPLATE })
    expect(await updateFlagTemplate('t1', { name: 'Mine' })).toEqual(TEMPLATE)
    expect(fetchUrl().pathname).toBe('/v1/flag-templates/t1')
    expect(fetchInit().method).toBe('PATCH')
    mockFetch(409, { detail: 'Taken' })
    await expect(updateFlagTemplate('t1', { name: 'Mine' })).rejects.toThrow('Taken')
  })

  it('DELETEs one', async () => {
    mockFetchNoContent()
    await deleteFlagTemplate('t1')
    expect(fetchUrl().pathname).toBe('/v1/flag-templates/t1')
    expect(fetchInit().method).toBe('DELETE')
  })
})

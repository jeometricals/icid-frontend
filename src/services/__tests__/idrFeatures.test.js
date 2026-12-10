import { describe, it, expect, beforeEach, vi } from 'vitest'
import { excludeIdrFeature, getIdrFeatures, includeIdrFeature } from '../idrFeatures'
import { createFeature, deleteFeature, updateFeature } from '../features'
import { mockFetch, fetchUrl, fetchInit } from '../../test/mockFetch'

beforeEach(() => {
  vi.restoreAllMocks()
})

const IDR_ID = '5a0e8c1d-0000-4000-8000-00000000000a'
const FEATURE_ID = 'd0000000-0000-4000-8000-000000000001'
const DATA = { idr_id: IDR_ID, frozen: false, features: [], pay_items: [], unmapped: 0 }

describe('getIdrFeatures', () => {
  it("GETs the IDR's attributed detectable warning units", async () => {
    mockFetch(200, { status: 'success', message: 'IDR DWUs', data: DATA })
    expect(await getIdrFeatures(IDR_ID)).toEqual(DATA)
    expect(fetchUrl().pathname).toBe(`/v1/idrs/${IDR_ID}/attributed-features`)
    expect(fetchInit().method).toBe('GET')
  })
})

describe.each([
  ['excludeIdrFeature', excludeIdrFeature, 'exclude'],
  ['includeIdrFeature', includeIdrFeature, 'include'],
])('%s', (_, call, action) => {
  it(`POSTs to .../${action} and returns the IDR's DWUs`, async () => {
    mockFetch(200, { status: 'success', message: 'DWU changed', data: DATA })
    expect(await call(IDR_ID, FEATURE_ID)).toEqual(DATA)
    expect(fetchUrl().pathname).toBe(`/v1/idrs/${IDR_ID}/attributed-features/${FEATURE_ID}/${action}`)
    expect(fetchInit().method).toBe('POST')
  })

  it('surfaces a refusal', async () => {
    mockFetch(409, { detail: 'DWU is claimed by IDR 003' })
    await expect(call(IDR_ID, FEATURE_ID)).rejects.toMatchObject({ message: 'DWU is claimed by IDR 003', status: 409 })
  })
})

describe('feature writes', () => {
  it('creates a feature on a page', async () => {
    mockFetch(201, { status: 'success', message: 'Feature created', data: { feature_id: FEATURE_ID } })
    expect(await createFeature('page-1', { feature_type: 'detectable_warning' })).toEqual({ feature_id: FEATURE_ID })
    expect(fetchUrl().pathname).toBe('/v1/pir-pages/page-1/features')
    expect(fetchInit().method).toBe('POST')
    expect(JSON.parse(fetchInit().body)).toEqual({ feature_type: 'detectable_warning' })
  })

  it('patches and deletes one', async () => {
    mockFetch(200, { status: 'success', message: 'Feature updated', data: { rotation: 30 } })
    expect(await updateFeature(FEATURE_ID, { rotation: 30 })).toEqual({ rotation: 30 })
    expect(fetchUrl().pathname).toBe(`/v1/features/${FEATURE_ID}`)
    expect(fetchInit().method).toBe('PATCH')
    mockFetch(204, null)
    await deleteFeature(FEATURE_ID)
    expect(fetchInit().method).toBe('DELETE')
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createMapFallbackLocation,
  resolveMapLocation,
  searchLocations,
} from '../services/geocoding'

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => payload,
  } as unknown as Response
}

const photonFeature = {
  geometry: { coordinates: [77.6412, 12.9719] },
  properties: {
    name: 'Indiranagar',
    street: '100 Feet Road',
    housenumber: '12',
    locality: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    country: 'India',
    postcode: '560038',
    osm_type: 'N',
    osm_id: 123,
  },
}

describe('Photon geocoding service', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('maps Photon search results into location suggestions', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({ features: [photonFeature] }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const results = await searchLocations('Indiranagar')

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api?q=Indiranagar'),
      expect.objectContaining({
        headers: { Accept: 'application/json' },
      }),
    )
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      name: 'Indiranagar',
      label: 'Indiranagar, Bengaluru, Karnataka',
      address:
        '12 100 Feet Road, Indiranagar, Bengaluru, Karnataka, 560038, India',
      area: 'Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      latitude: 12.9719,
      longitude: 77.6412,
    })
  })

  it('does not call Photon for queries shorter than two characters', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(searchLocations('a')).resolves.toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reverse geocodes map points', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ features: [photonFeature] }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await resolveMapLocation(12.9719, 77.6412)

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/reverse?lat=12.9719&lon=77.6412'),
      expect.anything(),
    )
    expect(result).toMatchObject({
      name: 'Indiranagar',
      source: 'map',
      manuallyAdjusted: true,
    })
  })

  it('returns a pinned fallback when reverse geocoding fails', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('offline'))
    vi.stubGlobal('fetch', fetchMock)

    const result = await resolveMapLocation(12.9719, 77.6412)

    expect(result).toMatchObject({
      name: 'Pinned location',
      source: 'map',
      manuallyAdjusted: true,
      addressLookupFailed: true,
      latitude: 12.9719,
      longitude: 77.6412,
    })
  })

  it('throws for unsuccessful Photon responses', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, false, 429))
    vi.stubGlobal('fetch', fetchMock)

    await expect(searchLocations('Indiranagar')).rejects.toThrow(
      'Location search is temporarily unavailable.',
    )
  })

  it('creates a fallback map location', () => {
    expect(createMapFallbackLocation(12.9, 77.6)).toMatchObject({
      id: 'map:12.90000,77.60000',
      label: 'Pinned location',
      addressLookupFailed: true,
      source: 'map',
    })
  })
})

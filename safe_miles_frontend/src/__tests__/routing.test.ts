import { afterEach, describe, expect, it, vi } from 'vitest'

import { fetchRoadRoute } from '../services/routing'

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => payload,
  } as unknown as Response
}

const pickup = { latitude: 12.9719, longitude: 77.6412 }
const destination = { latitude: 12.9352, longitude: 77.6245 }

function osrmPayload() {
  return {
    code: 'Ok',
    routes: [
      {
        distance: 6400,
        duration: 1080,
        geometry: {
          coordinates: [
            [77.6412, 12.9719],
            [77.632, 12.955],
            [77.6245, 12.9352],
          ],
        },
      },
    ],
  }
}

describe('OSRM routing service', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('requests longitude,latitude and maps the GeoJSON path for Leaflet', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(osrmPayload()))
    vi.stubGlobal('fetch', fetchMock)

    const route = await fetchRoadRoute(pickup, destination)

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        '/route/v1/driving/77.6412,12.9719;77.6245,12.9352?',
      ),
      expect.objectContaining({
        headers: { Accept: 'application/json' },
      }),
    )
    expect(route).toEqual({
      coordinates: [
        [12.9719, 77.6412],
        [12.955, 77.632],
        [12.9352, 77.6245],
      ],
      distanceKm: 6.4,
      durationMinutes: 18,
    })
  })

  it('rejects invalid coordinates without calling the route service', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      fetchRoadRoute(
        { latitude: 95, longitude: 77.6412 },
        destination,
      ),
    ).rejects.toThrow('Choose valid locations')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects unsuccessful route responses', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, false, 429))
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchRoadRoute(pickup, destination)).rejects.toThrow(
      'Road route is temporarily unavailable.',
    )
  })

  it('rejects a response without a usable route', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        code: 'NoRoute',
        routes: [],
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchRoadRoute(pickup, destination)).rejects.toThrow(
      'No road route was found',
    )
  })

  it('rejects malformed route geometry', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        code: 'Ok',
        routes: [
          {
            distance: 1000,
            duration: 300,
            geometry: { coordinates: [[77.6412, 95]] },
          },
        ],
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchRoadRoute(pickup, destination)).rejects.toThrow(
      'valid path',
    )
  })
})

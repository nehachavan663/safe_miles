import type { RoadRoute } from '../types'
import type { Coordinate } from '../utils/geo'
import { isValidCoordinate } from '../utils/geo'

const DEFAULT_ROUTING_BASE_URL = 'https://router.project-osrm.org'

interface OsrmRoute {
  distance?: unknown
  duration?: unknown
  geometry?: {
    coordinates?: unknown
  }
}

interface OsrmResponse {
  code?: unknown
  routes?: OsrmRoute[]
}

function getBaseUrl(): string {
  const configured = import.meta.env.VITE_ROUTING_BASE_URL
  const baseUrl =
    (typeof configured === 'string' && configured.trim()) ||
    DEFAULT_ROUTING_BASE_URL
  return baseUrl.replace(/\/+$/, '')
}

function parseRoute(payload: OsrmResponse): RoadRoute {
  if (
    payload.code !== 'Ok' ||
    !Array.isArray(payload.routes) ||
    payload.routes.length === 0
  ) {
    throw new Error('No road route was found between these locations.')
  }

  const route = payload.routes[0]
  const rawCoordinates = route.geometry?.coordinates
  if (!Array.isArray(rawCoordinates) || rawCoordinates.length < 2) {
    throw new Error('The road route response did not include a valid path.')
  }

  const coordinates: Array<[number, number]> = []
  for (const rawCoordinate of rawCoordinates) {
    if (!Array.isArray(rawCoordinate) || rawCoordinate.length < 2) {
      throw new Error('The road route response did not include a valid path.')
    }

    const longitude = Number(rawCoordinate[0])
    const latitude = Number(rawCoordinate[1])
    if (
      !isValidCoordinate({ latitude, longitude })
    ) {
      throw new Error('The road route response included invalid coordinates.')
    }
    coordinates.push([latitude, longitude])
  }

  const distanceMeters = Number(route.distance)
  const durationSeconds = Number(route.duration)
  if (
    !Number.isFinite(distanceMeters) ||
    distanceMeters < 0 ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds < 0
  ) {
    throw new Error('The road route response did not include valid estimates.')
  }

  return {
    coordinates,
    distanceKm: distanceMeters / 1000,
    durationMinutes: Math.round(durationSeconds / 60),
  }
}

export async function fetchRoadRoute(
  pickup: Coordinate,
  destination: Coordinate,
  signal?: AbortSignal,
): Promise<RoadRoute> {
  if (!isValidCoordinate(pickup) || !isValidCoordinate(destination)) {
    throw new Error('Choose valid locations to preview a road route.')
  }

  const params = new URLSearchParams({
    overview: 'full',
    geometries: 'geojson',
    steps: 'false',
  })
  const path = [
    '/route/v1/driving/',
    `${pickup.longitude},${pickup.latitude};`,
    `${destination.longitude},${destination.latitude}`,
  ].join('')
  const url = `${getBaseUrl()}${path}?${params.toString()}`

  let response: Response
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('Road route is temporarily unavailable.')
  }

  if (!response.ok) {
    throw new Error('Road route is temporarily unavailable.')
  }

  let payload: OsrmResponse
  try {
    payload = (await response.json()) as OsrmResponse
  } catch {
    throw new Error('Road route is temporarily unavailable.')
  }

  return parseRoute(payload)
}

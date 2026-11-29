import type { LocationSuggestion, SelectedLocation } from '../types'

const DEFAULT_GEOCODING_BASE_URL = 'https://photon.komoot.io'
const SEARCH_RESULT_LIMIT = 6

interface PhotonFeature {
  geometry?: {
    coordinates?: unknown
  }
  properties?: Record<string, unknown>
}

interface PhotonResponse {
  features?: PhotonFeature[]
}

export interface GeocodingProvider {
  search(query: string, signal?: AbortSignal): Promise<LocationSuggestion[]>
  reverse(
    latitude: number,
    longitude: number,
    signal?: AbortSignal,
  ): Promise<LocationSuggestion | null>
}

function getBaseUrl(): string {
  const configured = import.meta.env.VITE_GEOCODING_BASE_URL
  const baseUrl =
    (typeof configured === 'string' && configured.trim()) ||
    DEFAULT_GEOCODING_BASE_URL
  return baseUrl.replace(/\/+$/, '')
}

function readText(
  properties: Record<string, unknown>,
  key: string,
): string | null {
  const value = properties[key]
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed || null
}

function uniqueParts(parts: Array<string | null>): string[] {
  const seen = new Set<string>()
  const result: string[] = []

  for (const part of parts) {
    if (!part) continue
    const key = part.toLocaleLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(part)
  }

  return result
}

function toSuggestion(
  feature: PhotonFeature,
  index: number,
): LocationSuggestion | null {
  const properties = feature.properties
  const coordinates = feature.geometry?.coordinates

  if (
    !properties ||
    !Array.isArray(coordinates) ||
    coordinates.length < 2
  ) {
    return null
  }

  const longitude = Number(coordinates[0])
  const latitude = Number(coordinates[1])

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null
  }

  const street = readText(properties, 'street')
  const houseNumber = readText(properties, 'housenumber')
  const streetLine = [houseNumber, street].filter(Boolean).join(' ') || null
  const area =
    readText(properties, 'locality') ??
    readText(properties, 'district') ??
    readText(properties, 'city_district')
  const city = readText(properties, 'city') ?? readText(properties, 'county')
  const state = readText(properties, 'state')
  const country = readText(properties, 'country')
  const postcode = readText(properties, 'postcode')
  const name =
    readText(properties, 'name') ??
    street ??
    area ??
    city ??
    'Selected location'

  const labelParts = uniqueParts([name, area, city, state])
  const addressParts = uniqueParts([
    streetLine,
    area,
    city,
    state,
    postcode,
    country,
  ])
  const osmType = readText(properties, 'osm_type')
  const osmId = readText(properties, 'osm_id')

  return {
    id: osmType && osmId ? `${osmType}:${osmId}` : `${latitude},${longitude}:${index}`,
    name,
    label: labelParts.join(', ') || name,
    address: addressParts.join(', ') || name,
    area,
    city,
    state,
    country,
    latitude,
    longitude,
  }
}

function parseFeatures(payload: PhotonResponse): LocationSuggestion[] {
  const features = payload.features
  if (!Array.isArray(features)) return []

  const seen = new Set<string>()
  const results: LocationSuggestion[] = []

  features.forEach((feature, index) => {
    const suggestion = toSuggestion(feature, index)
    if (!suggestion) return
    const key = `${suggestion.latitude.toFixed(5)},${suggestion.longitude.toFixed(5)}:${suggestion.label}`
    if (seen.has(key)) return
    seen.add(key)
    results.push(suggestion)
  })

  return results
}

async function fetchPhoton(
  path: string,
  signal?: AbortSignal,
): Promise<PhotonResponse> {
  const response = await fetch(`${getBaseUrl()}${path}`, {
    headers: { Accept: 'application/json' },
    signal,
  })

  if (!response.ok) {
    throw new Error('Location search is temporarily unavailable.')
  }

  return (await response.json()) as PhotonResponse
}

export const photonGeocodingProvider: GeocodingProvider = {
  async search(query, signal) {
    const normalized = query.trim()
    if (normalized.length < 2) return []

    const params = new URLSearchParams({
      q: normalized,
      limit: String(SEARCH_RESULT_LIMIT),
      lang: 'en',
    })
    const payload = await fetchPhoton(`/api?${params.toString()}`, signal)
    return parseFeatures(payload)
  },

  async reverse(latitude, longitude, signal) {
    const params = new URLSearchParams({
      lat: String(latitude),
      lon: String(longitude),
      limit: '1',
      lang: 'en',
    })
    const payload = await fetchPhoton(`/reverse?${params.toString()}`, signal)
    return parseFeatures(payload)[0] ?? null
  },
}

let activeProvider: GeocodingProvider = photonGeocodingProvider

export function setGeocodingProvider(provider: GeocodingProvider): void {
  activeProvider = provider
}

export function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<LocationSuggestion[]> {
  return activeProvider.search(query, signal)
}

export function reverseGeocode(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<LocationSuggestion | null> {
  return activeProvider.reverse(latitude, longitude, signal)
}

export function createMapFallbackLocation(
  latitude: number,
  longitude: number,
): SelectedLocation {
  return {
    id: `map:${latitude.toFixed(5)},${longitude.toFixed(5)}`,
    name: 'Pinned location',
    label: 'Pinned location',
    address: 'Address lookup unavailable for this point.',
    area: null,
    city: null,
    state: null,
    country: null,
    latitude,
    longitude,
    source: 'map',
    manuallyAdjusted: true,
    addressLookupFailed: true,
  }
}

export async function resolveMapLocation(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<SelectedLocation> {
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new Error('The selected map point is not valid.')
  }

  try {
    const result = await reverseGeocode(latitude, longitude, signal)
    if (result) {
      return {
        ...result,
        latitude,
        longitude,
        source: 'map',
        manuallyAdjusted: true,
        addressLookupFailed: false,
      }
    }
  } catch (error) {
    if (signal?.aborted) throw error
  }

  return createMapFallbackLocation(latitude, longitude)
}

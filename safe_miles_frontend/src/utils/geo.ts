const EARTH_RADIUS_KM = 6371.0088
const DIRECTION_STEP_DEGREES = 45

export const COORDINATE_DECIMAL_PLACES = 6
export const ACCURACY_DECIMAL_PLACES = 2

const DIRECTION_LABELS = [
  { label: 'North', abbreviation: 'N' },
  { label: 'North-east', abbreviation: 'NE' },
  { label: 'East', abbreviation: 'E' },
  { label: 'South-east', abbreviation: 'SE' },
  { label: 'South', abbreviation: 'S' },
  { label: 'South-west', abbreviation: 'SW' },
  { label: 'West', abbreviation: 'W' },
  { label: 'North-west', abbreviation: 'NW' },
] as const

export interface Coordinate {
  latitude: number
  longitude: number
}

export interface TripSummary {
  distanceKm: number
  bearing: number
  direction: string
  directionAbbreviation: string
}

function toRadians(value: number): number {
  return (value * Math.PI) / 180
}

function toDegrees(value: number): number {
  return (value * 180) / Math.PI
}

export function normalizeCoordinate(
  value: number,
  decimalPlaces = COORDINATE_DECIMAL_PLACES,
): number {
  if (!Number.isFinite(value)) return value
  const rounded = Number(value.toFixed(decimalPlaces))
  return Object.is(rounded, -0) ? 0 : rounded
}

export function normalizeAccuracy(value: number): number {
  return normalizeCoordinate(value, ACCURACY_DECIMAL_PLACES)
}

export function isValidCoordinate(coordinate: Coordinate): boolean {
  return (
    Number.isFinite(coordinate.latitude) &&
    Number.isFinite(coordinate.longitude) &&
    coordinate.latitude >= -90 &&
    coordinate.latitude <= 90 &&
    coordinate.longitude >= -180 &&
    coordinate.longitude <= 180
  )
}

export function normalizeBearing(degrees: number): number {
  if (!Number.isFinite(degrees)) return Number.NaN
  return ((degrees % 360) + 360) % 360
}

export function calculateBearing(
  from: Coordinate,
  to: Coordinate,
): number {
  if (!isValidCoordinate(from) || !isValidCoordinate(to)) {
    return Number.NaN
  }

  const fromLatitude = toRadians(from.latitude)
  const toLatitude = toRadians(to.latitude)
  const longitudeDelta = toRadians(to.longitude - from.longitude)

  const y = Math.sin(longitudeDelta) * Math.cos(toLatitude)
  const x =
    Math.cos(fromLatitude) * Math.sin(toLatitude) -
    Math.sin(fromLatitude) *
      Math.cos(toLatitude) *
      Math.cos(longitudeDelta)

  return normalizeBearing(toDegrees(Math.atan2(y, x)))
}

export function calculateDistanceKm(
  from: Coordinate,
  to: Coordinate,
): number {
  if (!isValidCoordinate(from) || !isValidCoordinate(to)) {
    return Number.NaN
  }

  const latitudeDelta = toRadians(to.latitude - from.latitude)
  const longitudeDelta = toRadians(to.longitude - from.longitude)
  const fromLatitude = toRadians(from.latitude)
  const toLatitude = toRadians(to.latitude)

  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitude) *
      Math.cos(toLatitude) *
      Math.sin(longitudeDelta / 2) ** 2

  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function describeDirection(bearing: number): {
  direction: string
  directionAbbreviation: string
} | null {
  const normalized = normalizeBearing(bearing)
  if (!Number.isFinite(normalized)) return null

  const index =
    Math.round(normalized / DIRECTION_STEP_DEGREES) % DIRECTION_LABELS.length
  const direction = DIRECTION_LABELS[index]

  return {
    direction: direction.label,
    directionAbbreviation: direction.abbreviation,
  }
}

export function getTripSummary(
  pickup: Coordinate,
  destination: Coordinate,
): TripSummary | null {
  if (!isValidCoordinate(pickup) || !isValidCoordinate(destination)) {
    return null
  }

  const distanceKm = calculateDistanceKm(pickup, destination)
  const bearing = calculateBearing(pickup, destination)
  const direction = describeDirection(bearing)

  if (!Number.isFinite(distanceKm) || direction === null) {
    return null
  }

  return {
    distanceKm,
    bearing,
    ...direction,
  }
}

export function formatDistanceKm(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    return 'Distance unavailable'
  }
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`
  }
  if (distanceKm < 10) {
    return `${distanceKm.toFixed(1)} km`
  }
  return `${distanceKm.toFixed(0)} km`
}

export function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) {
    return 'Duration unavailable'
  }

  const totalMinutes = Math.max(0, Math.round(minutes))
  if (totalMinutes < 1) {
    return 'Less than a minute'
  }
  if (totalMinutes < 60) {
    return `${totalMinutes} min`
  }

  const hours = Math.floor(totalMinutes / 60)
  const remainingMinutes = totalMinutes % 60
  return remainingMinutes === 0
    ? `${hours} hr`
    : `${hours} hr ${remainingMinutes} min`
}

import { Component, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, TileLayer, useMap } from 'react-leaflet'

import type { LatestTripLocations, Trip, TripLocation } from '../types'
import { formatDateTime } from '../utils/format'

const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

/** Create a coloured circle div-icon for a participant. */
function participantIcon(isCurrentUser: boolean) {
  return L.divIcon({
    className: isCurrentUser
      ? 'location-marker location-marker-self'
      : 'location-marker location-marker-other',
    html: '<span></span>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  })
}

class MapErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="map-fallback" role="alert">
          The map could not load. Location information is still available above.
        </div>
      )
    }
    return this.props.children
  }
}

/** Fit map bounds to visible markers without remounting. */
function MapBoundsController({
  locations,
}: {
  locations: TripLocation[]
}) {
  const map = useMap()
  const fittedRef = useRef(false)

  useEffect(() => {
    if (fittedRef.current || locations.length === 0) return
    const points: [number, number][] = locations.map((loc) => [
      parseFloat(loc.latitude),
      parseFloat(loc.longitude),
    ])
    if (points.length === 1) {
      map.setView(points[0], 15)
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 })
    }
    fittedRef.current = true
  }, [map, locations])

  return null
}

export interface LiveTripMapProps {
  trip: Trip
  currentUserId: string
  latestLocations: LatestTripLocations | null
  isLoading: boolean
}

/**
 * LiveTripMap — renders a Leaflet map with live markers for each participant
 * who has shared their location during an ongoing trip.
 *
 * Uses the LatestTripLocations API response (one location per participant).
 * Markers update in-place without remounting the map.
 */
export function LiveTripMap({
  trip,
  currentUserId,
  latestLocations,
  isLoading,
}: LiveTripMapProps) {
  const locations = latestLocations?.locations ?? []
  const pendingIds = latestLocations?.pending_user_ids ?? []

  // Participant name lookup: driver + passengers from trip.bookings
  const nameMap: Record<string, string> = {
    [trip.driver.id]: `${trip.driver.full_name} (driver)`,
  }
  for (const booking of trip.bookings) {
    nameMap[booking.passenger.id] = booking.passenger.full_name
  }

  const defaultCenter: [number, number] = [
    parseFloat(trip.origin_latitude),
    parseFloat(trip.origin_longitude),
  ]

  return (
    <div className="live-map-wrapper">
      {isLoading && locations.length === 0 ? (
        <div className="loading-row" role="status">
          <span className="spinner" aria-hidden="true" />
          Loading participant locations…
        </div>
      ) : null}

      {!isLoading && locations.length === 0 && pendingIds.length > 0 ? (
        <p className="field-hint">
          No participants have shared their location yet.
        </p>
      ) : null}

      <div className="map-shell" aria-label="Live trip map">
        <MapErrorBoundary>
          <MapContainer
            center={defaultCenter}
            zoom={13}
            scrollWheelZoom
            className="location-map"
          >
            <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} />
            <MapBoundsController locations={locations} />

            {locations.map((loc) => {
              const isSelf = loc.user_id === currentUserId
              const name = loc.user_id
                ? (nameMap[loc.user_id] ?? 'Participant')
                : 'Participant'
              const lat = parseFloat(loc.latitude)
              const lng = parseFloat(loc.longitude)
              if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
              return (
                <Marker
                  key={loc.user_id ?? loc.id}
                  position={[lat, lng]}
                  icon={participantIcon(isSelf)}
                  title={`${name} · updated ${formatDateTime(loc.recorded_at)}`}
                />
              )
            })}
          </MapContainer>
        </MapErrorBoundary>
      </div>

      {/* Legend */}
      {locations.length > 0 ? (
        <ul className="live-map-legend" aria-label="Participant locations">
          {locations.map((loc) => {
            const name = loc.user_id
              ? (nameMap[loc.user_id] ?? 'Participant')
              : 'Participant'
            const isSelf = loc.user_id === currentUserId
            return (
              <li key={loc.user_id ?? loc.id} className="live-map-legend-row">
                <span
                  className={`legend-dot ${isSelf ? 'legend-dot-self' : 'legend-dot-other'}`}
                  aria-hidden="true"
                />
                <span>
                  {name}
                  {isSelf ? ' (you)' : ''}
                </span>
                <span className="field-hint">
                  Updated {formatDateTime(loc.recorded_at)}
                </span>
              </li>
            )
          })}
          {pendingIds.map((uid) => (
            <li key={uid} className="live-map-legend-row">
              <span className="legend-dot legend-dot-pending" aria-hidden="true" />
              <span className="field-hint">
                {nameMap[uid] ?? 'Participant'} — not sharing yet
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

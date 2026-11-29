import { Component, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import L from 'leaflet'
import {
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet'

import type { MapSelectionTarget } from '../hooks/useMapLocationPicker'
import type { RoadRoute, SelectedLocation } from '../types'

const DEFAULT_CENTER: [number, number] = [12.9716, 77.5946]
const DEFAULT_ZOOM = 12
const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

const pickupIcon = L.divIcon({
  className: 'location-marker location-marker-pickup',
  html: '<span></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
})

const destinationIcon = L.divIcon({
  className: 'location-marker location-marker-destination',
  html: '<span></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
})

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
          The map could not load. You can still search for locations above and
          enter your trip details.
        </div>
      )
    }

    return this.props.children
  }
}

function MapViewport({
  pickup,
  destination,
  route,
}: {
  pickup: SelectedLocation | null
  destination: SelectedLocation | null
  route: RoadRoute | null
}) {
  const map = useMap()
  const pickupLatitude = pickup?.latitude
  const pickupLongitude = pickup?.longitude
  const destinationLatitude = destination?.latitude
  const destinationLongitude = destination?.longitude
  const routeCoordinates = route?.coordinates

  useEffect(() => {
    if (routeCoordinates && routeCoordinates.length >= 2) {
      map.fitBounds(L.latLngBounds(routeCoordinates), {
        padding: [40, 40],
        maxZoom: 15,
      })
      return
    }

    const points: Array<[number, number]> = []

    if (pickupLatitude !== undefined && pickupLongitude !== undefined) {
      points.push([pickupLatitude, pickupLongitude])
    }
    if (
      destinationLatitude !== undefined &&
      destinationLongitude !== undefined
    ) {
      points.push([destinationLatitude, destinationLongitude])
    }

    if (points.length === 2) {
      map.fitBounds(L.latLngBounds(points), {
        padding: [40, 40],
        maxZoom: 15,
      })
      return
    }

    if (points.length === 1) {
      map.setView(points[0], Math.max(map.getZoom(), 13))
    }
  }, [
    map,
    pickupLatitude,
    pickupLongitude,
    destinationLatitude,
    destinationLongitude,
    routeCoordinates,
  ])

  return null
}

function MapClickHandler({
  activeTarget,
  onSelect,
  disabled,
}: {
  activeTarget: MapSelectionTarget
  onSelect: (
    target: MapSelectionTarget,
    latitude: number,
    longitude: number,
  ) => void
  disabled: boolean
}) {
  useMapEvents({
    click(event) {
      if (!disabled) {
        onSelect(activeTarget, event.latlng.lat, event.latlng.lng)
      }
    },
  })

  return null
}

interface LocationMapPickerProps {
  pickup: SelectedLocation | null
  destination: SelectedLocation | null
  activeTarget: MapSelectionTarget
  onActiveTargetChange: (target: MapSelectionTarget) => void
  onSelect: (
    target: MapSelectionTarget,
    latitude: number,
    longitude: number,
  ) => void
  isResolving?: boolean
  route?: RoadRoute | null
  isRouteLoading?: boolean
  routeError?: string | null
  disabled?: boolean
}

export function LocationMapPicker({
  pickup,
  destination,
  activeTarget,
  onActiveTargetChange,
  onSelect,
  isResolving = false,
  route = null,
  isRouteLoading = false,
  routeError = null,
  disabled = false,
}: LocationMapPickerProps) {
  const [tileError, setTileError] = useState(false)

  return (
    <div className="location-map-picker">
      <div className="location-map-toolbar">
        <div>
          <p className="field-label">Pin your route on the map</p>
          <p className="field-hint">
            Click the map or drag a pin. Map selections are reverse-geocoded
            when possible.
          </p>
        </div>
        <div
          className="map-target-toggle"
          role="group"
          aria-label="Map selection target"
        >
          <button
            type="button"
            className={activeTarget === 'pickup' ? 'is-active' : undefined}
            aria-pressed={activeTarget === 'pickup'}
            onClick={() => onActiveTargetChange('pickup')}
            disabled={disabled}
          >
            Pickup
          </button>
          <button
            type="button"
            className={
              activeTarget === 'destination' ? 'is-active' : undefined
            }
            aria-pressed={activeTarget === 'destination'}
            onClick={() => onActiveTargetChange('destination')}
            disabled={disabled}
          >
            Destination
          </button>
        </div>
      </div>

      {isResolving ? (
        <p className="map-resolving" role="status">
          <span className="spinner" aria-hidden="true" />
          Updating the selected address…
        </p>
      ) : null}

      {isRouteLoading ? (
        <p className="map-route-status" role="status">
          <span className="spinner" aria-hidden="true" />
          Calculating the road route…
        </p>
      ) : routeError ? (
        <p className="map-route-status map-route-status-error" role="status">
          {routeError} Showing a straight-line preview.
        </p>
      ) : null}

      <div className="map-shell">
        <MapErrorBoundary>
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={DEFAULT_ZOOM}
            scrollWheelZoom
            className="location-map"
          >
            <TileLayer
              url={OSM_TILE_URL}
              attribution={OSM_ATTRIBUTION}
              eventHandlers={{ tileerror: () => setTileError(true) }}
            />
            <MapViewport
              pickup={pickup}
              destination={destination}
              route={route}
            />
            <MapClickHandler
              activeTarget={activeTarget}
              onSelect={onSelect}
              disabled={disabled}
            />

            {route && route.coordinates.length >= 2 ? (
              <Polyline
                positions={route.coordinates}
                pathOptions={{
                  color: '#2563EB',
                  weight: 5,
                  opacity: 0.85,
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />
            ) : routeError && pickup && destination ? (
              <Polyline
                positions={[
                  [pickup.latitude, pickup.longitude],
                  [destination.latitude, destination.longitude],
                ]}
                pathOptions={{
                  color: '#2563EB',
                  weight: 3,
                  opacity: 0.65,
                  dashArray: '8 10',
                }}
              />
            ) : null}

            {pickup ? (
              <Marker
                position={[pickup.latitude, pickup.longitude]}
                icon={pickupIcon}
                draggable={!disabled}
                title={`Pickup: ${pickup.label}`}
                eventHandlers={{
                  dragend: (event) => {
                    const point = (event.target as L.Marker).getLatLng()
                    onSelect('pickup', point.lat, point.lng)
                  },
                }}
              />
            ) : null}

            {destination ? (
              <Marker
                position={[destination.latitude, destination.longitude]}
                icon={destinationIcon}
                draggable={!disabled}
                title={`Destination: ${destination.label}`}
                eventHandlers={{
                  dragend: (event) => {
                    const point = (event.target as L.Marker).getLatLng()
                    onSelect('destination', point.lat, point.lng)
                  },
                }}
              />
            ) : null}
          </MapContainer>
        </MapErrorBoundary>

        {tileError ? (
          <p className="map-warning" role="status">
            Some map tiles could not load. Location search and coordinates still
            work.
          </p>
        ) : null}
      </div>

      <p className="map-attribution-note">
        Map data © OpenStreetMap contributors. Place search is provided by
        Photon. Route previews are provided by OSRM.
      </p>
    </div>
  )
}

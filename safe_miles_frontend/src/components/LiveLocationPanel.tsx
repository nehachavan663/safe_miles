import { useCallback, useEffect, useRef, useState } from 'react'

import { Alert } from '../components/Alert'
import { LiveTripMap } from '../components/LiveTripMap'
import { MapPinIcon, ShieldIcon } from '../components/Icons'
import { useAuth } from '../hooks/useAuth'
import { useGpsTracking } from '../hooks/useGpsTracking'
import { useToast } from '../hooks/useToast'
import { getApiErrorMessage } from '../services/api'
import { fetchLatestTripLocations, shareTripLocation } from '../services/safety'
import { GPS_CONFIG } from '../utils/gpsConfig'
import type { LatestTripLocations, Trip } from '../types'

type TrackingSection = 'expanded' | 'collapsed'

interface LiveLocationPanelProps {
  trip: Trip
  onStop?: () => void
}

/**
 * LiveLocationPanel — location-sharing controls and live map for an ongoing trip.
 *
 * Shows in RideRequests for participants of an in_progress trip.
 * Manages GPS watcher lifecycle, throttled backend updates, and map polling.
 * Cleaned up automatically when trip ends or component unmounts.
 */
export function LiveLocationPanel({ trip, onStop }: LiveLocationPanelProps) {
  const { user } = useAuth()
  const { notify } = useToast()

  const [isSharing, setIsSharing] = useState(false)
  const [latestLocations, setLatestLocations] =
    useState<LatestTripLocations | null>(null)
  const [mapLoading, setMapLoading] = useState(false)
  const [mapError, setMapError] = useState('')
  const [section, setSection] = useState<TrackingSection>('expanded')

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const isMountedRef = useRef(true)
  const submitBusyRef = useRef(false)

  // ── GPS submission callback ────────────────────────────────────────────────
  const handlePosition = useCallback(
    async (pos: { latitude: number; longitude: number; accuracy: number | null }) => {
      if (submitBusyRef.current || trip.status !== 'in_progress') return
      submitBusyRef.current = true
      try {
        await shareTripLocation(trip.id, pos.latitude, pos.longitude, pos.accuracy)
      } catch {
        // Non-fatal: network hiccup. The watcher will retry on next accepted fix.
      } finally {
        submitBusyRef.current = false
      }
    },
    [trip.id, trip.status],
  )

  const { status: gpsStatus, startTracking, stopTracking, errorMessage } =
    useGpsTracking({
      onPosition: handlePosition,
      enabled: isSharing && trip.status === 'in_progress',
    })

  // ── Map polling ───────────────────────────────────────────────────────────
  const fetchLatest = useCallback(async () => {
    if (!isMountedRef.current) return
    try {
      const data = await fetchLatestTripLocations(trip.id)
      if (isMountedRef.current) {
        setLatestLocations(data)
        setMapError('')
      }
    } catch (err) {
      if (isMountedRef.current) {
        setMapError(getApiErrorMessage(err, 'Could not refresh locations.'))
      }
    }
  }, [trip.id])

  // Start polling when trip is in_progress
  useEffect(() => {
    if (trip.status !== 'in_progress') return

    setMapLoading(true)
    fetchLatest().finally(() => {
      if (isMountedRef.current) setMapLoading(false)
    })

    pollTimerRef.current = setInterval(fetchLatest, GPS_CONFIG.POLL_INTERVAL_MS)

    return () => {
      if (pollTimerRef.current !== null) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
    }
  }, [trip.status, fetchLatest])

  // Stop everything when trip ends
  useEffect(() => {
    if (trip.status !== 'in_progress') {
      setIsSharing(false)
      stopTracking()
      if (pollTimerRef.current !== null) {
        clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
    }
  }, [trip.status, stopTracking])

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      if (pollTimerRef.current !== null) clearInterval(pollTimerRef.current)
    }
  }, [])

  function handleStartSharing() {
    if (!('geolocation' in navigator)) {
      notify(
        'GPS is not available in this browser. Use a modern browser over HTTPS.',
        'error',
      )
      return
    }
    setIsSharing(true)
    startTracking()
  }

  function handleStopSharing() {
    setIsSharing(false)
    stopTracking()
    notify('Location sharing stopped.', 'success')
    onStop?.()
  }

  if (trip.status !== 'in_progress') return null

  const statusLabel: Record<typeof gpsStatus, string> = {
    idle: 'Not sharing',
    requesting: 'Requesting GPS permission…',
    active: 'Sharing location',
    denied: 'Permission denied',
    unavailable: 'GPS unavailable',
    error: 'GPS error',
    stopped: 'Sharing stopped',
  }

  return (
    <section className="card u-mt-4" aria-label="Live location sharing">
      <div className="card-header">
        <div>
          <h3 className="card-title">
            <MapPinIcon width={16} height={16} />
            Live location
          </h3>
          <p className="card-description">
            Share your GPS location with other trip participants while this trip
            is ongoing.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-expanded={section === 'expanded'}
          onClick={() =>
            setSection((s) => (s === 'expanded' ? 'collapsed' : 'expanded'))
          }
        >
          {section === 'expanded' ? 'Hide' : 'Show'}
        </button>
      </div>

      {section === 'expanded' ? (
        <>
          {/* GPS status row */}
          <div className="gps-status-row u-mt-3">
            <span
              className={`gps-status-dot gps-status-${gpsStatus}`}
              aria-hidden="true"
            />
            <span className="field-hint">{statusLabel[gpsStatus]}</span>

            {!isSharing ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleStartSharing}
              >
                Start sharing
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleStopSharing}
              >
                Stop sharing
              </button>
            )}
          </div>

          {/* GPS error / permission message */}
          {errorMessage ? (
            <div className="u-mt-3">
              <Alert variant="error">{errorMessage}</Alert>
            </div>
          ) : null}

          {gpsStatus === 'denied' ? (
            <p className="field-hint u-mt-2">
              <ShieldIcon width={13} height={13} /> To enable location, open your
              browser settings → Site Permissions → Location and allow this site.
            </p>
          ) : null}

          {/* Map error */}
          {mapError ? (
            <div className="u-mt-3">
              <Alert variant="error">{mapError}</Alert>
            </div>
          ) : null}

          {/* Live map */}
          {user ? (
            <div className="u-mt-4">
              <LiveTripMap
                trip={trip}
                currentUserId={user.id}
                latestLocations={latestLocations}
                isLoading={mapLoading}
              />
            </div>
          ) : null}

          <p className="field-hint u-mt-3">
            Only confirmed participants can see shared locations. Location data
            is not retained after the trip ends.
          </p>
        </>
      ) : null}
    </section>
  )
}

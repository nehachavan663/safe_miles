import { useCallback, useEffect, useRef, useState } from 'react'

import { normalizeAccuracy, normalizeCoordinate } from '../utils/geo'
import { GPS_CONFIG } from '../utils/gpsConfig'

/** Haversine great-circle distance in metres between two lat/lng pairs. */
function haversineMetres(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6_371_000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export type GpsStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'error'
  | 'stopped'

export interface GpsPosition {
  latitude: number
  longitude: number
  accuracy: number | null
  timestamp: number
}

export interface UseGpsTrackingOptions {
  /**
   * Called with each accepted position (after distance/time throttling).
   * The caller is responsible for submitting it to the backend.
   */
  onPosition: (position: GpsPosition) => void
  /** Whether tracking should be active. When false, any active watcher is cleared. */
  enabled: boolean
}

export interface UseGpsTrackingResult {
  status: GpsStatus
  currentPosition: GpsPosition | null
  /** Start the GPS watcher (requests permission if needed). */
  startTracking: () => void
  /** Explicitly stop the GPS watcher. */
  stopTracking: () => void
  errorMessage: string | null
}

/**
 * useGpsTracking — browser Geolocation API wrapper for Safe Miles live tracking.
 *
 * Uses watchPosition() with a single watcher per mount.
 * Throttles position updates to avoid excessive backend writes:
 *   - Minimum distance: GPS_CONFIG.UPDATE_DISTANCE_METRES
 *   - Minimum interval: GPS_CONFIG.MIN_UPDATE_INTERVAL_MS
 * Clears the watcher on unmount and when `enabled` becomes false.
 */
export function useGpsTracking({
  onPosition,
  enabled,
}: UseGpsTrackingOptions): UseGpsTrackingResult {
  const [status, setStatus] = useState<GpsStatus>('idle')
  const [currentPosition, setCurrentPosition] = useState<GpsPosition | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Refs so callbacks never become stale without re-creating the watcher
  const watchIdRef = useRef<number | null>(null)
  const lastAcceptedRef = useRef<GpsPosition | null>(null)
  const lastSentAtRef = useRef<number>(0)
  const onPositionRef = useRef(onPosition)
  useEffect(() => {
    onPositionRef.current = onPosition
  }, [onPosition])

  const clearWatch = useCallback(() => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
    }
  }, [])

  const stopTracking = useCallback(() => {
    clearWatch()
    setStatus('stopped')
  }, [clearWatch])

  const startTracking = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('unavailable')
      setErrorMessage(
        'Your browser does not support GPS location. Try a modern browser over HTTPS.',
      )
      return
    }

    // Avoid creating a second watcher if one is already active
    if (watchIdRef.current !== null) return

    setStatus('requesting')
    setErrorMessage(null)

    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const latitude = normalizeCoordinate(pos.coords.latitude)
        const longitude = normalizeCoordinate(pos.coords.longitude)
        const accuracy = Number.isFinite(pos.coords.accuracy)
          ? normalizeAccuracy(pos.coords.accuracy)
          : null
        const now = pos.timestamp

        const incoming: GpsPosition = {
          latitude,
          longitude,
          accuracy: accuracy ?? null,
          timestamp: now,
        }

        setCurrentPosition(incoming)
        setStatus('active')
        setErrorMessage(null)

        // --- Throttle logic ---
        const timeSinceLast = now - lastSentAtRef.current
        if (timeSinceLast < GPS_CONFIG.MIN_UPDATE_INTERVAL_MS) return

        if (lastAcceptedRef.current !== null) {
          const dist = haversineMetres(
            lastAcceptedRef.current.latitude,
            lastAcceptedRef.current.longitude,
            latitude,
            longitude,
          )
          if (dist < GPS_CONFIG.UPDATE_DISTANCE_METRES) return
        }

        lastAcceptedRef.current = incoming
        lastSentAtRef.current = now
        onPositionRef.current(incoming)
      },
      (err) => {
        // Error codes: 1 = PERMISSION_DENIED, 2 = POSITION_UNAVAILABLE, 3 = TIMEOUT
        if (err.code === 1) {
          setStatus('denied')
          setErrorMessage(
            'Location access was denied. Enable location in your browser settings and try again.',
          )
          clearWatch()
        } else if (err.code === 2) {
          setStatus('error')
          setErrorMessage('GPS signal is unavailable. Move to an open area and retry.')
        } else {
          // TIMEOUT (3) — keep watching; signal may return
          setStatus('error')
          setErrorMessage('Location request timed out. Waiting for GPS signal…')
        }
      },
      GPS_CONFIG.GEOLOCATION_OPTIONS,
    )

    watchIdRef.current = id
  }, [clearWatch])

  // Stop tracking when `enabled` flips to false
  useEffect(() => {
    if (!enabled) {
      clearWatch()
      if (status === 'active' || status === 'requesting') {
        setStatus('stopped')
      }
    }
  }, [enabled, status, clearWatch])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearWatch()
    }
  }, [clearWatch])

  return { status, currentPosition, startTracking, stopTracking, errorMessage }
}

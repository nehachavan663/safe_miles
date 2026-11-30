/**
 * GPS tracking configuration constants.
 *
 * Centralised so thresholds are never scattered across components.
 *
 * UPDATE_DISTANCE_METRES: ignore a new GPS fix if the user moved less than
 *   this distance since the last accepted fix. Avoids excessive DB writes
 *   when the user is stationary or the GPS drifts by a few metres.
 *
 * MIN_UPDATE_INTERVAL_MS: minimum wall-clock time between backend updates
 *   regardless of distance. Prevents flooding even when the user is moving fast.
 *
 * POLL_INTERVAL_MS: how often the map refreshes other participants' locations
 *   during an ongoing trip using the /latest endpoint.
 *
 * GEOLOCATION_OPTIONS: options passed to watchPosition().
 */

export const GPS_CONFIG = {
  UPDATE_DISTANCE_METRES: 20,
  MIN_UPDATE_INTERVAL_MS: 15_000, // 15 seconds
  POLL_INTERVAL_MS: 10_000,       // 10 seconds
  GEOLOCATION_OPTIONS: {
    enableHighAccuracy: true,
    timeout: 15_000,
    maximumAge: 5_000,
  } satisfies PositionOptions,
} as const

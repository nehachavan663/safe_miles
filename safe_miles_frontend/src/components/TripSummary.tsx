import { ArrowRightIcon, RouteIcon } from './Icons'
import type { RoadRoute, SelectedLocation } from '../types'
import {
  formatDistanceKm,
  formatDurationMinutes,
  getTripSummary,
} from '../utils/geo'

interface TripSummaryProps {
  pickup: SelectedLocation | null
  destination: SelectedLocation | null
  route?: RoadRoute | null
  isRouteLoading?: boolean
  routeError?: string | null
}

export function TripSummary({
  pickup,
  destination,
  route = null,
  isRouteLoading = false,
  routeError = null,
}: TripSummaryProps) {
  if (!pickup || !destination) return null

  const summary = getTripSummary(pickup, destination)
  if (!summary) return null

  const badgeLabel = route
    ? 'Road route'
    : isRouteLoading
      ? 'Calculating route'
      : 'Straight-line estimate'

  return (
    <section className="trip-summary" aria-live="polite">
      <div className="trip-summary-head">
        <span>
          <RouteIcon width={16} height={16} />
          Trip preview
        </span>
        <span
          className={
            route ? 'badge badge-primary' : 'badge badge-neutral'
          }
        >
          {badgeLabel}
        </span>
      </div>

      <div className="trip-summary-route">
        <div>
          <span className="trip-summary-label">Pickup</span>
          <strong>{pickup.name}</strong>
          <span>{pickup.address}</span>
        </div>
        <ArrowRightIcon width={18} height={18} />
        <div>
          <span className="trip-summary-label">Destination</span>
          <strong>{destination.name}</strong>
          <span>{destination.address}</span>
        </div>
      </div>

      <div className="trip-summary-stats">
        <span>
          <strong>{formatDistanceKm(summary.distanceKm)}</strong> straight-line
        </span>
        {route ? (
          <>
            <span>
              <strong>{formatDistanceKm(route.distanceKm)}</strong> by road
            </span>
            <span>
              <strong>{formatDurationMinutes(route.durationMinutes)}</strong>{' '}
              estimated drive
            </span>
          </>
        ) : null}
        <span>
          Heading <strong>{summary.direction}</strong> (
          {summary.directionAbbreviation})
        </span>
      </div>

      <p className="field-hint">
        {route
          ? 'Road distance and drive time are estimated by OSRM. Traffic and temporary closures are not included.'
          : routeError
            ? 'Road route unavailable. The map shows a dashed straight-line preview instead.'
            : isRouteLoading
              ? 'Calculating the road route between your selected points…'
              : 'Direction is the initial bearing between the selected points. Actual road distance and travel time may differ.'}
      </p>
    </section>
  )
}

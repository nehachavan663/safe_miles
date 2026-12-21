import type { ReactNode } from 'react'

import {
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  MapPinIcon,
  ShieldIcon,
  SparklesIcon,
  StarIcon,
} from './Icons'
import type { Ride, RideDriver, RideMatch } from '../types'
import { formatCurrency, formatDateTime } from '../utils/format'
import { formatVehicleDetails } from '../utils/vehicles'

function rideStatusClass(status: string): string {
  if (status === 'scheduled') return 'badge badge-live'
  if (status === 'cancelled') return 'badge badge-error'
  if (status === 'completed') return 'badge badge-neutral'
  return 'badge badge-primary'
}

function driverRatingLabel(driver: RideDriver): string {
  if (
    driver.average_rating != null &&
    driver.rating_count != null &&
    driver.rating_count > 0
  ) {
    const reviews =
      driver.rating_count === 1
        ? '1 review'
        : `${driver.rating_count} reviews`
    return `${driver.average_rating.toFixed(1)} · ${reviews}`
  }
  return 'Not rated yet'
}

function completedTripLabel(count: number): string {
  return `${count} completed ${count === 1 ? 'trip' : 'trips'}`
}

export function RideCard({
  ride,
  footer,
  note,
}: {
  ride: Ride | RideMatch
  footer?: ReactNode
  note?: string
}) {
  const match = 'ride_id' in ride ? ride : null

  return (
    <article className="ride-card">
      <div className="ride-card-head">
        <span className="badge badge-primary">
          <ShieldIcon width={12} height={12} />
          {ride.women_only ? 'Women only' : 'Open ride'}
        </span>
        <span className={rideStatusClass(ride.status)}>
          {ride.status.replace('_', ' ')}
        </span>
      </div>

      <h3 className="ride-route">
        <span>{ride.origin_name}</span>
        <ArrowRightIcon width={16} height={16} />
        <span>{ride.destination_name}</span>
      </h3>

      <p className="ride-meta">
        <CalendarIcon width={14} height={14} />
        {formatDateTime(ride.departure_time)}
      </p>
      <p className="ride-meta">
        <MapPinIcon width={14} height={14} />
        {formatVehicleDetails(ride.vehicle_make, ride.vehicle_type)}
        {ride.vehicle_plate ? ` · ${ride.vehicle_plate}` : ''}
      </p>
      {ride.pickup_distance_km != null || ride.destination_distance_km != null ? (
        <p className="ride-meta ride-distance">
          <MapPinIcon width={14} height={14} />
          {ride.pickup_distance_km != null
            ? `Pickup ${ride.pickup_distance_km.toFixed(1)} km away`
            : 'Pickup distance unavailable'}
          {ride.destination_distance_km != null
            ? ` · Destination ${ride.destination_distance_km.toFixed(1)} km away`
            : ''}
        </p>
      ) : null}

      <div className="ride-stats">
        <span>
          <strong>{ride.available_seats}</strong>{' '}
          {ride.available_seats === 1 ? 'seat' : 'seats'} available
        </span>
        <span className="ride-price">
          {ride.total_price != null ? (
            <span className="ride-price-total">
              {formatCurrency(ride.total_price)}
              <small> total</small>
            </span>
          ) : null}
          <span>
            {formatCurrency(ride.price_per_seat)}
            <small> / seat</small>
          </span>
        </span>
      </div>

      <p className="ride-driver">
        Offered by <strong>{ride.driver.full_name}</strong> (@
        {ride.driver.username})
        {ride.driver.is_verified ? (
          <span className="badge badge-live">Verified</span>
        ) : null}
      </p>

      {ride.driver.rating_count != null ||
      ride.driver.completed_trips != null ? (
        <div className="ride-trust">
          <span>
            <StarIcon width={13} height={13} />
            {driverRatingLabel(ride.driver)}
          </span>
          {ride.driver.completed_trips != null ? (
            <span>
              <CheckIcon width={13} height={13} />
              {completedTripLabel(ride.driver.completed_trips)}
            </span>
          ) : null}
        </div>
      ) : null}

      {match ? (
        <div className="ride-match-summary">
          <p className="ride-match-score">
            <SparklesIcon width={14} height={14} />
            {match.match_rank ? `#${match.match_rank} · ` : ''}
            {Math.round(match.compatibility_score)}% compatibility
          </p>
          <ul>
            {match.explanations.slice(0, 3).map((explanation, index) => (
              <li key={`${match.ride_id}-${index}`}>{explanation}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {note ? <p className="ride-note">{note}</p> : null}

      {footer ? <div className="ride-actions">{footer}</div> : null}
    </article>
  )
}

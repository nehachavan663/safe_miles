import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { Alert } from '../components/Alert'
import {
  ArrowLeftIcon,
  CalendarIcon,
  MapPinIcon,
  ShieldIcon,
} from '../components/Icons'
import { LocationMapPicker } from '../components/LocationMapPicker'
import { TripSummary } from '../components/TripSummary'
import { useToast } from '../hooks/useToast'
import { useRoutePreview } from '../hooks/useRoutePreview'
import { getApiErrorMessage } from '../services/api'
import { completeTrip, fetchTrip, startTrip } from '../services/trips'
import type { SelectedLocation, Trip } from '../types'
import { formatCurrency, formatDateTime } from '../utils/format'

function toLocation(
  trip: Trip,
  key: 'origin' | 'destination',
): SelectedLocation {
  return {
    id: `trip-${key}-${trip.id}`,
    name: trip[`${key}_name`],
    label: trip[`${key}_name`],
    address: trip[`${key}_name`],
    area: null,
    city: null,
    state: null,
    country: null,
    latitude: Number(trip[`${key}_latitude`]),
    longitude: Number(trip[`${key}_longitude`]),
    source: 'map',
  }
}

export default function TripDetails() {
  const { rideId = '' } = useParams()
  const { notify } = useToast()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [isActing, setIsActing] = useState(false)

  useEffect(() => {
    let active = true
    fetchTrip(rideId)
      .then((data) => {
        if (active) {
          setTrip(data)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiErrorMessage(requestError, 'We could not load this trip.'))
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [rideId])

  const pickup = trip ? toLocation(trip, 'origin') : null
  const destination = trip ? toLocation(trip, 'destination') : null
  const {
    route,
    isLoading: isRouteLoading,
    error: routeError,
  } = useRoutePreview(pickup, destination)

  async function transition(action: 'start' | 'complete') {
    if (!trip || isActing) return
    setIsActing(true)
    setActionError('')
    try {
      const updated = action === 'start'
        ? await startTrip(trip.id)
        : await completeTrip(trip.id)
      setTrip(updated)
      notify(
        action === 'start' ? 'Trip started.' : 'Trip completed.',
        'success',
      )
    } catch (requestError) {
      setActionError(
        getApiErrorMessage(requestError, 'We could not update this trip.'),
      )
    } finally {
      setIsActing(false)
    }
  }

  if (isLoading) {
    return (
      <div className="card">
        <div className="loading-row">
          <span className="spinner" aria-hidden="true" />
          Loading trip details…
        </div>
      </div>
    )
  }

  if (error || !trip) {
    return (
      <div>
        <Alert variant="error" title="Trip unavailable">
          {error || 'This trip is not available.'}
        </Alert>
        <Link to="/trips" className="btn btn-secondary u-mt-4">
          <ArrowLeftIcon width={15} height={15} />
          Back to My Trips
        </Link>
      </div>
    )
  }

  const passengerCount = trip.bookings.filter(
    (booking) => booking.status !== 'cancelled',
  ).length

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">Trip details</span>
          <h1 className="page-title">
            {trip.origin_name} → {trip.destination_name}
          </h1>
          <p className="page-description">
            Review the route, participants and booking details for this trip.
          </p>
        </div>
        <Link to="/trips" className="btn btn-secondary">
          <ArrowLeftIcon width={15} height={15} />
          My Trips
        </Link>
      </div>

      {actionError ? (
        <div className="u-mt-5">
          <Alert variant="error" title="Could not update trip">
            {actionError}
          </Alert>
        </div>
      ) : null}

      <div className="ride-page-grid u-mt-6">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Journey</h2>
              <p className="card-description">Route and timing for this trip.</p>
            </div>
            <CalendarIcon width={20} height={20} />
          </div>
          <div className="modal-ride-summary u-mt-4">
            <p className="ride-meta">
              <CalendarIcon width={14} height={14} />
              {formatDateTime(trip.departure_time)}
            </p>
            <p className="ride-meta">
              <ShieldIcon width={14} height={14} />
              Status: {trip.status.replace('_', ' ')}
            </p>
            {trip.started_at ? (
              <p className="ride-meta">Started {formatDateTime(trip.started_at)}</p>
            ) : null}
            {trip.completed_at ? (
              <p className="ride-meta">
                Completed {formatDateTime(trip.completed_at)}
              </p>
            ) : null}
            <p className="ride-meta">
              <MapPinIcon width={14} height={14} />
              {trip.vehicle_model ?? 'Vehicle not provided'}
              {trip.vehicle_plate ? ` · ${trip.vehicle_plate}` : ''}
            </p>
          </div>
          <TripSummary
            pickup={pickup}
            destination={destination}
            route={route}
            isRouteLoading={isRouteLoading}
            routeError={routeError}
          />
          <LocationMapPicker
            pickup={pickup}
            destination={destination}
            activeTarget="pickup"
            onActiveTargetChange={() => undefined}
            onSelect={() => undefined}
            isResolving={false}
            route={route}
            isRouteLoading={isRouteLoading}
            routeError={routeError}
            disabled
          />
          {trip.viewer_role === 'driver' && trip.status === 'scheduled' ? (
            <div className="request-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={isActing}
                onClick={() => void transition('start')}
              >
                Start Trip
              </button>
            </div>
          ) : null}
          {trip.viewer_role === 'driver' && trip.status === 'in_progress' ? (
            <div className="request-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={isActing}
                onClick={() => void transition('complete')}
              >
                Complete Trip
              </button>
            </div>
          ) : null}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Participants</h2>
              <p className="card-description">
                Driver and passengers on this trip.
              </p>
            </div>
            <ShieldIcon width={20} height={20} />
          </div>
          <dl className="request-details u-mt-4">
            <div>
              <dt>Driver</dt>
              <dd>
                {trip.driver.full_name} (@{trip.driver.username})
              </dd>
            </div>
            <div>
              <dt>Confirmed passengers</dt>
              <dd>{passengerCount}</dd>
            </div>
            <div>
              <dt>Your seats</dt>
              <dd>{trip.your_booking?.seats_booked ?? '—'}</dd>
            </div>
            <div>
              <dt>Price per seat</dt>
              <dd>{formatCurrency(trip.price_per_seat)}</dd>
            </div>
            <div>
              <dt>Total booked</dt>
              <dd>
                {formatCurrency(
                  trip.your_booking?.total_price ??
                    trip.bookings.reduce(
                      (sum, booking) => sum + Number(booking.total_price),
                      0,
                    ),
                )}
              </dd>
            </div>
          </dl>

          <hr className="divider" />
          <ul className="account-health-list">
            {trip.bookings.map((booking) => (
              <li key={booking.id} className="health-row">
                <span className="health-label">
                  {booking.passenger.full_name} · {booking.seats_booked} seat
                  {booking.seats_booked === 1 ? '' : 's'}
                </span>
                <span className="health-status">{booking.status}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

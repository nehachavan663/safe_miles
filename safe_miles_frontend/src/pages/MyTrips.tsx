import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../components/Alert'
import {
  ArrowRightIcon,
  CalendarIcon,
  MapPinIcon,
  RouteIcon,
  ShieldIcon,
} from '../components/Icons'
import { getApiErrorMessage } from '../services/api'
import { completeTrip, fetchTrips, startTrip } from '../services/trips'
import { useToast } from '../hooks/useToast'
import type { Trip } from '../types'
import { formatCurrency, formatDateTime } from '../utils/format'

type TripSection = 'upcoming' | 'active' | 'completed' | 'cancelled'

const sections: Array<{ id: TripSection; label: string }> = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
]

function statusLabel(trip: Trip): string {
  if (trip.status === 'in_progress') return 'started'
  if (
    trip.status === 'cancelled' ||
    trip.your_booking?.status === 'cancelled'
  ) {
    return 'cancelled'
  }
  return trip.status
}

function statusClass(status: string): string {
  if (status === 'completed') return 'badge badge-live'
  if (status === 'started') return 'badge badge-soon'
  if (status === 'cancelled') return 'badge badge-error'
  return 'badge badge-primary'
}

function sectionFor(trip: Trip): TripSection {
  const status = statusLabel(trip)
  if (status === 'cancelled') return 'cancelled'
  if (status === 'completed') return 'completed'
  if (status === 'started') return 'active'
  return 'upcoming'
}

function bookedSeats(trip: Trip): number {
  if (trip.viewer_role === 'passenger') {
    return trip.your_booking?.seats_booked ?? 0
  }
  return trip.bookings
    .filter((booking) => booking.status !== 'cancelled')
    .reduce((total, booking) => total + booking.seats_booked, 0)
}

export default function MyTrips() {
  const { notify } = useToast()
  const [trips, setTrips] = useState<Trip[]>([])
  const [activeSection, setActiveSection] = useState<TripSection>('upcoming')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({})
  const busyRef = useRef<Record<string, boolean>>({})

  const load = useCallback(async () => {
    try {
      setTrips(await fetchTrips())
      setError('')
    } catch (requestError) {
      setError(
        getApiErrorMessage(requestError, 'We could not load your trips.'),
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => load())
  }, [load])

  function beginAction(id: string): boolean {
    if (busyRef.current[id]) return false
    busyRef.current = { ...busyRef.current, [id]: true }
    setBusyIds({ ...busyRef.current })
    setActionError('')
    return true
  }

  function endAction(id: string) {
    const next = { ...busyRef.current }
    delete next[id]
    busyRef.current = next
    setBusyIds({ ...next })
  }

  async function transition(trip: Trip, action: 'start' | 'complete') {
    if (!beginAction(trip.id)) return
    try {
      const updated = action === 'start'
        ? await startTrip(trip.id)
        : await completeTrip(trip.id)
      setTrips((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      setActiveSection(updated.status === 'completed' ? 'completed' : 'active')
      notify(
        action === 'start'
          ? 'Trip started. Passengers were notified.'
          : 'Trip completed. Passengers were notified.',
        'success',
      )
      await load()
    } catch (requestError) {
      setActionError(
        getApiErrorMessage(requestError, 'We could not update this trip.'),
      )
    } finally {
      endAction(trip.id)
    }
  }

  const visible = trips.filter((trip) => sectionFor(trip) === activeSection)
  const counts = sections.reduce<Record<TripSection, number>>(
    (result, section) => {
      result[section.id] = trips.filter(
        (trip) => sectionFor(trip) === section.id,
      ).length
      return result
    },
    { upcoming: 0, active: 0, completed: 0, cancelled: 0 },
  )

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">
            <RouteIcon width={14} height={14} />
            My Trips
          </span>
          <h1 className="page-title">Your journeys</h1>
          <p className="page-description">
            Trips you are driving and trips you joined, with live status from the
            backend.
          </p>
        </div>
        <Link to="/rides" className="btn btn-primary">
          Find a ride
          <ArrowRightIcon width={16} height={16} />
        </Link>
      </div>

      {actionError ? (
        <div className="u-mt-5">
          <Alert variant="error" title="Could not update trip">
            {actionError}
          </Alert>
        </div>
      ) : null}

      <div className="request-tabs u-mt-6" role="tablist" aria-label="Trip views">
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            role="tab"
            aria-selected={activeSection === section.id}
            className={`request-tab ${activeSection === section.id ? 'request-tab-active' : ''}`.trim()}
            onClick={() => {
              setActiveSection(section.id)
              setActionError('')
            }}
          >
            {section.label} ({counts[section.id]})
          </button>
        ))}
      </div>

      <div className="u-mt-4">
        {isLoading ? (
          <div className="card">
            <div className="loading-row">
              <span className="spinner" aria-hidden="true" />
              Loading your trips…
            </div>
          </div>
        ) : error ? (
          <>
            <Alert variant="error" title="Could not load trips">
              {error}
            </Alert>
            <button
              type="button"
              className="btn btn-secondary btn-sm u-mt-3"
              onClick={() => void load()}
            >
              Try again
            </button>
          </>
        ) : visible.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon">
              <CalendarIcon width={24} height={24} />
            </span>
            <h2 className="empty-state-title">No {activeSection} trips</h2>
            <p className="empty-state-description">
              Trips appear here after a passenger joins and the driver approves
              their request.
            </p>
          </div>
        ) : (
          <div className="request-grid">
            {visible.map((trip) => (
              <article className="request-card" key={trip.id}>
                <div className="request-head">
                  <span className="request-person">
                    <ShieldIcon width={15} height={15} />
                    {trip.viewer_role === 'driver'
                      ? `Passenger${trip.bookings.length === 1 ? '' : 's'}: ${trip.bookings.map((item) => item.passenger.full_name).join(', ')}`
                      : `Driver: ${trip.driver.full_name}`}
                  </span>
                  <span className={statusClass(statusLabel(trip))}>
                    {statusLabel(trip)}
                  </span>
                </div>

                <p className="ride-route">
                  <span>{trip.origin_name}</span>
                  <ArrowRightIcon width={16} height={16} />
                  <span>{trip.destination_name}</span>
                </p>

                <dl className="request-details">
                  <div>
                    <dt>Departure</dt>
                    <dd>{formatDateTime(trip.departure_time)}</dd>
                  </div>
                  <div>
                    <dt>Seats booked</dt>
                    <dd>{bookedSeats(trip)}</dd>
                  </div>
                  <div>
                    <dt>Vehicle</dt>
                    <dd>{trip.vehicle_model ?? 'Not provided'}</dd>
                  </div>
                  <div>
                    <dt>Booking status</dt>
                    <dd>{trip.your_booking?.status ?? 'confirmed'}</dd>
                  </div>
                  {trip.started_at ? (
                    <div>
                      <dt>Started</dt>
                      <dd>{formatDateTime(trip.started_at)}</dd>
                    </div>
                  ) : null}
                  {trip.completed_at ? (
                    <div>
                      <dt>Completed</dt>
                      <dd>{formatDateTime(trip.completed_at)}</dd>
                    </div>
                  ) : null}
                </dl>

                <p className="ride-meta u-mt-3">
                  <MapPinIcon width={14} height={14} />
                  {formatCurrency(trip.price_per_seat)} per seat ·{' '}
                  {trip.women_only ? 'Women only' : 'Open ride'}
                </p>

                <div className="request-actions">
                  <Link
                    to={`/trips/${trip.id}`}
                    className="btn btn-secondary btn-sm"
                  >
                    View details
                  </Link>
                  {trip.viewer_role === 'driver' &&
                  trip.status === 'scheduled' ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={Boolean(busyIds[trip.id])}
                      onClick={() => void transition(trip, 'start')}
                    >
                      {busyIds[trip.id] ? (
                        <span className="spinner" aria-hidden="true" />
                      ) : null}
                      Start Trip
                    </button>
                  ) : null}
                  {trip.viewer_role === 'driver' &&
                  trip.status === 'in_progress' ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={Boolean(busyIds[trip.id])}
                      onClick={() => void transition(trip, 'complete')}
                    >
                      {busyIds[trip.id] ? (
                        <span className="spinner" aria-hidden="true" />
                      ) : null}
                      Complete Trip
                    </button>
                  ) : null}
                  {trip.status === 'completed' &&
                  trip.viewer_role === 'passenger' ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        notify(
                          'Ratings will be available in the next module.',
                          'info',
                        )
                      }
                    >
                      Rate trip
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../components/Alert'
import {
  ArrowRightIcon,
  CalendarIcon,
  PlusCircleIcon,
  RouteIcon,
  ShieldIcon,
  UsersIcon,
} from '../components/Icons'
import { LiveLocationPanel } from '../components/LiveLocationPanel'
import { getApiErrorMessage } from '../services/api'
import {
  approveJoinRequest,
  cancelJoinRequest,
  fetchIncomingRequests,
  fetchMyBookings,
  fetchOutgoingRequests,
  rejectJoinRequest,
} from '../services/bookings'
import { completeTrip, fetchTrips, startTrip } from '../services/trips'
import type { Booking, JoinRequest, Trip } from '../types'
import { formatCurrency, formatDateTime } from '../utils/format'

type Section = 'incoming' | 'outgoing' | 'bookings'

const statusLabels: Record<string, string> = {
  pending: 'Request pending',
  approved: 'Request approved',
  rejected: 'Request rejected',
  cancelled: 'Request cancelled',
  confirmed: 'Confirmed',
  completed: 'Completed',
}

const bookingStatusLabels: Record<string, string> = {
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  completed: 'Completed',
}

const tripStatusLabels: Record<string, string> = {
  scheduled: 'Upcoming',
  in_progress: 'Ongoing',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

function StatusBadge({
  status,
  labels = statusLabels,
}: {
  status: string
  labels?: Record<string, string>
}) {
  const className =
    status === 'approved' || status === 'confirmed' || status === 'completed'
      ? 'badge badge-live'
      : status === 'pending'
        ? 'badge badge-soon'
        : status === 'rejected' || status === 'cancelled'
          ? 'badge badge-error'
          : 'badge badge-neutral'
  return (
    <span className={className}>{labels[status] ?? status}</span>
  )
}

export default function RideRequests() {
  const [incoming, setIncoming] = useState<JoinRequest[]>([])
  const [outgoing, setOutgoing] = useState<JoinRequest[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [tripError, setTripError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [errors, setErrors] = useState<Record<Section, string>>({
    incoming: '',
    outgoing: '',
    bookings: '',
  })
  const [message, setMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyKeys, setBusyKeys] = useState<Record<string, boolean>>({})
  const busyRef = useRef<Record<string, boolean>>({})
  const [cancelTarget, setCancelTarget] = useState<JoinRequest | null>(null)
  const [tripActionTarget, setTripActionTarget] = useState<{
    trip: Trip
    action: 'start' | 'complete'
  } | null>(null)

  const loadAll = useCallback(async () => {
    setErrors({ incoming: '', outgoing: '', bookings: '' })
    setTripError('')
    const [incomingResult, outgoingResult, bookingsResult, tripsResult] =
      await Promise.allSettled([
        fetchIncomingRequests(),
        fetchOutgoingRequests(),
        fetchMyBookings(),
        fetchTrips(),
      ])

    if (incomingResult.status === 'fulfilled') {
      setIncoming(incomingResult.value)
    } else {
      setErrors((current) => ({
        ...current,
        incoming: getApiErrorMessage(
          incomingResult.reason,
          'Could not load incoming requests.',
        ),
      }))
    }

    if (outgoingResult.status === 'fulfilled') {
      setOutgoing(outgoingResult.value)
    } else {
      setErrors((current) => ({
        ...current,
        outgoing: getApiErrorMessage(
          outgoingResult.reason,
          'Could not load your requests.',
        ),
      }))
    }

    if (bookingsResult.status === 'fulfilled') {
      setBookings(bookingsResult.value)
    } else {
      setErrors((current) => ({
        ...current,
        bookings: getApiErrorMessage(
          bookingsResult.reason,
          'Could not load your bookings.',
        ),
      }))
    }

    if (tripsResult.status === 'fulfilled') {
      setTrips(tripsResult.value)
    } else {
      setTripError(
        getApiErrorMessage(
          tripsResult.reason,
          'Could not load trip status.',
        ),
      )
    }

    setIsLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadAll())
  }, [loadAll])

  function beginAction(key: string): boolean {
    if (busyRef.current[key]) return false
    busyRef.current = { ...busyRef.current, [key]: true }
    setBusyKeys({ ...busyRef.current })
    setActionError('')
    return true
  }

  function endAction(key: string) {
    const next = { ...busyRef.current }
    delete next[key]
    busyRef.current = next
    setBusyKeys({ ...next })
  }

  function replaceRequest(list: JoinRequest[], updated: JoinRequest) {
    return list.map((item) => (item.id === updated.id ? updated : item))
  }

  async function decide(request: JoinRequest, approve: boolean) {
    const key = `${approve ? 'approve' : 'reject'}:${request.id}`
    if (!beginAction(key)) return

    try {
      const updated = approve
        ? await approveJoinRequest(request.id)
        : await rejectJoinRequest(request.id)
      setIncoming((current) => replaceRequest(current, updated))
      setOutgoing((current) => replaceRequest(current, updated))
      setMessage(
        approve
          ? 'Request approved. A booking was created and seats were updated.'
          : 'Request rejected. The passenger has been notified.',
      )
      await loadAll()
    } catch (error) {
      setActionError(
        getApiErrorMessage(error, 'We could not update this request.'),
      )
    } finally {
      endAction(key)
    }
  }

  async function cancel() {
    if (!cancelTarget) return
    const key = `cancel:${cancelTarget.id}`
    if (!beginAction(key)) return

    try {
      const updated = await cancelJoinRequest(cancelTarget.id)
      setOutgoing((current) => replaceRequest(current, updated))
      setIncoming((current) => replaceRequest(current, updated))
      setCancelTarget(null)
      setMessage(
        'Request cancelled. Any confirmed booking was cancelled and seats restored.',
      )
      await loadAll()
    } catch (error) {
      setActionError(
        getApiErrorMessage(error, 'We could not cancel this request.'),
      )
    } finally {
      endAction(key)
    }
  }

  function replaceTrip(list: Trip[], updated: Trip) {
    return list.map((item) => (item.id === updated.id ? updated : item))
  }

  async function updateTrip(trip: Trip, start: boolean) {
    const key = `${start ? 'start' : 'complete'}:${trip.id}`
    if (!beginAction(key)) return

    try {
      const updated = start
        ? await startTrip(trip.id)
        : await completeTrip(trip.id)
      setTrips((current) => replaceTrip(current, updated))
      setMessage(
        start
          ? 'Trip started. Passengers were notified.'
          : 'Trip completed. Passengers were notified.',
      )
      await loadAll()
    } catch (error) {
      setActionError(
        getApiErrorMessage(error, 'We could not update this trip.'),
      )
    } finally {
      endAction(key)
    }
  }

  async function confirmTripAction() {
    if (!tripActionTarget) return
    const { trip, action } = tripActionTarget
    await updateTrip(trip, action === 'start')
    setTripActionTarget(null)
  }

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">
            <RouteIcon width={14} height={14} />
            Ride requests
          </span>
          <h1 className="page-title">Plan your journey together</h1>
          <p className="page-description">
            Review requests for your rides and track the requests you sent in
            one place. Confirmed bookings are shown for both sides.
          </p>
        </div>
        <div className="u-flex u-gap-2">
          <Link to="/rides" className="btn btn-secondary">
            Find a ride
          </Link>
          <Link to="/rides/offer" className="btn btn-primary">
            <PlusCircleIcon width={16} height={16} />
            Offer a ride
          </Link>
        </div>
      </div>

      {message ? (
        <div className="u-mt-5">
          <Alert variant="success" title="Updated">
            {message}
          </Alert>
        </div>
      ) : null}

      {actionError ? (
        <div className="u-mt-5">
          <Alert variant="error" title="Could not update">
            {actionError}
          </Alert>
        </div>
      ) : null}

      {isLoading ? (
        <div className="card u-mt-6">
          <div className="loading-row">
            <span className="spinner" aria-hidden="true" />
            Loading your requests…
          </div>
        </div>
      ) : (
        <>
          <section className="card u-mt-6" aria-labelledby="incoming-requests-title">
            <div className="card-header">
              <div>
                <h2 className="card-title" id="incoming-requests-title">
                  Incoming requests
                </h2>
                <p className="card-description">
                  Requests sent to rides you published. Only you can decide on
                  these.
                </p>
              </div>
              <span className="badge badge-neutral">{incoming.length}</span>
            </div>
            <div className="u-mt-4">
              {errors.incoming ? (
                <Alert variant="error" title="Could not load requests">
                  {errors.incoming}
                </Alert>
              ) : incoming.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-state-icon">
                    <UsersIcon width={24} height={24} />
                  </span>
                  <h3 className="empty-state-title">No incoming requests</h3>
                  <p className="empty-state-description">
                    When someone asks to join one of your rides, you can review
                    and decide here.
                  </p>
                </div>
              ) : (
                <div className="request-grid">
                  {incoming.map((request) => (
                    <article className="request-card" key={request.id}>
                      <div className="request-head">
                        <span className="request-person">
                          <UsersIcon width={15} height={15} />
                          <strong>{request.passenger.full_name}</strong>
                          <span>@{request.passenger.username}</span>
                        </span>
                        <StatusBadge status={request.status} />
                      </div>
                      <p className="ride-route">
                        <span>{request.pickup_name}</span>
                        <ArrowRightIcon width={16} height={16} />
                        <span>{request.dropoff_name}</span>
                      </p>
                      <dl className="request-details">
                        <div>
                          <dt>Seats requested</dt>
                          <dd>{request.seats_requested}</dd>
                        </div>
                        <div>
                          <dt>Departure</dt>
                          <dd>
                            {formatDateTime(request.desired_departure_time)}
                          </dd>
                        </div>
                        <div>
                          <dt>Requested</dt>
                          <dd>{formatDateTime(request.created_at)}</dd>
                        </div>
                        {request.ride ? (
                          <>
                            <div>
                              <dt>Seats left</dt>
                              <dd>{request.ride.available_seats}</dd>
                            </div>
                            <div>
                              <dt>Price per seat</dt>
                              <dd>
                                {formatCurrency(request.ride.price_per_seat)}
                              </dd>
                            </div>
                          </>
                        ) : null}
                      </dl>
                      {request.status === 'pending' ? (
                        <div className="request-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={Boolean(busyKeys[`approve:${request.id}`])}
                            onClick={() => void decide(request, true)}
                          >
                            {busyKeys[`approve:${request.id}`] ? (
                              <span className="spinner" aria-hidden="true" />
                            ) : (
                              <ShieldIcon width={14} height={14} />
                            )}
                            Approve request
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={Boolean(busyKeys[`reject:${request.id}`])}
                            onClick={() => void decide(request, false)}
                          >
                            Reject request
                          </button>
                        </div>
                      ) : null}
                    </article>
                  ))}
                </div>
              )}
              {errors.incoming ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm u-mt-3"
                  onClick={() => void loadAll()}
                >
                  Try again
                </button>
              ) : null}
            </div>
          </section>

          <section className="card u-mt-6" aria-labelledby="sent-requests-title">
            <div className="card-header">
              <div>
                <h2 className="card-title" id="sent-requests-title">
                  Sent requests
                </h2>
                <p className="card-description">
                  Requests you sent to other drivers and their current status.
                </p>
              </div>
              <span className="badge badge-neutral">{outgoing.length}</span>
            </div>
            <div className="u-mt-4">
              {errors.outgoing ? (
                <Alert variant="error" title="Could not load requests">
                  {errors.outgoing}
                </Alert>
              ) : outgoing.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-state-icon">
                    <RouteIcon width={24} height={24} />
                  </span>
                  <h3 className="empty-state-title">No sent requests</h3>
                  <p className="empty-state-description">
                    Find a compatible ride and send a request to join it.
                  </p>
                  <Link to="/rides" className="btn btn-primary">
                    Find a ride
                  </Link>
                </div>
              ) : (
                <div className="request-grid">
                  {outgoing.map((request) => (
                    <article className="request-card" key={request.id}>
                      <div className="request-head">
                        <span className="request-person">
                          <UsersIcon width={15} height={15} />
                          {request.ride ? (
                            <span>
                              Driver{' '}
                              <strong>
                                {request.ride.driver.full_name}
                              </strong>{' '}
                              (@{request.ride.driver.username})
                            </span>
                          ) : (
                            <strong>Ride no longer available</strong>
                          )}
                        </span>
                        <StatusBadge status={request.status} />
                      </div>
                      <p className="ride-route">
                        <span>{request.pickup_name}</span>
                        <ArrowRightIcon width={16} height={16} />
                        <span>{request.dropoff_name}</span>
                      </p>
                      <dl className="request-details">
                        <div>
                          <dt>Seats requested</dt>
                          <dd>{request.seats_requested}</dd>
                        </div>
                        <div>
                          <dt>Departure</dt>
                          <dd>
                            {formatDateTime(request.desired_departure_time)}
                          </dd>
                        </div>
                        <div>
                          <dt>Requested</dt>
                          <dd>{formatDateTime(request.created_at)}</dd>
                        </div>
                        {request.ride ? (
                          <div>
                            <dt>Price per seat</dt>
                            <dd>
                              {formatCurrency(request.ride.price_per_seat)}
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                      {request.status === 'pending' ||
                      request.status === 'approved' ? (
                        <div className="request-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={Boolean(busyKeys[`cancel:${request.id}`])}
                            onClick={() => setCancelTarget(request)}
                          >
                            Cancel request
                          </button>
                        </div>
                      ) : null}
                    </article>
                  ))}
                </div>
              )}
              {errors.outgoing ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm u-mt-3"
                  onClick={() => void loadAll()}
                >
                  Try again
                </button>
              ) : null}
            </div>
          </section>

          <section
            className="card u-mt-6"
            aria-labelledby="confirmed-bookings-title"
          >
            <div className="card-header">
              <div>
                <h2 className="card-title" id="confirmed-bookings-title">
                  Confirmed bookings
                </h2>
                <p className="card-description">
                  Approved requests appear here for both the passenger and the
                  driver.
                </p>
              </div>
              <span className="badge badge-neutral">{bookings.length}</span>
            </div>
            <div className="u-mt-4">
              {tripError ? (
                <Alert variant="error" title="Could not load trip state">
                  {tripError}
                </Alert>
              ) : null}
              {errors.bookings ? (
                <Alert variant="error" title="Could not load bookings">
                  {errors.bookings}
                </Alert>
              ) : bookings.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-state-icon">
                    <CalendarIcon width={24} height={24} />
                  </span>
                  <h3 className="empty-state-title">No bookings yet</h3>
                  <p className="empty-state-description">
                    Approved requests appear here for both the passenger and
                    the driver.
                  </p>
                </div>
              ) : (
                <div className="request-grid">
                  {bookings.map((booking, index) => {
                    const trip = trips.find(
                      (item) => item.id === booking.ride_id,
                    )
                    // If multiple bookings exist for the same ride, render driver trip controls only once per ride
                    const isFirstBookingForRide =
                      bookings.findIndex(
                        (b) => b.ride_id === booking.ride_id,
                      ) === index
                    return (
                    <article className="request-card" key={booking.id}>
                      <div className="request-head">
                        <span className="request-person">
                          <ShieldIcon width={15} height={15} />
                          <span>
                            Passenger{' '}
                            <strong>{booking.passenger.full_name}</strong> ·
                            Driver{' '}
                            <strong>{booking.ride.driver.full_name}</strong>
                          </span>
                        </span>
                        <StatusBadge
                          status={booking.status}
                          labels={bookingStatusLabels}
                        />
                      </div>
                      <p className="ride-route">
                        <span>{booking.ride.origin_name}</span>
                        <ArrowRightIcon width={16} height={16} />
                        <span>{booking.ride.destination_name}</span>
                      </p>
                      <dl className="request-details">
                        <div>
                          <dt>Departure</dt>
                          <dd>
                            {formatDateTime(booking.ride.departure_time)}
                          </dd>
                        </div>
                        <div>
                          <dt>Seats booked</dt>
                          <dd>{booking.seats_booked}</dd>
                        </div>
                        <div>
                          <dt>Total</dt>
                          <dd>{formatCurrency(booking.total_price)}</dd>
                        </div>
                        <div>
                          <dt>Seats left</dt>
                          <dd>{booking.ride.available_seats}</dd>
                        </div>
                        {trip ? (
                          <div>
                            <dt>Trip status</dt>
                            <dd>
                              {tripStatusLabels[trip.status] ?? trip.status}
                            </dd>
                          </div>
                        ) : null}
                        {trip?.started_at ? (
                          <div>
                            <dt>Started</dt>
                            <dd>{formatDateTime(trip.started_at)}</dd>
                          </div>
                        ) : null}
                        {trip?.completed_at ? (
                          <div>
                            <dt>Completed</dt>
                            <dd>{formatDateTime(trip.completed_at)}</dd>
                          </div>
                        ) : null}
                      </dl>
                      {isFirstBookingForRide &&
                      trip?.viewer_role === 'driver' &&
                      trip.status === 'scheduled' ? (
                        <div className="request-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={Boolean(busyKeys[`start:${trip.id}`])}
                            onClick={() =>
                              setTripActionTarget({ trip, action: 'start' })
                            }
                          >
                            Start trip
                          </button>
                        </div>
                      ) : null}
                      {isFirstBookingForRide &&
                      trip?.viewer_role === 'driver' &&
                      trip.status === 'in_progress' ? (
                        <div className="request-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={Boolean(busyKeys[`complete:${trip.id}`])}
                            onClick={() =>
                              setTripActionTarget({ trip, action: 'complete' })
                            }
                          >
                            Complete trip
                          </button>
                        </div>
                      ) : null}
                      {isFirstBookingForRide &&
                      trip &&
                      trip.status === 'in_progress' ? (
                        <LiveLocationPanel trip={trip} />
                      ) : null}
                    </article>
                    )
                  })}
                </div>
              )}
              {errors.bookings ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm u-mt-3"
                  onClick={() => void loadAll()}
                >
                  Try again
                </button>
              ) : null}
            </div>
          </section>
        </>
      )}

      {tripActionTarget ? (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trip-action-title"
          aria-describedby="trip-action-description"
        >
          <div className="modal-panel">
            <h2 className="modal-title" id="trip-action-title">
              {tripActionTarget.action === 'start'
                ? 'Start this trip?'
                : 'Complete this trip?'}
            </h2>
            <div className="modal-ride-summary">
              <p className="ride-route">
                <span>{tripActionTarget.trip.origin_name}</span>
                <ArrowRightIcon width={16} height={16} />
                <span>{tripActionTarget.trip.destination_name}</span>
              </p>
              <p className="ride-meta">
                <CalendarIcon width={14} height={14} />
                {formatDateTime(tripActionTarget.trip.departure_time)}
              </p>
            </div>
            <p className="modal-body" id="trip-action-description">
              {tripActionTarget.action === 'start'
                ? 'Confirmed passengers will see the trip as Ongoing. Start only when the journey is beginning.'
                : 'Confirmed passengers will see the trip as Completed. This action cannot be undone.'}
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setTripActionTarget(null)}
                disabled={Boolean(
                  busyKeys[
                    `${tripActionTarget.action}:${tripActionTarget.trip.id}`
                  ],
                )}
              >
                Not now
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void confirmTripAction()}
                disabled={Boolean(
                  busyKeys[
                    `${tripActionTarget.action}:${tripActionTarget.trip.id}`
                  ],
                )}
              >
                {busyKeys[
                  `${tripActionTarget.action}:${tripActionTarget.trip.id}`
                ] ? (
                  <span className="spinner" aria-hidden="true" />
                ) : null}
                {tripActionTarget.action === 'start'
                  ? 'Start trip'
                  : 'Complete trip'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {cancelTarget ? (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-request-title"
          aria-describedby="cancel-request-description"
        >
          <div className="modal-panel">
            <h2 className="modal-title" id="cancel-request-title">
              Cancel this request?
            </h2>
            <div className="modal-ride-summary">
              <p className="ride-route">
                <span>{cancelTarget.pickup_name}</span>
                <ArrowRightIcon width={16} height={16} />
                <span>{cancelTarget.dropoff_name}</span>
              </p>
              <p className="ride-meta">
                <CalendarIcon width={14} height={14} />
                {formatDateTime(cancelTarget.desired_departure_time)}
              </p>
            </div>
            <p className="modal-body" id="cancel-request-description">
              {cancelTarget.status === 'approved'
                ? 'The booking will be cancelled and its seats restored to the ride.'
                : 'The driver will no longer see this pending request.'}
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCancelTarget(null)}
                disabled={Boolean(busyKeys[`cancel:${cancelTarget.id}`])}
              >
                Keep request
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void cancel()}
                disabled={Boolean(busyKeys[`cancel:${cancelTarget.id}`])}
              >
                {busyKeys[`cancel:${cancelTarget.id}`] ? (
                  <span className="spinner" aria-hidden="true" />
                ) : null}
                Cancel request
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

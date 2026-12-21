import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../components/Alert'
import {
  ArrowRightIcon,
  BellIcon,
  CalendarIcon,

  CarIcon,
  InboxIcon,
  MapPinIcon,
  RefreshIcon,
  SearchIcon,
  ShieldIcon,
  UsersIcon ,
} from '../components/Icons'
import { useAuth } from '../hooks/useAuth'
import { useDashboardData } from '../hooks/useDashboardData'
import type {
  AppNotification,
  Booking,
  JoinRequest,
  Trip,
} from '../types'
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getFirstName,
  getInitials,
} from '../utils/format'
import type { IconComponent } from '../utils/navigation'
import { formatVehicleDetails } from '../utils/vehicles'

const tripStatusLabels: Record<Trip['status'], string> = {
  scheduled: 'Upcoming',
  in_progress: 'Ongoing',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

const bookingStatusLabels: Record<Booking['status'], string> = {
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  completed: 'Completed',
}

function isFuture(value: string): boolean {
  const time = new Date(value).getTime()
  return !Number.isNaN(time) && time > Date.now()
}

function tripSeats(trip: Trip): number {
  if (trip.viewer_role === 'passenger') {
    return trip.your_booking?.seats_booked ?? 0
  }

  return trip.bookings.reduce((total, booking) => total + booking.seats_booked, 0)
}

function tripParty(trip: Trip): string {
  if (trip.viewer_role === 'passenger') {
    return trip.driver.full_name
  }

  if (trip.bookings.length === 0) {
    return 'No passengers yet'
  }

  return trip.bookings.map((booking) => booking.passenger.full_name).join(', ')
}

function tripBookingStatus(trip: Trip): string {
  const status =
    trip.viewer_role === 'passenger'
      ? trip.your_booking?.status
      : trip.bookings[0]?.status

  return status ? bookingStatusLabels[status] : '—'
}

function tripCompletedAt(trip: Trip): string {
  return trip.completed_at ?? trip.departure_time
}

function isActionableRequest(request: JoinRequest): boolean {
  return (
    request.status === 'pending' &&
    request.ride !== null &&
    request.ride.status === 'scheduled' &&
    isFuture(request.ride.departure_time)
  )
}

interface StatCardProps {
  label: string
  value: number
  hint: string
  to: string
  icon: IconComponent
  isLoading: boolean
  error: string
}

function StatCard({
  label,
  value,
  hint,
  to,
  icon: Icon,
  isLoading,
  error,
}: StatCardProps) {
  return (
    <Link
      to={to}
      className="dashboard-stat"
      aria-label={`${label}: ${
        isLoading ? 'loading' : error ? 'unavailable' : String(value)
      }`}
    >
      <span className="dashboard-stat-top">
        <span className="dashboard-stat-label">{label}</span>
        <Icon className="dashboard-stat-icon" width={18} height={18} />
      </span>
      {isLoading ? (
        <span
          className="dashboard-skeleton dashboard-skeleton-value"
          aria-hidden="true"
        />
      ) : (
        <span className="dashboard-stat-value">{error ? '—' : value}</span>
      )}
      <span className="dashboard-stat-hint">
        {error ? 'Could not load' : hint}
      </span>
    </Link>
  )
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="dashboard-meta">
      <span className="dashboard-meta-label">{label}</span>
      <span className="dashboard-meta-value">{value}</span>
    </div>
  )
}

function EmptyState({
  icon: Icon,
  children,
}: {
  icon: IconComponent
  children: ReactNode
}) {
  return (
    <div className="dashboard-empty">
      <Icon width={20} height={20} />
      <span>{children}</span>
    </div>
  )
}

function SectionSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div
      className="dashboard-skeleton-list"
      role="status"
      aria-label="Loading dashboard section"
    >
      {Array.from({ length: rows }).map((_, index) => (
        <span
          key={index}
          className="dashboard-skeleton dashboard-skeleton-row"
          aria-hidden="true"
        />
      ))}
    </div>
  )
}

function InlineError({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div className="dashboard-inline-error" role="status">
      <span>{message}</span>
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={onRetry}
      >
        Retry
      </button>
    </div>
  )
}

function NotificationList({
  notifications,
}: {
  notifications: AppNotification[]
}) {
  if (notifications.length === 0) {
    return (
      <EmptyState icon={BellIcon}>
        No notifications yet. Booking and trip updates will appear here.
      </EmptyState>
    )
  }

  return (
    <ul className="dashboard-note-list">
      {notifications.map((note) => (
        <li key={note.id} className="dashboard-note">
          <span
            className={`dashboard-note-dot ${note.is_read ? 'is-read' : ''}`.trim()}
            aria-hidden="true"
          />
          <div>
            <p className="dashboard-note-title">{note.title}</p>
            <p className="dashboard-note-message">{note.message}</p>
            <span className="dashboard-note-time">
              {formatDateTime(note.created_at)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}

function JourneyCard({ trip }: { trip: Trip }) {
  const isDriver = trip.viewer_role === 'driver'

  return (
    <article className="dashboard-journey-card">
      <div className="dashboard-journey-head">
        <span className="dashboard-journey-role">
          {isDriver ? (
            <CarIcon width={15} height={15} />
          ) : (
            <UsersIcon width={15} height={15} />
          )}
          {isDriver ? "You're driving" : "You're joining"}
        </span>
        <span className="badge badge-soon">
          {tripStatusLabels[trip.status] ?? trip.status}
        </span>
      </div>

      <p className="dashboard-route">
        <MapPinIcon width={17} height={17} />
        {trip.origin_name}
        <ArrowRightIcon width={15} height={15} />
        {trip.destination_name}
      </p>

      <div className="dashboard-meta-grid">
        <Meta label="Departure" value={formatDateTime(trip.departure_time)} />
        <Meta label={isDriver ? 'Passengers' : 'Driver'} value={tripParty(trip)} />
        <Meta
          label="Vehicle"
          value={formatVehicleDetails(trip.vehicle_make, trip.vehicle_type)}
        />
        <Meta label="Price per seat" value={formatCurrency(trip.price_per_seat)} />
        <Meta label="Seats" value={`${tripSeats(trip)} booked`} />
        <Meta label="Booking" value={tripBookingStatus(trip)} />
      </div>

      <div className="dashboard-journey-footer">
        <span className="dashboard-journey-note">
          {trip.women_only ? 'Women-only ride' : 'Open ride'}
        </span>
        <Link to="/rides/requests" className="btn btn-secondary btn-sm">
          View journey
          <ArrowRightIcon width={14} height={14} />
        </Link>
      </div>
    </article>
  )
}

function OngoingTripCard({ trip }: { trip: Trip }) {
  const isDriver = trip.viewer_role === 'driver'

  return (
    <article className="dashboard-journey-card is-ongoing">
      <div className="dashboard-journey-head">
        <span className="dashboard-journey-role">
          {isDriver ? (
            <CarIcon width={15} height={15} />
          ) : (
            <UsersIcon width={15} height={15} />
          )}
          {isDriver ? "You're driving" : "You're riding"}
        </span>
        <span className="badge badge-live">Ongoing</span>
      </div>

      <p className="dashboard-route">
        <MapPinIcon width={17} height={17} />
        {trip.origin_name}
        <ArrowRightIcon width={15} height={15} />
        {trip.destination_name}
      </p>

      <div className="dashboard-meta-grid">
        <Meta
          label="Started"
          value={formatDateTime(trip.started_at ?? trip.departure_time)}
        />
        <Meta label={isDriver ? 'Passengers' : 'Driver'} value={tripParty(trip)} />
        <Meta
          label="Vehicle"
          value={formatVehicleDetails(trip.vehicle_make, trip.vehicle_type)}
        />
        <Meta label="Seats" value={`${tripSeats(trip)} booked`} />
      </div>

      <div className="dashboard-journey-footer">
        <span className="dashboard-journey-note">
          {trip.women_only ? 'Women-only ride' : 'Open ride'}
        </span>
        <Link to="/rides/requests" className="btn btn-secondary btn-sm">
          View trip
          <ArrowRightIcon width={14} height={14} />
        </Link>
      </div>
    </article>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const { data, isRefreshing, reload } = useDashboardData(user?.id)
  const [currentDateLabel] = useState(() => formatDate(new Date().toISOString()))

  if (!user) {
    return null
  }

  const firstName = getFirstName(user.full_name)
  const trips = data.trips.data ?? []
  const bookings = data.bookings.data ?? []
  const incomingRequests = data.incomingRequests.data ?? []
  const offeredRides = data.offeredRides.data ?? []
  const notifications = data.notifications.data ?? []

  const pendingRequests = incomingRequests.filter(isActionableRequest)
  const upcomingBookings = bookings.filter(
    (booking) =>
      booking.passenger.id === user.id &&
      booking.status === 'confirmed' &&
      booking.ride.status === 'scheduled' &&
      isFuture(booking.ride.departure_time),
  )
  const offeredRidesUpcoming = offeredRides.filter(
    (ride) => ride.status === 'scheduled' && isFuture(ride.departure_time),
  )
  const ongoingTrips = trips.filter((trip) => trip.status === 'in_progress')
  const upcomingTrips = trips
    .filter(
      (trip) => trip.status === 'scheduled' && isFuture(trip.departure_time),
    )
    .sort(
      (left, right) =>
        new Date(left.departure_time).getTime() -
        new Date(right.departure_time).getTime(),
    )
  const completedTrips = trips
    .filter((trip) => trip.status === 'completed')
    .sort(
      (left, right) =>
        new Date(tripCompletedAt(right)).getTime() -
        new Date(tripCompletedAt(left)).getTime(),
    )
    .slice(0, 3)
  const latestNotifications = notifications.slice(0, 3)
  const unreadCount = notifications.filter((note) => !note.is_read).length

  const hasError = Boolean(
    data.trips.error ||
      data.bookings.error ||
      data.incomingRequests.error ||
      data.offeredRides.error ||
      data.notifications.error,
  )

  return (
    <div>
      <header className="dashboard-welcome">
        <div>
          <span className="page-eyebrow">Dashboard</span>
          <h1 className="page-title">Welcome back, {firstName}</h1>
          <p className="page-description">
            Your journeys, bookings and safety — all in one place.
          </p>
          <p className="dashboard-date">
            <CalendarIcon width={15} height={15} />
            {currentDateLabel}
          </p>
        </div>
        <div className="dashboard-welcome-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void reload()}
            disabled={isRefreshing}
            aria-label="Refresh dashboard"
          >
            <RefreshIcon width={15} height={15} />
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <Link
            to="/notifications"
            className="quick-action"
            aria-label={
              unreadCount > 0
                ? `Notifications, ${unreadCount} unread`
                : 'Notifications'
            }
          >
            <BellIcon width={15} height={15} />
            {unreadCount > 0 ? `${unreadCount} unread` : 'Notifications'}
          </Link>
        </div>
      </header>

      {hasError ? (
        <div className="dashboard-alert">
          <Alert
            variant="error"
            title="Some dashboard information could not be loaded."
          >
            <div className="dashboard-alert-actions">
              <span>Retry to refresh the latest journeys and requests.</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void reload()}
                disabled={isRefreshing}
              >
                Try again
              </button>
            </div>
          </Alert>
        </div>
      ) : null}

      <section className="dashboard-action-grid" aria-label="Travel actions">
        <article className="dashboard-action-card is-passenger">
          <div className="dashboard-action-top">
            <span className="dashboard-action-icon">
              <SearchIcon width={24} height={24} />
            </span>
            <span className="badge badge-neutral">Passenger</span>
          </div>
          <h2 className="dashboard-action-title">Find a Ride</h2>
          <p className="dashboard-action-description">
            Search women-friendly rides, compare routes and request a seat in a
            few taps.
          </p>
          <div className="dashboard-action-footer">
            <span className="dashboard-action-role">Browse available seats</span>
            <Link
              to="/rides"
              className="btn btn-primary"
              aria-label="Find a ride"
            >
              Find a Ride
              <ArrowRightIcon width={16} height={16} />
            </Link>
          </div>
        </article>

        <article className="dashboard-action-card is-driver">
          <div className="dashboard-action-top">
            <span className="dashboard-action-icon">
              <CarIcon width={24} height={24} />
            </span>
            <span className="badge badge-primary">Driver</span>
          </div>
          <h2 className="dashboard-action-title">Offer a Ride</h2>
          <p className="dashboard-action-description">
            Share your journey, review join requests and travel with confirmed
            passengers.
          </p>
          <div className="dashboard-action-footer">
            <span className="dashboard-action-role">Publish your journey</span>
            <Link
              to="/rides/offer"
              className="btn btn-primary"
              aria-label="Offer a ride"
            >
              Offer a Ride
              <ArrowRightIcon width={16} height={16} />
            </Link>
          </div>
        </article>
      </section>

      <section
        className="dashboard-stats-section"
        aria-labelledby="dashboard-activity-heading"
      >
        <div className="dashboard-section-head">
          <div>
            <h2
              id="dashboard-activity-heading"
              className="dashboard-section-title"
            >
              Your activity
            </h2>
            <p className="dashboard-section-description">
              A live snapshot of your bookings, rides and requests.
            </p>
          </div>
        </div>

        <div className="dashboard-stats">
          <StatCard
            label="Upcoming bookings"
            value={upcomingBookings.length}
            hint="Confirmed seats"
            to="/rides/requests"
            icon={CalendarIcon}
            isLoading={data.bookings.isLoading}
            error={data.bookings.error}
          />
          <StatCard
            label="Rides offered"
            value={offeredRidesUpcoming.length}
            hint="Scheduled rides"
            to="/rides/offer"
            icon={CarIcon}
            isLoading={data.offeredRides.isLoading}
            error={data.offeredRides.error}
          />
          <StatCard
            label="Pending requests"
            value={pendingRequests.length}
            hint="Waiting for review"
            to="/rides/requests"
            icon={InboxIcon}
            isLoading={data.incomingRequests.isLoading}
            error={data.incomingRequests.error}
          />
          <StatCard
            label="Ongoing trips"
            value={ongoingTrips.length}
            hint="In progress now"
            to="/rides/requests"
            icon={MapPinIcon}
            isLoading={data.trips.isLoading}
            error={data.trips.error}
          />
        </div>
      </section>

      <section
        className="card dashboard-section"
        aria-labelledby="dashboard-requests-heading"
      >
        <div className="dashboard-section-head">
          <div>
            <h2
              id="dashboard-requests-heading"
              className="dashboard-section-title"
            >
              Requests Waiting for You
            </h2>
            <p className="dashboard-section-description">
              Incoming join requests for your scheduled rides.
            </p>
          </div>
          <Link to="/rides/requests" className="btn btn-secondary btn-sm">
            View requests
            <ArrowRightIcon width={14} height={14} />
          </Link>
        </div>

        {data.incomingRequests.isLoading ? (
          <SectionSkeleton rows={2} />
        ) : data.incomingRequests.error ? (
          <InlineError
            message={data.incomingRequests.error}
            onRetry={() => void reload()}
          />
        ) : pendingRequests.length === 0 ? (
          <EmptyState icon={InboxIcon}>
            You&apos;re all caught up! New ride requests will appear here.
          </EmptyState>
        ) : (
          <div className="dashboard-request-list">
            {pendingRequests.map((request) => (
              <article key={request.id} className="dashboard-request">
                <div className="dashboard-request-head">
                  <div className="dashboard-request-person">
                    <span className="avatar avatar-sm">
                      {getInitials(request.passenger.full_name)}
                    </span>
                    <span>
                      <strong>{request.passenger.full_name}</strong>
                      <span> @{request.passenger.username}</span>
                    </span>
                  </div>
                  <span className="badge badge-soon">Pending</span>
                </div>

                <p className="dashboard-route">
                  <MapPinIcon width={17} height={17} />
                  {request.ride?.origin_name ?? request.pickup_name}
                  <ArrowRightIcon width={15} height={15} />
                  {request.ride?.destination_name ?? request.dropoff_name}
                </p>

                <div className="dashboard-meta-grid">
                  <Meta
                    label="Departure"
                    value={formatDateTime(
                      request.ride?.departure_time ??
                        request.desired_departure_time,
                    )}
                  />
                  <Meta
                    label="Seats requested"
                    value={String(request.seats_requested)}
                  />
                  <Meta
                    label="Price per seat"
                    value={
                      request.ride
                        ? formatCurrency(request.ride.price_per_seat)
                        : '—'
                    }
                  />
                  <Meta
                    label="Requested"
                    value={formatDate(request.created_at)}
                  />
                </div>

                <div className="dashboard-request-actions">
                  <Link
                    to="/rides/requests"
                    className="btn btn-primary btn-sm"
                  >
                    Review request
                    <ArrowRightIcon width={14} height={14} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section
        className="card dashboard-section"
        aria-labelledby="dashboard-upcoming-heading"
      >
        <div className="dashboard-section-head">
          <div>
            <h2
              id="dashboard-upcoming-heading"
              className="dashboard-section-title"
            >
              Your Upcoming Journeys
            </h2>
            <p className="dashboard-section-description">
              Scheduled trips where you are driving or joining.
            </p>
          </div>
          <Link to="/rides/requests" className="btn btn-secondary btn-sm">
            View all
            <ArrowRightIcon width={14} height={14} />
          </Link>
        </div>

        {data.trips.isLoading ? (
          <SectionSkeleton rows={2} />
        ) : data.trips.error ? (
          <InlineError
            message={data.trips.error}
            onRetry={() => void reload()}
          />
        ) : upcomingTrips.length === 0 ? (
          <EmptyState icon={CalendarIcon}>
            No upcoming journeys yet. Find a ride or offer one to get started.
          </EmptyState>
        ) : (
          <div className="dashboard-journey-grid">
            {upcomingTrips.map((trip) => (
              <JourneyCard key={trip.id} trip={trip} />
            ))}
          </div>
        )}
      </section>

      <section
        className="card dashboard-section"
        aria-labelledby="dashboard-ongoing-heading"
      >
        <div className="dashboard-section-head">
          <div>
            <h2
              id="dashboard-ongoing-heading"
              className="dashboard-section-title"
            >
              Ongoing Trips
            </h2>
            <p className="dashboard-section-description">
              Journeys that have started and are currently in progress.
            </p>
          </div>
          <Link to="/rides/requests" className="btn btn-secondary btn-sm">
            View trips
            <ArrowRightIcon width={14} height={14} />
          </Link>
        </div>

        {data.trips.isLoading ? (
          <SectionSkeleton rows={1} />
        ) : data.trips.error ? (
          <InlineError
            message={data.trips.error}
            onRetry={() => void reload()}
          />
        ) : ongoingTrips.length === 0 ? (
          <EmptyState icon={MapPinIcon}>
            No trips in progress right now.
          </EmptyState>
        ) : (
          <div className="dashboard-journey-grid">
            {ongoingTrips.map((trip) => (
              <OngoingTripCard key={trip.id} trip={trip} />
            ))}
          </div>
        )}
      </section>

      <section
        className="card dashboard-section"
        aria-labelledby="dashboard-completed-heading"
      >
        <div className="dashboard-section-head">
          <div>
            <h2
              id="dashboard-completed-heading"
              className="dashboard-section-title"
            >
              Recently Completed Trips
            </h2>
            <p className="dashboard-section-description">
              Your latest completed journeys and bookings.
            </p>
          </div>
          <Link to="/rides/requests" className="btn btn-secondary btn-sm">
            View history
            <ArrowRightIcon width={14} height={14} />
          </Link>
        </div>

        {data.trips.isLoading ? (
          <SectionSkeleton rows={1} />
        ) : data.trips.error ? (
          <InlineError
            message={data.trips.error}
            onRetry={() => void reload()}
          />
        ) : completedTrips.length === 0 ? (
          <EmptyState icon={ShieldIcon}>
            No completed journeys yet. Your trip history will appear here.
          </EmptyState>
        ) : (
          <div className="dashboard-completed-list">
            {completedTrips.map((trip) => (
              <article key={trip.id} className="dashboard-completed-item">
                <div className="dashboard-completed-main">
                  <p className="dashboard-route">
                    <MapPinIcon width={17} height={17} />
                    {trip.origin_name}
                    <ArrowRightIcon width={15} height={15} />
                    {trip.destination_name}
                  </p>
                  <p className="dashboard-completed-meta">
                    Completed {formatDate(tripCompletedAt(trip))} ·{' '}
                    {trip.viewer_role === 'driver'
                      ? 'You drove'
                      : `You rode with ${trip.driver.full_name}`}{' '}
                    · {tripSeats(trip)} seat
                    {tripSeats(trip) === 1 ? '' : 's'}
                  </p>
                </div>
                <span className="badge badge-live">Completed</span>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="dashboard-split">
        <section
          className="card dashboard-section"
          aria-label="Dashboard notifications"
        >
          <div className="dashboard-section-head">
            <div>
              <h2
                id="dashboard-notifications-heading"
                className="dashboard-section-title"
              >
                Notifications
              </h2>
              <p className="dashboard-section-description">
                Booking and trip updates you may have missed.
              </p>
            </div>
            <Link to="/notifications" className="btn btn-secondary btn-sm">
              View all
              <ArrowRightIcon width={14} height={14} />
            </Link>
          </div>

          {data.notifications.isLoading ? (
            <SectionSkeleton rows={2} />
          ) : data.notifications.error ? (
            <InlineError
              message={data.notifications.error}
              onRetry={() => void reload()}
            />
          ) : (
            <>
              <div className="dashboard-notification-summary">
                {unreadCount > 0 ? (
                  <span className="badge badge-soon">
                    {unreadCount} unread
                  </span>
                ) : (
                  <span className="badge badge-neutral">All caught up</span>
                )}
              </div>
              <NotificationList notifications={latestNotifications} />
            </>
          )}
        </section>

        <section
          className="card dashboard-section"
          aria-labelledby="dashboard-safety-heading"
        >
          <div className="dashboard-section-head">
            <div>
              <h2
                id="dashboard-safety-heading"
                className="dashboard-section-title"
              >
                Safety Shortcuts
              </h2>
              <p className="dashboard-section-description">
                Keep your support network and emergency tools within reach.
              </p>
            </div>
            <ShieldIcon width={20} height={20} />
          </div>

          <div className="dashboard-safety-links">
            <Link to="/trusted-contacts" className="dashboard-safety-link">
              <span className="dashboard-safety-icon">
                <UsersIcon width={18} height={18} />
              </span>
              <span className="dashboard-safety-copy">
                <span className="dashboard-safety-title">Trusted Contacts</span>
                <span className="dashboard-safety-text">
                  Keep your emergency contacts ready.
                </span>
              </span>
              <ArrowRightIcon width={15} height={15} />
            </Link>

            <Link to="/safety" className="dashboard-safety-link">
              <span className="dashboard-safety-icon">
                <ShieldIcon width={18} height={18} />
              </span>
              <span className="dashboard-safety-copy">
                <span className="dashboard-safety-title">
                  Safety &amp; Emergency
                </span>
                <span className="dashboard-safety-text">
                  Trigger an alert or review safety reports.
                </span>
              </span>
              <ArrowRightIcon width={15} height={15} />
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}

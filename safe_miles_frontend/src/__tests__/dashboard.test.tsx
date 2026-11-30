import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { testUser } from '../test/fixtures'
import type {
  AppNotification,
  Booking,
  JoinRequest,
  Ride,
  Trip,
  TripBooking,
} from '../types'

const authMocks = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  registerAccount: vi.fn(),
  updateCurrentUser: vi.fn(),
}))

const tripMocks = vi.hoisted(() => ({
  fetchTrips: vi.fn(),
  fetchTrip: vi.fn(),
  startTrip: vi.fn(),
  completeTrip: vi.fn(),
}))

const bookingMocks = vi.hoisted(() => ({
  createJoinRequest: vi.fn(),
  fetchIncomingRequests: vi.fn(),
  fetchOutgoingRequests: vi.fn(),
  fetchMyBookings: vi.fn(),
  approveJoinRequest: vi.fn(),
  rejectJoinRequest: vi.fn(),
  cancelJoinRequest: vi.fn(),
}))

const rideMocks = vi.hoisted(() => ({
  createRide: vi.fn(),
  updateRide: vi.fn(),
  fetchRides: vi.fn(),
  fetchMyRides: vi.fn(),
  fetchAllRides: vi.fn(),
  fetchRide: vi.fn(),
  cancelRide: vi.fn(),
  deleteRide: vi.fn(),
  hideRide: vi.fn(),
  fetchRideMatches: vi.fn(),
}))

const notificationMocks = vi.hoisted(() => ({
  fetchNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}))

vi.mock('../services/auth', () => authMocks)
vi.mock('../services/trips', () => tripMocks)
vi.mock('../services/bookings', () => bookingMocks)
vi.mock('../services/rides', () => rideMocks)
vi.mock('../services/notifications', () => notificationMocks)
vi.mock('../components/LocationMapPicker', () => ({
  LocationMapPicker: () => null,
}))

const driver = { id: 'd1', full_name: 'Meera Nair', username: 'meera.nair' }
const passenger = {
  id: 'p1',
  full_name: 'Diya Kapoor',
  username: 'diya.kapoor',
}
const secondPassenger = {
  id: 'p2',
  full_name: 'Riya Iyer',
  username: 'riya.iyer',
}
const currentUserDriver = {
  id: testUser.id,
  full_name: testUser.full_name,
  username: testUser.username,
}

const future = new Date(Date.now() + 86_400_000).toISOString()
const past = new Date(Date.now() - 86_400_000).toISOString()

function makeRide(overrides: Partial<Ride> = {}): Ride {
  return {
    id: 'ride-1',
    driver_id: driver.id,
    origin_name: 'Indiranagar, Bengaluru',
    origin_latitude: '12.971900',
    origin_longitude: '77.641200',
    destination_name: 'Koramangala, Bengaluru',
    destination_latitude: '12.935200',
    destination_longitude: '77.624500',
    departure_time: future,
    available_seats: 2,
    capacity_seats: 3,
    price_per_seat: '250.00',
    vehicle_make: 'Honda',
    vehicle_type: 'car',
    vehicle_plate: 'KA01AB1234',
    women_only: true,
    status: 'scheduled',
    created_at: past,
    driver,
    ...overrides,
  }
}

function makeTripBooking(overrides: Partial<TripBooking> = {}): TripBooking {
  return {
    id: 'trip-booking-1',
    passenger,
    seats_booked: 1,
    total_price: '250.00',
    status: 'confirmed',
    created_at: past,
    ...overrides,
  }
}

function makeBooking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'booking-1',
    ride_id: 'ride-1',
    ride: makeRide(),
    passenger,
    seats_booked: 1,
    total_price: '250.00',
    status: 'confirmed',
    created_at: past,
    ...overrides,
  }
}

function makeRequest(overrides: Partial<JoinRequest> = {}): JoinRequest {
  return {
    id: 'request-1',
    ride_id: 'ride-1',
    ride: makeRide(),
    passenger,
    pickup_name: 'Indiranagar, Bengaluru',
    dropoff_name: 'Koramangala, Bengaluru',
    desired_departure_time: future,
    seats_requested: 1,
    status: 'pending',
    created_at: past,
    ...overrides,
  }
}

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip-1',
    status: 'scheduled',
    origin_name: 'Indiranagar, Bengaluru',
    origin_latitude: '12.971900',
    origin_longitude: '77.641200',
    destination_name: 'Koramangala, Bengaluru',
    destination_latitude: '12.935200',
    destination_longitude: '77.624500',
    departure_time: future,
    started_at: null,
    completed_at: null,
    available_seats: 2,
    capacity_seats: 3,
    price_per_seat: '250.00',
    vehicle_make: 'Honda',
    vehicle_type: 'car',
    vehicle_plate: 'KA01AB1234',
    women_only: true,
    driver,
    bookings: [makeTripBooking()],
    viewer_role: 'passenger',
    your_booking: makeTripBooking(),
    ...overrides,
  }
}

function makeNotification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'n1',
    type: 'join_request_received',
    title: 'New join request',
    message: 'Diya asked to join your ride.',
    reference_id: 'request-1',
    is_read: false,
    created_at: past,
    ...overrides,
  }
}

function region(name: string) {
  return screen.getByRole('region', { name })
}

describe('central dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.pushState({}, '', '/dashboard')
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    authMocks.loginAccount.mockResolvedValue(testUser)
    authMocks.logoutAccount.mockResolvedValue(undefined)
    authMocks.registerAccount.mockResolvedValue(testUser)
    authMocks.updateCurrentUser.mockResolvedValue(testUser)
    tripMocks.fetchTrips.mockResolvedValue([])
    bookingMocks.fetchIncomingRequests.mockResolvedValue([])
    bookingMocks.fetchOutgoingRequests.mockResolvedValue([])
    bookingMocks.fetchMyBookings.mockResolvedValue([])
    rideMocks.fetchMyRides.mockResolvedValue({ items: [], total: 0 })
    notificationMocks.fetchNotifications.mockResolvedValue([])
  })

  it('A: shows both actions, empty counts and meaningful empty states for a new user', async () => {
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /welcome back, aarohi/i }),
    ).toBeInTheDocument()
    expect(screen.getByText(/your journeys, bookings and safety/i)).toHaveTextContent(
      'Your journeys, bookings and safety — all in one place.',
    )

    const actions = region('Travel actions')
    expect(
      within(actions).getByRole('heading', { name: 'Find a Ride' }),
    ).toBeInTheDocument()
    expect(
      within(actions).getByRole('heading', { name: 'Offer a Ride' }),
    ).toBeInTheDocument()
    expect(
      within(actions).getByRole('link', { name: 'Find a ride' }),
    ).toHaveAttribute('href', '/rides')
    expect(
      within(actions).getByRole('link', { name: 'Offer a ride' }),
    ).toHaveAttribute('href', '/rides/offer')

    expect(
      await screen.findByRole('link', { name: 'Upcoming bookings: 0' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Rides offered: 0' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Pending requests: 0' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Ongoing trips: 0' }),
    ).toBeInTheDocument()

    expect(
      within(region('Requests Waiting for You')).getByText(
        /you're all caught up! new ride requests will appear here/i,
      ),
    ).toBeInTheDocument()
    expect(
      within(region('Your Upcoming Journeys')).getByText(
        /no upcoming journeys yet/i,
      ),
    ).toBeInTheDocument()
    expect(
      within(region('Ongoing Trips')).getByText(/no trips in progress right now/i),
    ).toBeInTheDocument()
    expect(
      within(region('Recently Completed Trips')).getByText(
        /no completed journeys yet/i,
      ),
    ).toBeInTheDocument()
    expect(
      within(region('Dashboard notifications')).getByText(/no notifications yet/i),
    ).toBeInTheDocument()
  })

  it('B: shows an approved passenger booking as an upcoming journey', async () => {
    const ownBooking = makeBooking({
      id: 'booking-own',
      passenger: {
        id: testUser.id,
        full_name: testUser.full_name,
        username: testUser.username,
      },
    })
    bookingMocks.fetchMyBookings.mockResolvedValue([ownBooking])
    tripMocks.fetchTrips.mockResolvedValue([
      makeTrip({
        id: 'trip-passenger',
        viewer_role: 'passenger',
        driver,
        bookings: [
          makeTripBooking({
            passenger: {
              id: testUser.id,
              full_name: testUser.full_name,
              username: testUser.username,
            },
          }),
        ],
        your_booking: makeTripBooking({
          passenger: {
            id: testUser.id,
            full_name: testUser.full_name,
            username: testUser.username,
          },
        }),
      }),
    ])

    render(<App />)

    expect(
      await screen.findByRole('link', { name: 'Upcoming bookings: 1' }),
    ).toBeInTheDocument()
    const upcoming = region('Your Upcoming Journeys')
    expect(within(upcoming).getByText(/you're joining/i)).toBeInTheDocument()
    expect(within(upcoming).getByText('Meera Nair')).toBeInTheDocument()
    expect(within(upcoming).getByText('Confirmed')).toBeInTheDocument()
  })

  it('C: shows only actionable incoming requests and counts offered rides', async () => {
    const offeredRide = makeRide({
      id: 'ride-offered',
      driver_id: testUser.id,
      driver: currentUserDriver,
    })
    rideMocks.fetchMyRides.mockResolvedValue({
      items: [offeredRide],
      total: 1,
    })
    bookingMocks.fetchIncomingRequests.mockResolvedValue([
      makeRequest({ id: 'request-pending', ride: offeredRide }),
      makeRequest({
        id: 'request-approved',
        ride: offeredRide,
        passenger: secondPassenger,
        status: 'approved',
      }),
      makeRequest({
        id: 'request-cancelled-ride',
        ride: makeRide({ id: 'ride-cancelled', status: 'cancelled' }),
      }),
    ])

    render(<App />)

    expect(
      await screen.findByRole('link', { name: 'Rides offered: 1' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Pending requests: 1' }),
    ).toBeInTheDocument()

    const requests = region('Requests Waiting for You')
    expect(within(requests).getByText('Diya Kapoor')).toBeInTheDocument()
    expect(within(requests).getByText('Pending')).toBeInTheDocument()
    expect(within(requests).queryByText('Riya Iyer')).not.toBeInTheDocument()
    expect(
      within(requests).getByRole('link', { name: /review request/i }),
    ).toHaveAttribute('href', '/rides/requests')
  })

  it('D: shows driver and passenger activity together without duplicate counts', async () => {
    const offeredRide = makeRide({
      id: 'ride-offered',
      driver_id: testUser.id,
      driver: currentUserDriver,
    })
    rideMocks.fetchMyRides.mockResolvedValue({
      items: [offeredRide],
      total: 1,
    })
    bookingMocks.fetchMyBookings.mockResolvedValue([
      makeBooking({
        id: 'booking-own',
        passenger: {
          id: testUser.id,
          full_name: testUser.full_name,
          username: testUser.username,
        },
      }),
    ])
    tripMocks.fetchTrips.mockResolvedValue([
      makeTrip({
        id: 'trip-driver',
        viewer_role: 'driver',
        driver: currentUserDriver,
        bookings: [makeTripBooking()],
        your_booking: null,
      }),
      makeTrip({
        id: 'trip-passenger',
        viewer_role: 'passenger',
        driver,
        bookings: [
          makeTripBooking({
            passenger: {
              id: testUser.id,
              full_name: testUser.full_name,
              username: testUser.username,
            },
          }),
        ],
      }),
    ])

    render(<App />)

    expect(
      await screen.findByRole('link', { name: 'Upcoming bookings: 1' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Rides offered: 1' }),
    ).toBeInTheDocument()

    const upcoming = region('Your Upcoming Journeys')
    expect(within(upcoming).getByText(/you're driving/i)).toBeInTheDocument()
    expect(within(upcoming).getByText(/you're joining/i)).toBeInTheDocument()
  })

  it('E: reflects scheduled, ongoing and completed trip statuses after refresh', async () => {
    const user = userEvent.setup()
    tripMocks.fetchTrips
      .mockResolvedValueOnce([makeTrip({ id: 'trip-scheduled', status: 'scheduled' })])
      .mockResolvedValueOnce([
        makeTrip({
          id: 'trip-ongoing',
          status: 'in_progress',
          started_at: past,
        }),
      ])
      .mockResolvedValueOnce([
        makeTrip({
          id: 'trip-completed',
          status: 'completed',
          completed_at: past,
        }),
      ])

    render(<App />)

    await screen.findByRole('heading', { name: /welcome back, aarohi/i })
    expect(
      await within(region('Your Upcoming Journeys')).findByText('Upcoming'),
    ).toBeInTheDocument()
    expect(
      within(region('Ongoing Trips')).getByText(/no trips in progress right now/i),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Refresh dashboard' }))
    await waitFor(() =>
      expect(within(region('Ongoing Trips')).getByText('Ongoing')).toBeInTheDocument(),
    )
    expect(
      within(region('Ongoing Trips')).getByText('Started'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Refresh dashboard' }))
    await waitFor(() =>
      expect(
        within(region('Recently Completed Trips')).getByText('Completed'),
      ).toBeInTheDocument(),
    )
    expect(
      within(region('Ongoing Trips')).getByText(/no trips in progress right now/i),
    ).toBeInTheDocument()
  })

  it('F: shows notification counts, recent notes and working safety shortcuts', async () => {
    notificationMocks.fetchNotifications.mockResolvedValue([
      makeNotification({ id: 'n1', title: 'New join request' }),
      makeNotification({
        id: 'n2',
        title: 'Trip started',
        message: 'Your journey is now in progress.',
      }),
      makeNotification({ id: 'n3', is_read: true, title: 'Request approved' }),
    ])

    render(<App />)

    await screen.findByRole('heading', { name: /welcome back, aarohi/i })
    expect(
      await within(region('Dashboard notifications')).findByText('2 unread'),
    ).toBeInTheDocument()
    expect(within(region('Dashboard notifications')).getByText('New join request')).toBeInTheDocument()
    expect(within(region('Dashboard notifications')).getByText('Trip started')).toBeInTheDocument()
    expect(
      within(region('Dashboard notifications')).getByRole('link', { name: /view all/i }),
    ).toHaveAttribute('href', '/notifications')

    const safety = region('Safety Shortcuts')
    expect(
      within(safety).getByRole('link', { name: /trusted contacts/i }),
    ).toHaveAttribute('href', '/trusted-contacts')
    expect(
      within(safety).getByRole('link', { name: /safety & emergency/i }),
    ).toHaveAttribute('href', '/safety')
  })

  it('isolates a failed section and recovers on retry', async () => {
    const user = userEvent.setup()
    tripMocks.fetchTrips.mockRejectedValueOnce(new Error('network'))

    render(<App />)

    expect(
      await screen.findByText(
        /some dashboard information could not be loaded/i,
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(
      within(region('Ongoing Trips')).getByText(/could not load your trips/i),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('link', { name: 'Upcoming bookings: 0' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /try again/i }))
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    )
    expect(
      within(region('Ongoing Trips')).getByText(/no trips in progress right now/i),
    ).toBeInTheDocument()
  })
})

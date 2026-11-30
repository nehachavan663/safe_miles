import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { testUser } from '../test/fixtures'
import type { AppNotification, Booking, JoinRequest, Ride, Trip } from '../types'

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
  fetchIncomingRequests: vi.fn(),
  fetchOutgoingRequests: vi.fn(),
  fetchMyBookings: vi.fn(),
  createJoinRequest: vi.fn(),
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
}))

vi.mock('../services/auth', () => authMocks)
vi.mock('../services/trips', () => tripMocks)
vi.mock('../services/bookings', () => bookingMocks)
vi.mock('../services/notifications', () => notificationMocks)
vi.mock('../services/rides', () => rideMocks)
vi.mock('../components/LocationMapPicker', () => ({
  LocationMapPicker: () => null,
}))

const driver = { id: 'd1', full_name: 'Meera Nair', username: 'meera.nair' }
const passenger = {
  id: 'p1',
  full_name: 'Diya Kapoor',
  username: 'diya.kapoor',
}

const ride: Ride = {
  id: 'ride-1',
  driver_id: driver.id,
  origin_name: 'Indiranagar, Bengaluru',
  origin_latitude: '12.971900',
  origin_longitude: '77.641200',
  destination_name: 'Koramangala, Bengaluru',
  destination_latitude: '12.935200',
  destination_longitude: '77.624500',
  departure_time: '2030-01-01T10:00:00Z',
  available_seats: 1,
  price_per_seat: '250.00',
  vehicle_make: 'Honda',
  vehicle_type: 'car',
  vehicle_plate: 'KA01AB1234',
  women_only: true,
  status: 'scheduled',
  created_at: '2026-11-25T10:00:00Z',
  driver,
}

function trip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip-1',
    status: 'scheduled',
    origin_name: ride.origin_name,
    origin_latitude: ride.origin_latitude,
    origin_longitude: ride.origin_longitude,
    destination_name: ride.destination_name,
    destination_latitude: ride.destination_latitude,
    destination_longitude: ride.destination_longitude,
    departure_time: ride.departure_time,
    started_at: null,
    completed_at: null,
    available_seats: 1,
    price_per_seat: '250.00',
    vehicle_make: 'Honda',
    vehicle_type: 'car',
    vehicle_plate: 'KA01AB1234',
    women_only: true,
    driver,
    bookings: [],
    viewer_role: 'driver',
    your_booking: null,
    ...overrides,
  }
}

const trips: Trip[] = [
  trip({ id: 'trip-upcoming' }),
  trip({ id: 'trip-active', status: 'in_progress' }),
  trip({ id: 'trip-completed', status: 'completed' }),
]

const confirmedBooking: Booking = {
  id: 'booking-1',
  ride_id: ride.id,
  ride,
  passenger,
  seats_booked: 2,
  total_price: '500.00',
  status: 'confirmed',
  created_at: '2026-11-25T10:00:00Z',
}

const pendingRequest: JoinRequest = {
  id: 'request-1',
  ride_id: ride.id,
  ride,
  passenger,
  pickup_name: ride.origin_name,
  dropoff_name: ride.destination_name,
  desired_departure_time: ride.departure_time,
  seats_requested: 2,
  status: 'pending',
  created_at: '2026-11-25T10:00:00Z',
}

const note: AppNotification = {
  id: 'n1',
  type: 'join_request_received',
  title: 'New join request',
  message: 'Diya asked to join your ride.',
  reference_id: pendingRequest.id,
  is_read: false,
  created_at: '2026-11-25T10:05:00Z',
}

describe('dashboard and request visibility without My Trips', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    tripMocks.fetchTrips.mockResolvedValue(trips)
    bookingMocks.fetchIncomingRequests.mockResolvedValue([pendingRequest])
    bookingMocks.fetchOutgoingRequests.mockResolvedValue([])
    bookingMocks.fetchMyBookings.mockResolvedValue([])
    rideMocks.fetchMyRides.mockResolvedValue({ items: [], total: 0 })
    notificationMocks.fetchNotifications.mockResolvedValue([note])
  })

  it('shows the central dashboard with live counts and no My Trips shortcuts', async () => {
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /welcome back, aarohi/i }),
    ).toBeInTheDocument()

    const travelActions = screen.getByRole('region', { name: 'Travel actions' })
    expect(
      within(travelActions).getByRole('heading', { name: 'Find a Ride' }),
    ).toBeInTheDocument()
    expect(
      within(travelActions).getByRole('heading', { name: 'Offer a Ride' }),
    ).toBeInTheDocument()
    expect(
      within(travelActions).getByRole('link', { name: /find a ride/i }),
    ).toHaveAttribute('href', '/rides')
    expect(
      within(travelActions).getByRole('link', { name: /offer a ride/i }),
    ).toHaveAttribute('href', '/rides/offer')

    expect(
      await screen.findByRole('link', { name: 'Upcoming bookings: 0' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Rides offered: 0' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Pending requests: 1' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Ongoing trips: 1' }),
    ).toBeInTheDocument()

    const requestsSection = screen.getByRole('region', {
      name: 'Requests Waiting for You',
    })
    expect(
      within(requestsSection).getByText('Diya Kapoor'),
    ).toBeInTheDocument()
    expect(
      within(requestsSection).getByRole('link', { name: /view requests/i }),
    ).toHaveAttribute('href', '/rides/requests')

    const upcomingSection = screen.getByRole('region', {
      name: 'Your Upcoming Journeys',
    })
    expect(
      within(upcomingSection).getByText(/indiranagar, bengaluru/i),
    ).toBeInTheDocument()
    expect(
      within(upcomingSection).getByText(/you're driving/i),
    ).toBeInTheDocument()

    const ongoingSection = screen.getByRole('region', { name: 'Ongoing Trips' })
    expect(within(ongoingSection).getByText('Ongoing')).toBeInTheDocument()

    const completedSection = screen.getByRole('region', {
      name: 'Recently Completed Trips',
    })
    expect(within(completedSection).getByText('Completed')).toBeInTheDocument()

    expect(screen.getByText('New join request')).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /my trips/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /open my trips/i }),
    ).not.toBeInTheDocument()
  })

  it('shows confirmed bookings in Ride Requests with no trip controls', async () => {
    window.history.pushState({}, '', '/rides/requests')
    bookingMocks.fetchMyBookings.mockResolvedValue([confirmedBooking])
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: 'Confirmed bookings' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
    expect(screen.getByText('₹500.00')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /start trip/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /complete trip/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /my trips/i }),
    ).not.toBeInTheDocument()
  })

  it('lets the driver start and complete a trip from Ride Requests', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides/requests')
    bookingMocks.fetchMyBookings.mockResolvedValue([confirmedBooking])
    let tripData = trip({ id: ride.id, status: 'scheduled' })
    tripMocks.fetchTrips.mockImplementation(async () => [tripData])
    tripMocks.startTrip.mockImplementation(async (rideId: string) => {
      tripData = { ...tripData, id: rideId, status: 'in_progress' }
      return tripData
    })
    tripMocks.completeTrip.mockImplementation(async (rideId: string) => {
      tripData = { ...tripData, id: rideId, status: 'completed' }
      return tripData
    })
    render(<App />)

    await screen.findByRole('heading', { name: 'Confirmed bookings' })
    expect(screen.getByText('Upcoming')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /start trip/i }))
    const startDialog = screen.getByRole('dialog', {
      name: /start this trip/i,
    })
    expect(startDialog).toHaveTextContent(
      'Confirmed passengers will see the trip as Ongoing.',
    )
    await user.click(
      within(startDialog).getByRole('button', { name: 'Start trip' }),
    )
    await waitFor(() =>
      expect(tripMocks.startTrip).toHaveBeenCalledWith(ride.id),
    )
    expect(
      await screen.findByRole('button', { name: /complete trip/i }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Ongoing')).toBeInTheDocument()
    expect(
      await screen.findByText('Trip started. Passengers were notified.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /complete trip/i }))
    const completeDialog = screen.getByRole('dialog', {
      name: /complete this trip/i,
    })
    expect(completeDialog).toHaveTextContent(
      'Confirmed passengers will see the trip as Completed.',
    )
    await user.click(
      within(completeDialog).getByRole('button', { name: 'Complete trip' }),
    )
    await waitFor(() =>
      expect(tripMocks.completeTrip).toHaveBeenCalledWith(ride.id),
    )
    expect(
      await screen.findByText('Trip completed. Passengers were notified.'),
    ).toBeInTheDocument()
    expect(await screen.findByText('Completed')).toBeInTheDocument()
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /complete trip/i }),
      ).not.toBeInTheDocument(),
    )
  })

  it('keeps trip controls read-only for passengers', async () => {
    window.history.pushState({}, '', '/rides/requests')
    bookingMocks.fetchMyBookings.mockResolvedValue([confirmedBooking])
    tripMocks.fetchTrips.mockResolvedValue([
      trip({ id: ride.id, status: 'scheduled', viewer_role: 'passenger' }),
    ])
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: 'Confirmed bookings' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Upcoming')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /start trip/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /complete trip/i }),
    ).not.toBeInTheDocument()
  })

  it('does not expose the removed My Trips route', async () => {
    window.history.pushState({}, '', '/trips')
    render(<App />)

    expect(
      await screen.findByRole('heading', {
        name: /this route is off the map/i,
      }),
    ).toBeInTheDocument()
  })
})

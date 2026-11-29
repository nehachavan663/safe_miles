import { render, screen, waitFor } from '@testing-library/react'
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

const notificationMocks = vi.hoisted(() => ({
  fetchNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
}))

vi.mock('../services/auth', () => authMocks)
vi.mock('../services/trips', () => tripMocks)
vi.mock('../services/bookings', () => bookingMocks)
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
  vehicle_model: 'Honda City',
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
    vehicle_model: 'Honda City',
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
    notificationMocks.fetchNotifications.mockResolvedValue([note])
  })

  it('shows live dashboard counts without My Trips shortcuts', async () => {
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /welcome back, aarohi/i }),
    ).toBeInTheDocument()
    expect(
      (await screen.findByText('Upcoming trips')).closest('.metric-card'),
    ).toHaveTextContent('1')
    expect(
      screen.getByText('Active trips').closest('.metric-card'),
    ).toHaveTextContent('1')
    expect(
      screen.getByText('Completed').closest('.metric-card'),
    ).toHaveTextContent('1')
    expect(
      screen.getByText('Pending requests').closest('.metric-card'),
    ).toHaveTextContent('1')
    expect(screen.getByText('New join request')).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /my trips/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /open my trips/i }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /review requests/i })).toHaveAttribute(
      'href',
      '/rides/requests',
    )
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
    expect(screen.getByText('Scheduled')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /start trip/i }))
    await waitFor(() =>
      expect(tripMocks.startTrip).toHaveBeenCalledWith(ride.id),
    )
    expect(
      await screen.findByRole('button', { name: /complete trip/i }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Trip started. Passengers were notified.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /complete trip/i }))
    await waitFor(() =>
      expect(tripMocks.completeTrip).toHaveBeenCalledWith(ride.id),
    )
    expect(
      await screen.findByText('Trip completed. Passengers were notified.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /complete trip/i }),
    ).not.toBeInTheDocument()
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
    expect(screen.getByText('Scheduled')).toBeInTheDocument()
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

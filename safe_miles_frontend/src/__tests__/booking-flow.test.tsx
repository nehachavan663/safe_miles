import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { testUser } from '../test/fixtures'
import type {
  Booking,
  JoinRequest,
  LocationSuggestion,
  RideMatch,
  RideMatchSearch,
  RideMatchesResponse,
} from '../types'

const authMocks = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  registerAccount: vi.fn(),
  updateCurrentUser: vi.fn(),
}))

const rideMocks = vi.hoisted(() => ({
  createRide: vi.fn(),
  fetchRides: vi.fn(),
  fetchMyRides: vi.fn(),
  fetchAllRides: vi.fn(),
  fetchRide: vi.fn(),
  cancelRide: vi.fn(),
  deleteRide: vi.fn(),
  hideRide: vi.fn(),
  fetchRideMatches: vi.fn(),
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

const tripMocks = vi.hoisted(() => ({
  fetchTrips: vi.fn(),
  startTrip: vi.fn(),
  completeTrip: vi.fn(),
}))

const geocodingMocks = vi.hoisted(() => ({
  searchLocations: vi.fn(),
  resolveMapLocation: vi.fn(),
  createMapFallbackLocation: vi.fn(),
}))

const routingMocks = vi.hoisted(() => ({
  fetchRoadRoute: vi.fn(),
}))

vi.mock('../services/auth', () => authMocks)
vi.mock('../services/rides', () => rideMocks)
vi.mock('../services/bookings', () => bookingMocks)
vi.mock('../services/trips', () => tripMocks)
vi.mock('../services/geocoding', () => geocodingMocks)
vi.mock('../services/routing', () => routingMocks)
vi.mock('../components/LocationMapPicker', () => ({
  LocationMapPicker: () => null,
}))

const pickup: LocationSuggestion = {
  id: 'photon:pickup',
  name: 'Indiranagar',
  label: 'Indiranagar, Bengaluru, Karnataka',
  address: '100 Feet Road, Indiranagar, Bengaluru, Karnataka, India',
  area: 'Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  latitude: 12.9719,
  longitude: 77.6412,
}

const destination: LocationSuggestion = {
  id: 'photon:destination',
  name: 'Koramangala',
  label: 'Koramangala, Bengaluru, Karnataka',
  address: '80 Feet Road, Koramangala, Bengaluru, Karnataka, India',
  area: 'Koramangala',
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  latitude: 12.9352,
  longitude: 77.6245,
}

const driver = {
  id: 'driver-1',
  full_name: 'Meera Nair',
  username: 'meera.nair',
}

const passenger = {
  id: 'passenger-1',
  full_name: 'Diya Kapoor',
  username: 'diya.kapoor',
}

const ride = {
  id: 'ride-1',
  origin_name: 'Indiranagar, Bengaluru',
  destination_name: 'Koramangala, Bengaluru',
  departure_time: '2030-01-01T10:00:00Z',
  available_seats: 3,
  price_per_seat: '250.00',
  women_only: true,
  status: 'scheduled',
  driver,
}

const match: RideMatch = {
  ride_id: ride.id,
  driver,
  origin_name: ride.origin_name,
  origin_latitude: '12.971900',
  origin_longitude: '77.641200',
  destination_name: ride.destination_name,
  destination_latitude: '12.935200',
  destination_longitude: '77.624500',
  departure_time: ride.departure_time,
  available_seats: 3,
  price_per_seat: '250.00',
  vehicle_make: 'Honda',
  vehicle_type: 'car',
  vehicle_plate: 'KA01AB1234',
  women_only: true,
  status: 'scheduled',
  compatibility_score: 92,
  route_compatibility_score: 95,
  time_compatibility_score: 90,
  proximity_score: 88,
  preference_score: 100,
  pickup_distance_km: 0.4,
  destination_distance_km: 0.6,
  departure_time_difference_minutes: 5,
  direction_difference_degrees: 8,
  explanations: ['Pickup is close to your request.'],
  route_estimation_note: 'Estimated from endpoint coordinates.',
}

const matchSearch: RideMatchSearch = {
  pickup_name: pickup.label,
  pickup_latitude: '12.971900',
  pickup_longitude: '77.641200',
  destination_name: destination.label,
  destination_latitude: '12.935200',
  destination_longitude: '77.624500',
  desired_departure_time: '2030-01-01T10:00:00.000Z',
  time_flexibility_minutes: 30,
  seats_required: 1,
  women_only: true,
  women_only_eligible: true,
  eligibility_note: null,
}

const matchesResponse: RideMatchesResponse = {
  matches: [match],
  total_matches: 1,
  candidates_evaluated: 2,
  search: matchSearch,
}

function makeRequest(status: JoinRequest['status']): JoinRequest {
  return {
    id: `request-${status}`,
    ride_id: ride.id,
    ride,
    passenger,
    pickup_name: ride.origin_name,
    dropoff_name: ride.destination_name,
    desired_departure_time: ride.departure_time,
    seats_requested: 2,
    status,
    created_at: '2026-11-25T10:00:00Z',
  }
}

const booking: Booking = {
  id: 'booking-1',
  ride_id: ride.id,
  ride,
  passenger,
  seats_booked: 2,
  total_price: '500.00',
  status: 'confirmed',
  created_at: '2026-11-25T10:00:00Z',
}

async function findRide(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { name: /browse upcoming rides/i })
  await user.type(screen.getByLabelText('Pickup location'), 'Indiranagar')
  await user.click(
    await screen.findByRole('option', { name: /Indiranagar/i }),
  )
  await user.type(screen.getByLabelText('Destination location'), 'Koramangala')
  await user.click(
    await screen.findByRole('option', { name: /Koramangala/i }),
  )
  fireEvent.change(screen.getByLabelText('Departure date and time'), {
    target: { value: '2030-01-01T10:00' },
  })
  await user.click(screen.getByRole('button', { name: /search rides/i }))
  await screen.findByText(/1 match found/i)
}

describe('booking and join request flows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.pushState({}, '', '/rides')
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    rideMocks.fetchMyRides.mockResolvedValue({ items: [], total: 0 })
    rideMocks.fetchAllRides.mockResolvedValue({ items: [], total: 0 })
    rideMocks.fetchRides.mockResolvedValue({ items: [], total: 0 })
    rideMocks.fetchRideMatches.mockResolvedValue(matchesResponse)
    bookingMocks.fetchOutgoingRequests.mockResolvedValue([])
    bookingMocks.fetchIncomingRequests.mockResolvedValue([])
    bookingMocks.fetchMyBookings.mockResolvedValue([])
    tripMocks.fetchTrips.mockResolvedValue([])
    bookingMocks.createJoinRequest.mockResolvedValue({
      id: 'request-new',
      ride_id: ride.id,
      status: 'pending',
    })
    bookingMocks.approveJoinRequest.mockImplementation(async () =>
      makeRequest('approved'),
    )
    bookingMocks.rejectJoinRequest.mockImplementation(async () =>
      makeRequest('rejected'),
    )
    bookingMocks.cancelJoinRequest.mockImplementation(async () =>
      makeRequest('cancelled'),
    )
    geocodingMocks.searchLocations.mockImplementation(async (query: string) =>
      query.toLowerCase().includes('indira') ? [pickup] : [destination],
    )
    geocodingMocks.resolveMapLocation.mockResolvedValue(pickup)
    geocodingMocks.createMapFallbackLocation.mockImplementation(
      (latitude: number, longitude: number) => ({
        id: `map:${latitude}`,
        name: 'Pinned location',
        label: 'Pinned location',
        address: '',
        area: null,
        city: null,
        state: null,
        country: null,
        latitude,
        longitude,
        source: 'map',
      }),
    )
    routingMocks.fetchRoadRoute.mockResolvedValue({
      coordinates: [
        [12.9719, 77.6412],
        [12.9352, 77.6245],
      ],
      distanceKm: 6,
      durationMinutes: 18,
    })
  })

  it('links Find a Ride and Offer a Ride in both directions', async () => {
    const user = userEvent.setup()
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    expect(screen.getByRole('link', { name: 'Offer a ride' })).toHaveAttribute(
      'href',
      '/rides/offer',
    )

    await user.click(screen.getByRole('link', { name: 'Offer a ride' }))
    expect(
      await screen.findByRole('heading', {
        name: /publish a ride/i,
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Find a ride' })).toHaveAttribute(
      'href',
      '/rides',
    )
  })

  it('warns before discarding unsaved ride form changes', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    expect(
      await screen.findByRole('heading', {
        name: /publish a ride/i,
      }),
    ).toBeInTheDocument()

    await user.type(screen.getByLabelText('Vehicle plate'), 'KA01ZZ9999')
    await user.click(screen.getByRole('link', { name: 'Find a ride' }))

    const dialog = await screen.findByRole('dialog', {
      name: /leave without saving/i,
    })
    expect(dialog).toHaveTextContent('Nothing has been published.')
    expect(window.location.pathname).toBe('/rides/offer')

    await user.click(screen.getByRole('button', { name: 'Keep editing' }))
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: /leave without saving/i }),
      ).not.toBeInTheDocument(),
    )
    expect(window.location.pathname).toBe('/rides/offer')

    await user.click(screen.getByRole('link', { name: 'Find a ride' }))
    await user.click(screen.getByRole('button', { name: 'Discard and leave' }))
    expect(
      await screen.findByRole('heading', { name: /browse upcoming rides/i }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/rides')
  })

  it('submits a join request with the selected seat count and shows pending', async () => {
    const user = userEvent.setup()
    render(<App />)

    await findRide(user)
    await user.click(screen.getByRole('button', { name: /request to join/i }))

    const dialog = await screen.findByRole('dialog', {
      name: /request to join this ride/i,
    })
    expect(dialog).toHaveTextContent('Meera Nair')
    expect(dialog).toHaveTextContent('Indiranagar, Bengaluru')
    expect(dialog).toHaveTextContent(/Honda/)
    expect(dialog).toHaveTextContent(/Car/)
    expect(dialog).toHaveTextContent('92% compatibility')
    expect(dialog).toHaveTextContent('Pickup is close to your request.')

    await user.selectOptions(
      screen.getByLabelText('Seats to request'),
      '2',
    )
    await user.click(
      screen.getByRole('button', { name: /send request/i }),
    )

    await waitFor(() =>
      expect(bookingMocks.createJoinRequest).toHaveBeenCalledWith({
        ride_id: ride.id,
        seats_requested: 2,
      }),
    )
    expect(
      await screen.findByText(/request sent\. the driver will review/i),
    ).toBeInTheDocument()
    expect(screen.getByText('Request pending')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /review request status/i }),
    ).toHaveAttribute('href', '/rides/requests')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('prevents duplicate submissions while a request is in flight', async () => {
    const user = userEvent.setup()
    let resolveRequest: (value: unknown) => void = () => undefined
    bookingMocks.createJoinRequest.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve
        }),
    )

    render(<App />)
    await findRide(user)
    await user.click(screen.getByRole('button', { name: /request to join/i }))

    const sendButton = await screen.findByRole('button', {
      name: /send request/i,
    })
    await user.click(sendButton)
    await user.click(sendButton)
    expect(bookingMocks.createJoinRequest).toHaveBeenCalledTimes(1)

    resolveRequest({ id: 'request-new', ride_id: ride.id, status: 'pending' })
    await waitFor(() =>
      expect(screen.getByText('Request pending')).toBeInTheDocument(),
    )
  })

  it('limits selectable seats to the available count', async () => {
    const user = userEvent.setup()
    rideMocks.fetchRideMatches.mockResolvedValue({
      ...matchesResponse,
      matches: [{ ...match, available_seats: 2 }],
    })
    render(<App />)

    await findRide(user)
    await user.click(screen.getByRole('button', { name: /request to join/i }))
    const dialog = await screen.findByRole('dialog')

    const options = within(dialog)
      .getAllByRole('option')
      .map((option) => option.textContent)
    expect(options).toEqual(['1', '2'])
  })

  it('shows pending status from previously submitted requests', async () => {
    const user = userEvent.setup()
    bookingMocks.fetchOutgoingRequests.mockResolvedValue([
      makeRequest('pending'),
    ])
    render(<App />)

    await findRide(user)
    expect(screen.getByText('Request pending')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /request to join/i }),
    ).not.toBeInTheDocument()
  })

  it('refreshes a pending request status from the confirmation', async () => {
    const user = userEvent.setup()
    bookingMocks.fetchOutgoingRequests
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([makeRequest('approved')])
    render(<App />)

    await findRide(user)
    await user.click(screen.getByRole('button', { name: /request to join/i }))
    await user.click(
      await screen.findByRole('button', { name: /send request/i }),
    )
    await screen.findByText(/request sent\. the driver will review/i)

    await user.click(screen.getByRole('button', { name: /refresh status/i }))
    await waitFor(() =>
      expect(screen.getByText('Request approved')).toBeInTheDocument(),
    )
  })

  it('lists incoming driver requests and approves one', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides/requests')
    bookingMocks.fetchIncomingRequests.mockImplementation(async () =>
      bookingMocks.approveJoinRequest.mock.calls.length > 0
        ? [makeRequest('approved')]
        : [makeRequest('pending')],
    )
    render(<App />)

    await screen.findByRole('heading', { name: 'Incoming requests' })
    expect(await screen.findByText('Diya Kapoor')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Sent requests' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /approve request/i }))

    await waitFor(() =>
      expect(bookingMocks.approveJoinRequest).toHaveBeenCalledWith(
        makeRequest('pending').id,
      ),
    )
    expect(
      await screen.findByText(/a booking was created and seats were updated/i),
    ).toBeInTheDocument()
    expect(screen.getByText('Request approved')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /approve request/i }),
    ).not.toBeInTheDocument()
  })

  it('rejects an incoming request', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides/requests')
    bookingMocks.fetchIncomingRequests.mockImplementation(async () =>
      bookingMocks.rejectJoinRequest.mock.calls.length > 0
        ? [makeRequest('rejected')]
        : [makeRequest('pending')],
    )
    render(<App />)

    await screen.findByRole('heading', { name: 'Incoming requests' })
    await screen.findByText('Diya Kapoor')
    await user.click(screen.getByRole('button', { name: /reject request/i }))

    await waitFor(() =>
      expect(bookingMocks.rejectJoinRequest).toHaveBeenCalledTimes(1),
    )
    expect(await screen.findByText('Request rejected')).toBeInTheDocument()
  })

  it('shows incoming and sent requests together and cancels a pending request', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides/requests')
    bookingMocks.fetchIncomingRequests.mockResolvedValue([makeRequest('pending')])
    bookingMocks.fetchOutgoingRequests.mockResolvedValue([
      makeRequest('pending'),
      makeRequest('approved'),
      makeRequest('rejected'),
      makeRequest('cancelled'),
    ])
    render(<App />)

    await screen.findByRole('heading', { name: 'Incoming requests' })
    expect(
      screen.getByRole('heading', { name: 'Sent requests' }),
    ).toBeInTheDocument()
    expect((await screen.findAllByText('Meera Nair')).length).toBeGreaterThan(0)
    const cancelButtons = screen.getAllByRole('button', {
      name: /cancel request/i,
    })
    expect(cancelButtons).toHaveLength(2)

    await user.click(cancelButtons[0])
    const dialog = await screen.findByRole('dialog', {
      name: /cancel this request\?/i,
    })
    expect(dialog).toHaveTextContent('driver will no longer see')
    await user.click(
      within(dialog).getByRole('button', { name: /cancel request/i }),
    )

    await waitFor(() =>
      expect(bookingMocks.cancelJoinRequest).toHaveBeenCalledWith(
        makeRequest('pending').id,
      ),
    )
    expect(
      await screen.findByText(/any confirmed booking was cancelled/i),
    ).toBeInTheDocument()
  })

  it('shows bookings for both participants', async () => {
    window.history.pushState({}, '', '/rides/requests')
    bookingMocks.fetchMyBookings.mockResolvedValue([booking])
    render(<App />)

    await screen.findByRole('heading', { name: 'Confirmed bookings' })
    expect(await screen.findByText('Confirmed')).toBeInTheDocument()
    expect(screen.getByText(/seats booked/i)).toBeInTheDocument()
    expect(screen.getByText('₹500.00')).toBeInTheDocument()
  })

  it('renders loading, empty and error states', async () => {
    window.history.pushState({}, '', '/rides/requests')
    let resolveIncoming: (value: JoinRequest[]) => void = () => undefined
    bookingMocks.fetchIncomingRequests.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveIncoming = resolve
        }),
    )
    const view = render(<App />)

    expect(await screen.findByText(/loading your requests/i)).toBeInTheDocument()
    resolveIncoming([])
    await screen.findByRole('heading', { name: 'Incoming requests' })
    await screen.findByText(/no incoming requests/i)
    view.unmount()

    bookingMocks.fetchIncomingRequests.mockRejectedValueOnce(
      new Error('offline'),
    )
    render(<App />)
    expect(
      await screen.findByText(/could not load requests/i),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /try again/i }),
    ).toBeInTheDocument()
  })
})

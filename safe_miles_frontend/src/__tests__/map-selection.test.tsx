import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { testUser } from '../test/fixtures'
import type {
  LocationSuggestion,
  RideMatch,
  RideMatchesResponse,
  SelectedLocation,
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
  fetchRideMatches: vi.fn(),
  cancelRide: vi.fn(),
  deleteRide: vi.fn(),
  hideRide: vi.fn(),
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
vi.mock('../services/geocoding', () => geocodingMocks)
vi.mock('../services/routing', () => routingMocks)
vi.mock('../components/LocationMapPicker', async () => {
  const React = await import('react')
  return {
    LocationMapPicker: (props: {
      activeTarget: 'pickup' | 'destination'
      onActiveTargetChange: (target: 'pickup' | 'destination') => void
      onSelect: (target: 'pickup' | 'destination', lat: number, lng: number) => void
    }) =>
      React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => props.onActiveTargetChange('pickup'),
          },
          'Pickup',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => props.onActiveTargetChange('destination'),
          },
          'Destination',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => props.onSelect('pickup', 12.98, 77.65),
          },
          'Set pickup on map',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => props.onSelect('destination', 12.94, 77.63),
          },
          'Set destination on map',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => props.onSelect('destination', 12.93, 77.62),
          },
          'Drag destination pin',
        ),
        React.createElement('span', null, `Map target: ${props.activeTarget}`),
      ),
  }
})

const pickup: LocationSuggestion = {
  id: 'p', name: 'Indiranagar', label: 'Indiranagar, Bengaluru, Karnataka',
  address: '100 Feet Road, Indiranagar, Bengaluru', area: 'Indiranagar',
  city: 'Bengaluru', state: 'Karnataka', country: 'India',
  latitude: 12.9719, longitude: 77.6412,
}
const destination: LocationSuggestion = {
  id: 'd', name: 'Koramangala', label: 'Koramangala, Bengaluru, Karnataka',
  address: '80 Feet Road, Koramangala, Bengaluru', area: 'Koramangala',
  city: 'Bengaluru', state: 'Karnataka', country: 'India',
  latitude: 12.9352, longitude: 77.6245,
}

const match: RideMatch = {
  ride_id: 'ride-1',
  driver: { id: 'd1', full_name: 'Meera Nair', username: 'meera.nair' },
  origin_name: 'Indiranagar, Bengaluru',
  origin_latitude: '12.980000',
  origin_longitude: '77.650000',
  destination_name: 'Koramangala, Bengaluru',
  destination_latitude: '12.940000',
  destination_longitude: '77.630000',
  departure_time: '2030-01-01T10:00:00Z',
  available_seats: 3,
  price_per_seat: '250.00',
  vehicle_make: 'Honda',
  vehicle_type: 'car',
  vehicle_plate: null,
  women_only: true,
  status: 'scheduled',
  compatibility_score: 90,
  route_compatibility_score: 90,
  time_compatibility_score: 90,
  proximity_score: 90,
  preference_score: 100,
  pickup_distance_km: 0.2,
  destination_distance_km: 0.2,
  departure_time_difference_minutes: 2,
  direction_difference_degrees: 4,
  explanations: [],
  route_estimation_note: 'Estimate',
}

const matchesResponse: RideMatchesResponse = {
  matches: [match],
  total_matches: 1,
  candidates_evaluated: 1,
  search: {
    pickup_name: 'Indiranagar',
    pickup_latitude: '12.980000',
    pickup_longitude: '77.650000',
    destination_name: 'Koramangala',
    destination_latitude: '12.940000',
    destination_longitude: '77.630000',
    desired_departure_time: '2030-01-01T10:00:00.000Z',
    time_flexibility_minutes: 30,
    seats_required: 1,
    women_only: true,
    women_only_eligible: true,
    eligibility_note: null,
  },
}

async function selectAutocomplete(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  query: string,
  option: RegExp,
) {
  await user.type(screen.getByLabelText(label), query)
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('Find Ride map selection and matching coordinates', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.pushState({}, '', '/rides')
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    rideMocks.fetchRideMatches.mockResolvedValue(matchesResponse)
    rideMocks.fetchMyRides.mockResolvedValue({ items: [], total: 0 })
    rideMocks.fetchAllRides.mockResolvedValue({ items: [], total: 0 })
    rideMocks.fetchRides.mockResolvedValue({ items: [], total: 0 })
    bookingMocks.fetchIncomingRequests.mockResolvedValue([])
    bookingMocks.fetchOutgoingRequests.mockResolvedValue([])
    bookingMocks.fetchMyBookings.mockResolvedValue([])
    geocodingMocks.searchLocations.mockImplementation(async (query: string) =>
      query.toLowerCase().includes('indira') ? [pickup] : [destination],
    )
    geocodingMocks.createMapFallbackLocation.mockImplementation(
      (latitude: number, longitude: number): SelectedLocation => ({
        id: `map:${latitude},${longitude}`,
        name: 'Pinned location',
        label: 'Pinned location',
        address: 'Address lookup unavailable for this point.',
        area: null,
        city: null,
        state: null,
        country: null,
        latitude,
        longitude,
        source: 'map',
        manuallyAdjusted: true,
        addressLookupFailed: true,
      }),
    )
    geocodingMocks.resolveMapLocation.mockImplementation(
      async (latitude: number, longitude: number): Promise<SelectedLocation> => ({
        id: 'photon:reverse',
        name: 'Adjusted area',
        label: 'Adjusted area, Bengaluru, Karnataka',
        address: 'Adjusted street, Bengaluru, Karnataka, India',
        area: 'Adjusted area',
        city: 'Bengaluru',
        state: 'Karnataka',
        country: 'India',
        latitude,
        longitude,
        source: 'map',
        manuallyAdjusted: true,
        addressLookupFailed: false,
      }),
    )
    routingMocks.fetchRoadRoute.mockResolvedValue({
      coordinates: [
        [12.98, 77.65],
        [12.94, 77.63],
      ],
      distanceKm: 7.2,
      durationMinutes: 22,
    })
  })

  it('independently maps pickup and destination and submits latest coordinates', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('heading', { name: /browse upcoming rides/i })

    await selectAutocomplete(user, 'Pickup location', 'Indiranagar', /Indiranagar/i)
    await selectAutocomplete(user, 'Destination location', 'Koramangala', /Koramangala/i)

    await user.click(screen.getByRole('button', { name: 'Pickup' }))
    await user.click(screen.getByRole('button', { name: 'Set pickup on map' }))
    await waitFor(() =>
      expect(geocodingMocks.resolveMapLocation).toHaveBeenCalledWith(
        12.98,
        77.65,
        expect.anything(),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Destination' }))
    await user.click(screen.getByRole('button', { name: 'Set destination on map' }))
    await waitFor(() =>
      expect(geocodingMocks.resolveMapLocation).toHaveBeenCalledWith(
        12.94,
        77.63,
        expect.anything(),
      ),
    )

    await waitFor(() =>
      expect(routingMocks.fetchRoadRoute).toHaveBeenCalledWith(
        { latitude: 12.98, longitude: 77.65 },
        { latitude: 12.94, longitude: 77.63 },
        expect.anything(),
      ),
    )

    fireEvent.change(screen.getByLabelText('Departure date and time'), {
      target: { value: '2030-01-01T10:00' },
    })
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    await waitFor(() =>
      expect(rideMocks.fetchRideMatches).toHaveBeenCalledWith(
        expect.objectContaining({
          pickup_latitude: 12.98,
          pickup_longitude: 77.65,
          destination_latitude: 12.94,
          destination_longitude: 77.63,
          desired_departure_time: expect.any(String),
          seats_required: 1,
          women_only: false,
        }),
      ),
    )
    expect(await screen.findByText(/Honda/)).toBeInTheDocument()
    expect(screen.getByText(/Car/)).toBeInTheDocument()
  })

  it('dragging a destination marker updates only the destination', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('heading', { name: /browse upcoming rides/i })

    await selectAutocomplete(user, 'Pickup location', 'Indiranagar', /Indiranagar/i)
    await selectAutocomplete(user, 'Destination location', 'Koramangala', /Koramangala/i)
    await user.click(screen.getByRole('button', { name: 'Pickup' }))
    await user.click(screen.getByRole('button', { name: 'Set pickup on map' }))
    await waitFor(() =>
      expect(geocodingMocks.resolveMapLocation).toHaveBeenCalledWith(
        12.98,
        77.65,
        expect.anything(),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Drag destination pin' }))
    await waitFor(() =>
      expect(geocodingMocks.resolveMapLocation).toHaveBeenCalledWith(
        12.93,
        77.62,
        expect.anything(),
      ),
    )
    fireEvent.change(screen.getByLabelText('Departure date and time'), {
      target: { value: '2030-01-01T10:00' },
    })
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    await waitFor(() =>
      expect(rideMocks.fetchRideMatches).toHaveBeenCalledWith(
        expect.objectContaining({
          pickup_latitude: 12.98,
          pickup_longitude: 77.65,
          destination_latitude: 12.93,
          destination_longitude: 77.62,
        }),
      ),
    )
  })

  it('clears stale coordinates when a selected pickup is edited', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('heading', { name: /browse upcoming rides/i })

    await selectAutocomplete(user, 'Pickup location', 'Indiranagar', /Indiranagar/i)
    await selectAutocomplete(user, 'Destination location', 'Koramangala', /Koramangala/i)
    await user.click(screen.getByRole('button', { name: 'Pickup' }))
    await user.click(screen.getByRole('button', { name: 'Set pickup on map' }))
    await waitFor(() =>
      expect(geocodingMocks.resolveMapLocation).toHaveBeenCalled(),
    )

    await user.type(screen.getByLabelText('Pickup location'), 'x')
    await user.click(screen.getByRole('button', { name: /search rides/i }))
    expect(rideMocks.fetchRideMatches).not.toHaveBeenCalled()
    expect(await screen.findByText('Choose a pickup location.')).toBeInTheDocument()
  })
})

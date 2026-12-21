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
  LocationSuggestion,
  Ride,
  RideFilters,
  RideMatch,
  RideMatchSearch,
  RideMatchesResponse,
  SelectedLocation,
} from '../types'
import { formatDateTime } from '../utils/format'

const authMocks = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  registerAccount: vi.fn(),
  updateCurrentUser: vi.fn(),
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
      onSelect: (
        target: 'pickup' | 'destination',
        latitude: number,
        longitude: number,
      ) => void
    }) =>
      React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => props.onSelect('pickup', 12.9716, 77.5946),
          },
          'Set pickup from map',
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => props.onSelect('destination', 12.9352, 77.6245),
          },
          'Set destination from map',
        ),
      ),
  }
})

const pickupSuggestion: LocationSuggestion = {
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

const destinationSuggestion: LocationSuggestion = {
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

const mapPickup: SelectedLocation = {
  ...pickupSuggestion,
  name: 'Map pickup',
  label: 'Map pickup, Bengaluru',
  source: 'map',
  manuallyAdjusted: true,
}

const mapDestination: SelectedLocation = {
  ...destinationSuggestion,
  name: 'Map destination',
  label: 'Map destination, Bengaluru',
  source: 'map',
  manuallyAdjusted: true,
}

const ride: Ride = {
  id: 'ride-1',
  driver_id: testUser.id,
  origin_name: 'Indiranagar, Bengaluru',
  origin_latitude: '12.971900',
  origin_longitude: '77.641200',
  destination_name: 'Koramangala, Bengaluru',
  destination_latitude: '12.935200',
  destination_longitude: '77.624500',
  departure_time: '2030-01-01T10:00:00Z',
  available_seats: 3,
  price_per_seat: '250.00',
  vehicle_make: 'Honda',
  vehicle_type: 'car',
  vehicle_plate: 'KA01AB1234',
  women_only: true,
  status: 'scheduled',
  created_at: '2026-11-24T10:00:00Z',
  driver: {
    id: testUser.id,
    full_name: 'Meera Nair',
    username: 'meera.nair',
  },
}

const otherDriver = {
  id: 'driver-2',
  full_name: 'Arjun Rao',
  username: 'arjun.rao',
}

const otherRide: Ride = {
  ...ride,
  id: 'ride-other',
  driver_id: otherDriver.id,
  origin_name: 'Whitefield, Bengaluru',
  destination_name: 'Electronic City, Bengaluru',
  departure_time: '2030-01-03T10:00:00Z',
  vehicle_make: 'Toyota',
  vehicle_type: 'car',
  vehicle_plate: 'KA05CD5678',
  driver: otherDriver,
}

const nearbyDriver = {
  id: 'driver-3',
  full_name: 'Priya Shah',
  username: 'priya.shah',
}

const nearbyRide: Ride = {
  ...ride,
  id: 'ride-nearby',
  driver_id: nearbyDriver.id,
  origin_name: 'Indiranagar, Bengaluru',
  destination_name: 'Koramangala, Bengaluru',
  vehicle_make: 'Tata',
  vehicle_type: 'car',
  vehicle_plate: 'KA06EF9012',
  driver: nearbyDriver,
  pickup_distance_km: 0.3,
  destination_distance_km: 0.5,
}

const cancelledRide: Ride = {
  ...ride,
  id: 'ride-2',
  status: 'cancelled',
  departure_time: '2026-11-25T10:00:00Z',
}

const completedRide: Ride = {
  ...ride,
  id: 'ride-3',
  status: 'completed',
  departure_time: '2026-11-24T10:00:00Z',
}

const secondScheduledRide: Ride = {
  ...ride,
  id: 'ride-4',
  origin_name: 'Whitefield, Bengaluru',
  destination_name: 'Electronic City, Bengaluru',
  departure_time: '2030-01-02T10:00:00Z',
}

const matchSearch: RideMatchSearch = {
  pickup_name: pickupSuggestion.label,
  pickup_latitude: '12.971900',
  pickup_longitude: '77.641200',
  destination_name: destinationSuggestion.label,
  destination_latitude: '12.935200',
  destination_longitude: '77.624500',
  desired_departure_time: '2030-01-01T10:00:00Z',
  time_flexibility_minutes: 30,
  seats_required: 1,
  women_only: true,
  women_only_eligible: true,
  eligibility_note: null,
}

const match: RideMatch = {
  ride_id: ride.id,
  driver: {
    ...ride.driver,
    average_rating: 4.8,
    rating_count: 12,
    completed_trips: 27,
  },
  origin_name: ride.origin_name,
  origin_latitude: ride.origin_latitude,
  origin_longitude: ride.origin_longitude,
  destination_name: ride.destination_name,
  destination_latitude: ride.destination_latitude,
  destination_longitude: ride.destination_longitude,
  departure_time: ride.departure_time,
  available_seats: ride.available_seats,
  price_per_seat: ride.price_per_seat,
  vehicle_make: ride.vehicle_make,
  vehicle_type: ride.vehicle_type,
  vehicle_plate: ride.vehicle_plate,
  women_only: ride.women_only,
  status: ride.status,
  match_rank: 1,
  compatibility_score: 92.4,
  route_compatibility_score: 95,
  time_compatibility_score: 90,
  proximity_score: 88,
  seat_compatibility_score: 100,
  trust_score: 93,
  preference_score: 100,
  pickup_distance_km: 0.4,
  destination_distance_km: 0.6,
  departure_time_difference_minutes: 5,
  direction_difference_degrees: 8,
  explanations: [
    'Pickup is approximately 0.4 km from your request.',
    'Departure matches your preferred time.',
    'This is a women-only preference ride matching your stated filter.',
  ],
  route_estimation_note:
    'Route compatibility is estimated from endpoint coordinates.',
}

type User = ReturnType<typeof userEvent.setup>

async function selectSearchLocation(
  user: User,
  label: string,
  query: string,
  optionName: string,
) {
  await user.type(screen.getByLabelText(label), query)
  await user.click(await screen.findByRole('option', { name: new RegExp(optionName, 'i') }))
}

async function selectFindTrip(user: User) {
  await selectSearchLocation(
    user,
    'Pickup location',
    'Indiranagar',
    'Indiranagar',
  )
  await selectSearchLocation(
    user,
    'Destination location',
    'Koramangala',
    'Koramangala',
  )
  fireEvent.change(screen.getByLabelText('Departure date and time'), {
    target: { value: '2030-01-01T10:00' },
  })
}

describe('ride discovery and offering', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.pushState({}, '', '/')
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    rideMocks.fetchRides.mockResolvedValue({ items: [ride], total: 1 })
    rideMocks.fetchMyRides.mockResolvedValue({ items: [], total: 0 })
    rideMocks.fetchAllRides.mockImplementation(async (filters?: RideFilters) =>
      filters?.pickup_latitude
        ? { items: [nearbyRide], total: 1 }
        : { items: [ride], total: 1 },
    )
    rideMocks.createRide.mockResolvedValue(ride)
    rideMocks.updateRide.mockResolvedValue(ride)
    rideMocks.cancelRide.mockResolvedValue({ ...ride, status: 'cancelled' })
    rideMocks.deleteRide.mockResolvedValue({ ...ride, status: 'cancelled' })
    rideMocks.hideRide.mockResolvedValue({ ...ride, status: 'cancelled' })
    rideMocks.fetchRideMatches.mockResolvedValue({
      matches: [match],
      total_matches: 1,
      candidates_evaluated: 4,
      search: matchSearch,
    })
    bookingMocks.fetchOutgoingRequests.mockResolvedValue([])
    bookingMocks.fetchIncomingRequests.mockResolvedValue([])
    bookingMocks.fetchMyBookings.mockResolvedValue([])
    bookingMocks.createJoinRequest.mockResolvedValue({
      id: 'request-1',
      ride_id: ride.id,
      status: 'pending',
    })
    geocodingMocks.searchLocations.mockImplementation(
      async (query: string) => {
        const normalized = query.toLowerCase()
        if (normalized.includes('indira')) return [pickupSuggestion]
        if (normalized.includes('korama')) return [destinationSuggestion]
        return []
      },
    )
    geocodingMocks.resolveMapLocation.mockImplementation(
      async (latitude: number, _longitude: number) =>
        latitude === 12.9716 ? mapPickup : mapDestination,
    )
    routingMocks.fetchRoadRoute.mockResolvedValue({
      coordinates: [
        [12.9719, 77.6412],
        [12.955, 77.632],
        [12.9352, 77.6245],
      ],
      distanceKm: 6.4,
      durationMinutes: 18,
    })
    geocodingMocks.createMapFallbackLocation.mockImplementation(
      (latitude: number, longitude: number) => ({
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
  })

  it('finds ranked matches with the matching contract', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    expect(rideMocks.fetchRideMatches).not.toHaveBeenCalled()

    await selectFindTrip(user)

    expect(await screen.findByText(/by road/i)).toBeInTheDocument()
    expect(screen.getByText(/estimated drive/i)).toBeInTheDocument()
    expect(screen.getByText(/heading/i)).toBeInTheDocument()
    await waitFor(() =>
      expect(routingMocks.fetchRoadRoute).toHaveBeenCalledWith(
        { latitude: 12.9719, longitude: 77.6412 },
        { latitude: 12.9352, longitude: 77.6245 },
        expect.any(AbortSignal),
      ),
    )

    await user.click(screen.getByRole('button', { name: /search rides/i }))

    await waitFor(() =>
      expect(rideMocks.fetchRideMatches).toHaveBeenCalledTimes(1),
    )

    expect(rideMocks.fetchRideMatches).toHaveBeenCalledWith(
      expect.objectContaining({
        pickup_name: pickupSuggestion.label,
        pickup_latitude: pickupSuggestion.latitude,
        pickup_longitude: pickupSuggestion.longitude,
        destination_name: destinationSuggestion.label,
        destination_latitude: destinationSuggestion.latitude,
        destination_longitude: destinationSuggestion.longitude,
        desired_departure_time: new Date('2030-01-01T10:00').toISOString(),
        time_flexibility_minutes: 30,
        seats_required: 1,
        women_only: false,
      }),
    )

    expect(await screen.findByText('Meera Nair')).toBeInTheDocument()
    expect(screen.getByText(/#1.*compatibility/i)).toBeInTheDocument()
    expect(screen.getByText('4.8 · 12 reviews')).toBeInTheDocument()
    expect(screen.getByText('27 completed trips')).toBeInTheDocument()
    expect(screen.getByText(/@meera\.nair/)).toBeInTheDocument()
    expect(
      screen.getByText(/Pickup is approximately 0\.4 km/),
    ).toBeInTheDocument()
  })

  it('shows a loading state while the match request is pending', async () => {
    const user = userEvent.setup()
    let resolveSearch: (value: RideMatchesResponse) => void = () => undefined
    rideMocks.fetchRideMatches.mockImplementationOnce(
      () =>
        new Promise<RideMatchesResponse>((resolve) => {
          resolveSearch = resolve
        }),
    )
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)
    await user.click(screen.getByRole('button', { name: /search rides/i }))
    expect(
      await screen.findByText(/finding compatible rides/i),
    ).toBeInTheDocument()

    resolveSearch({
      matches: [match],
      total_matches: 1,
      candidates_evaluated: 1,
      search: matchSearch,
    })
    expect(await screen.findByText('Meera Nair')).toBeInTheDocument()
    expect(
      screen.queryByText(/finding compatible rides/i),
    ).not.toBeInTheDocument()
  })

  it('shows a missing-rating state without inventing stars', async () => {
    const user = userEvent.setup()
    rideMocks.fetchRideMatches.mockResolvedValueOnce({
      matches: [
        {
          ...match,
          driver: {
            ...match.driver,
            average_rating: null,
            rating_count: 0,
            completed_trips: 0,
          },
          trust_score: 0,
        },
      ],
      total_matches: 1,
      candidates_evaluated: 1,
      search: matchSearch,
    })
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    expect(await screen.findByText('Not rated yet')).toBeInTheDocument()
    expect(screen.getByText('0 completed trips')).toBeInTheDocument()
    expect(screen.queryByText(/0\.0 · 0 reviews/i)).not.toBeInTheDocument()
  })

  it('clears ranked matches when the pickup changes after a search', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)
    await user.click(screen.getByRole('button', { name: /search rides/i }))
    expect(await screen.findByRole('heading', { name: /best matches/i })).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: /clear pickup location/i }),
    )
    expect(
      screen.queryByRole('heading', { name: /best matches/i }),
    ).not.toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: /all available rides/i }),
    ).toBeInTheDocument()
    expect(screen.getByText('Meera Nair')).toBeInTheDocument()
  })

  it('keeps eligible rides visible when no ranked matches are returned', async () => {
    const user = userEvent.setup()
    rideMocks.fetchRideMatches.mockResolvedValueOnce({
      matches: [],
      total_matches: 0,
      candidates_evaluated: 2,
      search: matchSearch,
    })
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    expect(
      await screen.findByRole('heading', { name: /other eligible rides/i }),
    ).toBeInTheDocument()
    expect(screen.getByText('Meera Nair')).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: /best matches/i }),
    ).not.toBeInTheDocument()
  })

  it('discovers another account ride, requests it, and keeps offered rides account-specific', async () => {
    const user = userEvent.setup()
    rideMocks.fetchRides.mockResolvedValue({
      items: [ride, otherRide],
      total: 2,
    })
    rideMocks.fetchAllRides.mockResolvedValue({
      items: [ride, otherRide],
      total: 2,
    })
    rideMocks.fetchMyRides.mockResolvedValue({ items: [ride], total: 1 })
    window.history.pushState({}, '', '/rides')
    const findView = render(<App />)

    await screen.findByRole('heading', { name: /all available rides/i })
    expect(screen.getByText('Arjun Rao')).toBeInTheDocument()

    const ownCard = screen.getByText('Meera Nair').closest('article')
    const otherCard = screen.getByText('Arjun Rao').closest('article')
    expect(ownCard).not.toBeNull()
    expect(otherCard).not.toBeNull()
    expect(
      within(ownCard as HTMLElement).getByText('Your ride'),
    ).toBeInTheDocument()
    expect(
      within(ownCard as HTMLElement).getByText(
        /your own ride is shown for awareness only and cannot be booked/i,
      ),
    ).toBeInTheDocument()
    expect(
      within(ownCard as HTMLElement).queryByRole('button', {
        name: /request to join/i,
      }),
    ).not.toBeInTheDocument()

    await user.click(
      within(otherCard as HTMLElement).getByRole('button', {
        name: /request to join/i,
      }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: /request to join this ride/i,
    })
    expect(dialog).toHaveTextContent('Arjun Rao')
    await user.click(
      within(dialog).getByRole('button', { name: /send request/i }),
    )
    await waitFor(() =>
      expect(bookingMocks.createJoinRequest).toHaveBeenCalledWith({
        ride_id: otherRide.id,
        seats_requested: 1,
      }),
    )

    findView.unmount()
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    const yourSection = (
      await screen.findByRole('heading', { name: /your offered rides/i })
    ).closest('section') as HTMLElement
    const allSection = (
      await screen.findByRole('heading', { name: /all offered rides/i })
    ).closest('section') as HTMLElement
    await waitFor(() =>
      expect(within(allSection).getByText('Arjun Rao')).toBeInTheDocument(),
    )
    expect(within(allSection).getByText('Meera Nair')).toBeInTheDocument()
    expect(within(yourSection).getByText('Meera Nair')).toBeInTheDocument()
    expect(
      within(yourSection).queryByText('Arjun Rao'),
    ).not.toBeInTheDocument()
    expect(rideMocks.fetchAllRides).toHaveBeenCalledWith({
      min_available_seats: 1,
      limit: 100,
    })
  })

  it('shows an actionable error and recovers on retry', async () => {
    const user = userEvent.setup()
    rideMocks.fetchAllRides
      .mockResolvedValueOnce({ items: [ride], total: 1 })
      .mockResolvedValueOnce({ items: [ride], total: 1 })
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({ items: [ride], total: 1 })
      .mockResolvedValueOnce({ items: [], total: 0 })
    rideMocks.fetchRideMatches
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({
        matches: [match],
        total_matches: 1,
        candidates_evaluated: 1,
        search: matchSearch,
      })
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    expect(
      await screen.findByText(/we could not load ride results/i),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByText('Meera Nair')).toBeInTheDocument()
    expect(rideMocks.fetchRideMatches).toHaveBeenCalledTimes(2)
  })

  it('separates and deduplicates matched, nearby and other rides', async () => {
    const user = userEvent.setup()
    rideMocks.fetchAllRides.mockImplementation(async (filters?: RideFilters) =>
      filters?.pickup_latitude
        ? { items: [ride, nearbyRide], total: 2 }
        : { items: [ride, otherRide], total: 2 },
    )
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    expect(
      await screen.findByRole('heading', { name: /best matches/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /nearby rides/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /other eligible rides/i }),
    ).toBeInTheDocument()

    const matchedCard = screen.getByText('Meera Nair').closest('article')
    const nearbyCard = screen.getByText('Priya Shah').closest('article')
    const otherCard = screen.getByText('Arjun Rao').closest('article')
    expect(matchedCard).not.toBeNull()
    expect(nearbyCard).not.toBeNull()
    expect(otherCard).not.toBeNull()
    expect(
      within(matchedCard as HTMLElement).getByText(/compatibility/i),
    ).toBeInTheDocument()
    expect(
      within(nearbyCard as HTMLElement).getByText(
        'Pickup 0.3 km away · Destination 0.5 km away',
      ),
    ).toBeInTheDocument()
    expect(
      within(nearbyCard as HTMLElement).getByText(
        /pickup, destination and route direction are compatible/i,
      ),
    ).toBeInTheDocument()
    expect(
      within(otherCard as HTMLElement).getByText(
        /available, but the departure time is outside your selected window/i,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText(new RegExp(String(ride.vehicle_plate))),
    ).toHaveLength(1)
    expect(
      screen.getAllByText(new RegExp(String(nearbyRide.vehicle_plate))),
    ).toHaveLength(1)
    expect(
      screen.getAllByText(new RegExp(String(otherRide.vehicle_plate))),
    ).toHaveLength(1)
    expect(rideMocks.fetchAllRides).toHaveBeenCalledWith(
      expect.objectContaining({
        pickup_latitude: pickupSuggestion.latitude,
        pickup_longitude: pickupSuggestion.longitude,
        destination_latitude: destinationSuggestion.latitude,
        destination_longitude: destinationSuggestion.longitude,
      }),
    )
  })

  it('explains when only nearby alternatives are available', async () => {
    const user = userEvent.setup()
    rideMocks.fetchRideMatches.mockResolvedValueOnce({
      matches: [],
      total_matches: 0,
      candidates_evaluated: 1,
      search: matchSearch,
    })
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    expect(
      await screen.findByText(/no strong matches/i),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/nearby alternatives are available below/i),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /nearby rides/i }),
    ).toBeInTheDocument()
  })

  it('shows a search-specific empty state when nothing is available', async () => {
    const user = userEvent.setup()
    rideMocks.fetchAllRides.mockResolvedValue({ items: [], total: 0 })
    rideMocks.fetchRideMatches.mockResolvedValueOnce({
      matches: [],
      total_matches: 0,
      candidates_evaluated: 0,
      search: matchSearch,
    })
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    expect(
      await screen.findByRole('heading', {
        name: /no rides match this search/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/try widening your time flexibility/i),
    ).toBeInTheDocument()
  })

  it('marks the current user ride as non-bookable in search results', async () => {
    const user = userEvent.setup()
    rideMocks.fetchRideMatches.mockResolvedValue({
      matches: [],
      total_matches: 0,
      candidates_evaluated: 1,
      search: matchSearch,
    })
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    const ownCard = await screen.findByText('Meera Nair').then(
      (element) => element.closest('article') as HTMLElement,
    )
    expect(within(ownCard).getByText('Your ride')).toBeInTheDocument()
    expect(
      within(ownCard).getByText(
        /your own ride is shown for awareness only and cannot be booked/i,
      ),
    ).toBeInTheDocument()
    expect(
      within(ownCard).queryByRole('button', { name: /request to join/i }),
    ).not.toBeInTheDocument()
  })

  it('clears stale ride groups when a nearby lookup fails', async () => {
    const user = userEvent.setup()
    rideMocks.fetchAllRides.mockImplementation(async (filters?: RideFilters) => {
      if (filters?.pickup_latitude) throw new Error('Network down')
      return { items: [ride], total: 1 }
    })
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    expect(await screen.findByText('Meera Nair')).toBeInTheDocument()
    await selectFindTrip(user)
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    expect(
      await screen.findByText(/we could not load ride results/i),
    ).toBeInTheDocument()
    expect(screen.queryByText('Meera Nair')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: /best matches/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: /nearby rides/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: /all available rides/i }),
    ).not.toBeInTheDocument()
  })

  it('sends a single match request for rapid search clicks', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)

    const search = screen.getByRole('button', { name: /search rides/i })
    search.click()
    search.click()
    expect(rideMocks.fetchRideMatches).toHaveBeenCalledTimes(1)
  })

  it('preserves flexibility, seats and women-only preference', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)

    await user.selectOptions(screen.getByLabelText('Time flexibility'), '60')
    await user.clear(screen.getByLabelText('Seats required'))
    await user.type(screen.getByLabelText('Seats required'), '2')
    await user.click(
      screen.getByRole('checkbox', {
        name: /women-only preference rides only/i,
      }),
    )
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    await waitFor(() =>
      expect(rideMocks.fetchRideMatches).toHaveBeenCalledWith(
        expect.objectContaining({
          time_flexibility_minutes: 60,
          seats_required: 2,
          women_only: true,
        }),
      ),
    )
  })

  it('keeps the trip preview usable when the road route fails', async () => {
    routingMocks.fetchRoadRoute.mockRejectedValueOnce(
      new Error('Road route is temporarily unavailable.'),
    )
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)

    expect(
      await screen.findByText(/road route unavailable/i),
    ).toBeInTheDocument()
    expect(screen.getByText('Straight-line estimate')).toBeInTheDocument()
  })

  it('does not search after a selected location is cleared', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await selectFindTrip(user)

    await user.click(
      screen.getByRole('button', { name: /clear pickup location/i }),
    )
    await user.click(screen.getByRole('button', { name: /search rides/i }))

    expect(rideMocks.fetchRideMatches).not.toHaveBeenCalled()
    expect(
      await screen.findByText('Choose a pickup location.'),
    ).toBeInTheDocument()
  })

  it('updates a location from the map', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/rides')
    render(<App />)

    await screen.findByRole('heading', { name: /browse upcoming rides/i })
    await user.click(
      screen.getByRole('button', { name: /set pickup from map/i }),
    )

    await waitFor(() =>
      expect(geocodingMocks.resolveMapLocation).toHaveBeenCalledWith(
        12.9716,
        77.5946,
        expect.any(AbortSignal),
      ),
    )
    expect(await screen.findByText('Map pickup')).toBeInTheDocument()
  })

  it('publishes a ride with selected locations and deletes it', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({ items: [ride], total: 1 })
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await screen.findByRole('heading', {
      name: /publish a ride/i,
    })

    await selectSearchLocation(
      user,
      'Pickup location',
      'Indiranagar',
      'Indiranagar',
    )
    await selectSearchLocation(
      user,
      'Destination location',
      'Koramangala',
      'Koramangala',
    )
    fireEvent.change(screen.getByLabelText('Departure'), {
      target: { value: '2030-01-01T10:00' },
    })
    await user.clear(screen.getByLabelText('Available seats'))
    await user.type(screen.getByLabelText('Available seats'), '2')
    await user.clear(screen.getByLabelText('Total Ride Price (INR)'))
    await user.type(screen.getByLabelText('Total Ride Price (INR)'), '500')
    expect(
      screen.getByText(/price per seat:/i, { selector: 'p' }),
    ).toHaveTextContent('₹250.00')
    await user.type(screen.getByLabelText('Vehicle make'), 'Honda')
    await user.selectOptions(screen.getByLabelText('Vehicle type'), 'car')
    await user.click(screen.getByRole('button', { name: /publish ride/i }))

    await waitFor(() =>
      expect(rideMocks.createRide).toHaveBeenCalledWith(
        expect.objectContaining({
          origin_name: pickupSuggestion.label,
          origin_latitude: pickupSuggestion.latitude,
          origin_longitude: pickupSuggestion.longitude,
          destination_name: destinationSuggestion.label,
          destination_latitude: destinationSuggestion.latitude,
          destination_longitude: destinationSuggestion.longitude,
          available_seats: 2,
          total_price: 500,
          women_only: true,
          vehicle_make: 'Honda',
          vehicle_type: 'car',
          vehicle_plate: null,
        }),
      ),
    )
    expect(
      await screen.findByText(/ride is now listed/i),
    ).toBeInTheDocument()

    const deleteButtons = await screen.findAllByRole('button', {
      name: /delete ride/i,
    })
    await user.click(deleteButtons[0])

    let dialog = screen.getByRole('dialog', { name: /delete this ride/i })
    expect(within(dialog).getByText(ride.origin_name)).toBeInTheDocument()
    expect(
      within(dialog).getByText(ride.destination_name),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByText(formatDateTime(ride.departure_time)),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByText(
        /are you sure you want to remove this ride from active listings/i,
      ),
    ).toBeInTheDocument()
    await user.click(
      within(dialog).getByRole('button', { name: /keep ride/i }),
    )
    expect(rideMocks.deleteRide).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /delete ride:/i }),
    ).toBeInTheDocument()

    await user.click(deleteButtons[0])
    dialog = screen.getByRole('dialog', { name: /delete this ride/i })
    await user.click(
      within(dialog).getByRole('button', { name: /^delete ride$/i }),
    )

    await waitFor(() =>
      expect(rideMocks.deleteRide).toHaveBeenCalledWith('ride-1'),
    )
    expect(
      await screen.findByText(/ride deleted from active listings/i),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /delete ride:/i }),
      ).not.toBeInTheDocument(),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('sends a single create request for rapid publish clicks', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({ items: [], total: 0 })
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await screen.findByRole('heading', {
      name: /publish a ride/i,
    })
    await selectSearchLocation(
      user,
      'Pickup location',
      'Indiranagar',
      'Indiranagar',
    )
    await selectSearchLocation(
      user,
      'Destination location',
      'Koramangala',
      'Koramangala',
    )
    fireEvent.change(screen.getByLabelText('Departure'), {
      target: { value: '2030-01-01T10:00' },
    })
    await user.type(screen.getByLabelText('Vehicle make'), 'Honda')
    await user.selectOptions(screen.getByLabelText('Vehicle type'), 'car')

    const publish = screen.getByRole('button', { name: /publish ride/i })
    publish.click()
    publish.click()
    expect(rideMocks.createRide).toHaveBeenCalledTimes(1)
  })

  it('shows Delete Ride only on owned scheduled rides', async () => {
    rideMocks.fetchMyRides.mockResolvedValue({
      items: [ride, cancelledRide, completedRide],
      total: 3,
    })
    window.history.pushState({}, '', '/rides/offer')
    const { unmount } = render(<App />)

    expect(
      await screen.findByRole('heading', { name: /your offered rides/i }),
    ).toBeInTheDocument()

    const deleteButtons = await screen.findAllByRole('button', {
      name: /delete ride:/i,
    })
    expect(deleteButtons).toHaveLength(1)
    expect(deleteButtons[0]).toHaveAccessibleName(
      'Delete Ride: Indiranagar, Bengaluru to Koramangala, Bengaluru',
    )
    expect(screen.getAllByText('cancelled').length).toBeGreaterThan(0)
    expect(screen.getAllByText('completed').length).toBeGreaterThan(0)
    expect(
      screen.getByRole('button', { name: /remove from history:/i }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('button', {
        name: /delete ride:|remove from history:/i,
      }),
    ).toHaveLength(2)

    unmount()
    rideMocks.fetchMyRides.mockResolvedValue({
      items: [{ ...ride, driver_id: 'another-user' }],
      total: 1,
    })
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /your offered rides/i }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /delete ride:/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /remove from history:/i }),
    ).not.toBeInTheDocument()
  })

  it('cancels an owned scheduled ride and keeps it in history', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({ items: [ride], total: 1 })
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(
      await screen.findByRole('button', { name: /cancel ride:/i }),
    )
    const dialog = screen.getByRole('dialog')
    expect(
      within(dialog).getByText(/participants will be notified/i),
    ).toBeInTheDocument()

    await user.click(
      within(dialog).getByRole('button', { name: /^cancel ride$/i }),
    )

    await waitFor(() =>
      expect(rideMocks.cancelRide).toHaveBeenCalledWith(ride.id),
    )
    expect(rideMocks.deleteRide).not.toHaveBeenCalled()
    expect(
      await screen.findByRole('button', { name: /remove from history:/i }),
    ).toBeInTheDocument()
  })

  it('does not remove the ride when deletion fails', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({ items: [ride], total: 1 })
    rideMocks.deleteRide.mockRejectedValueOnce(new Error('Network down'))
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(
      await screen.findByRole('button', { name: /delete ride:/i }),
    )
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /^delete ride$/i,
      }),
    )

    expect(
      await screen.findByText(/we could not delete this ride/i),
    ).toBeInTheDocument()
    expect(rideMocks.deleteRide).toHaveBeenCalledWith('ride-1')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /delete ride:/i }),
    ).toBeInTheDocument()
  })

  it('prevents repeated deletion requests while the request is pending', async () => {
    const user = userEvent.setup()
    let resolveDelete: (value: Ride) => void = () => undefined
    rideMocks.fetchMyRides.mockResolvedValue({ items: [ride], total: 1 })
    rideMocks.deleteRide.mockImplementationOnce(
      () =>
        new Promise<Ride>((resolve) => {
          resolveDelete = resolve
        }),
    )
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(
      await screen.findByRole('button', { name: /delete ride:/i }),
    )
    const confirm = within(screen.getByRole('dialog')).getByRole('button', {
      name: /^delete ride$/i,
    })
    await user.click(confirm)
    expect(confirm).toBeDisabled()
    await user.click(confirm)
    expect(rideMocks.deleteRide).toHaveBeenCalledTimes(1)

    resolveDelete({ ...ride, status: 'cancelled' })
    expect(
      await screen.findByText(/ride deleted from active listings/i),
    ).toBeInTheDocument()
  })

  it('sends a single DELETE request for rapid confirmation clicks', async () => {
    const user = userEvent.setup()
    let resolveDelete: (value: Ride) => void = () => undefined
    rideMocks.fetchMyRides.mockResolvedValue({ items: [ride], total: 1 })
    rideMocks.deleteRide.mockImplementationOnce(
      () =>
        new Promise<Ride>((resolve) => {
          resolveDelete = resolve
        }),
    )
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(
      await screen.findByRole('button', { name: /delete ride:/i }),
    )
    const confirm = within(screen.getByRole('dialog')).getByRole('button', {
      name: /^delete ride$/i,
    })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    expect(rideMocks.deleteRide).toHaveBeenCalledTimes(1)

    resolveDelete({ ...ride, status: 'cancelled' })
    expect(
      await screen.findByText(/ride deleted from active listings/i),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('removes only the selected ride and notifies once per successful deletion', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({
      items: [ride, secondScheduledRide],
      total: 2,
    })
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(
      await screen.findByRole('button', {
        name: /delete ride: indiranagar/i,
      }),
    )
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /^delete ride$/i,
      }),
    )

    expect(
      await screen.findByText(/ride deleted from active listings/i),
    ).toBeInTheDocument()
    expect(rideMocks.deleteRide).toHaveBeenCalledTimes(1)
    expect(rideMocks.deleteRide).toHaveBeenCalledWith('ride-1')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /delete ride: indiranagar/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /delete ride: whitefield/i }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText(/ride deleted from active listings/i),
    ).toHaveLength(1)

    await user.click(
      screen.getByRole('button', { name: /delete ride: whitefield/i }),
    )
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /^delete ride$/i,
      }),
    )

    await waitFor(() =>
      expect(rideMocks.deleteRide).toHaveBeenCalledWith('ride-4'),
    )
    expect(
      screen.getAllByText(/ride deleted from active listings/i),
    ).toHaveLength(2)
    expect(
      screen.queryByRole('button', { name: /delete ride:/i }),
    ).not.toBeInTheDocument()
  })

  it('allows a safe retry after a failed deletion', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({ items: [ride], total: 1 })
    rideMocks.deleteRide
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({ ...ride, status: 'cancelled' })
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(
      await screen.findByRole('button', { name: /delete ride:/i }),
    )
    const confirm = () =>
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /^delete ride$/i,
      })

    await user.click(confirm())
    expect(
      await screen.findByText(/we could not delete this ride/i),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /delete ride:/i }),
    ).toBeInTheDocument()

    await user.click(confirm())
    expect(
      await screen.findByText(/ride deleted from active listings/i),
    ).toBeInTheDocument()
    expect(rideMocks.deleteRide).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /delete ride:/i }),
    ).not.toBeInTheDocument()
  })

  it('opens the history dialog for a cancelled ride and keeps it without a request', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({
      items: [cancelledRide],
      total: 1,
    })
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(
      await screen.findByRole('button', { name: /remove from history:/i }),
    )
    const dialog = screen.getByRole('dialog', {
      name: /remove this ride from history/i,
    })
    expect(
      within(dialog).getByText(cancelledRide.origin_name),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByText(cancelledRide.destination_name),
    ).toBeInTheDocument()
    expect(
      within(dialog).getByText(formatDateTime(cancelledRide.departure_time)),
    ).toBeInTheDocument()

    await user.click(
      within(dialog).getByRole('button', { name: /keep ride/i }),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(rideMocks.hideRide).not.toHaveBeenCalled()
    expect(
      screen.getByRole('button', { name: /remove from history:/i }),
    ).toBeInTheDocument()
  })

  it('sends one hide request for rapid clicks and removes only the selected card', async () => {
    const user = userEvent.setup()
    let resolveHide: (value: Ride) => void = () => undefined
    rideMocks.fetchMyRides.mockResolvedValue({
      items: [cancelledRide, ride],
      total: 2,
    })
    rideMocks.hideRide.mockImplementationOnce(
      () =>
        new Promise<Ride>((resolve) => {
          resolveHide = resolve
        }),
    )
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(
      await screen.findByRole('button', { name: /remove from history:/i }),
    )
    const confirm = within(screen.getByRole('dialog')).getByRole('button', {
      name: /^remove from history$/i,
    })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    expect(rideMocks.hideRide).toHaveBeenCalledTimes(1)

    resolveHide({ ...cancelledRide })
    expect(
      await screen.findByText(/ride removed from your history/i),
    ).toBeInTheDocument()
    expect(rideMocks.hideRide).toHaveBeenCalledWith('ride-2')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /remove from history:/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /delete ride:/i }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText(/ride removed from your history/i),
    ).toHaveLength(1)
  })

  it('preserves the cancelled ride when history removal fails', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({
      items: [cancelledRide],
      total: 1,
    })
    rideMocks.hideRide
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce({ ...cancelledRide })
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(
      await screen.findByRole('button', { name: /remove from history:/i }),
    )
    const confirm = () =>
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /^remove from history$/i,
      })

    await user.click(confirm())
    expect(
      await screen.findByText(/we could not remove this ride from your history/i),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /remove from history:/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.click(confirm())
    expect(
      await screen.findByText(/ride removed from your history/i),
    ).toBeInTheDocument()
    expect(rideMocks.hideRide).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /remove from history:/i }),
    ).not.toBeInTheDocument()
  })

  it('pre-fills the offer form from a scheduled ride and saves changes', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({ items: [ride], total: 1 })
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /edit ride:/i }))

    expect(
      await screen.findByRole('heading', {
        name: /edit your scheduled ride/i,
      }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Pickup location')).toHaveValue(
      ride.origin_name,
    )
    expect(screen.getByLabelText('Destination location')).toHaveValue(
      ride.destination_name,
    )
    expect(screen.getByLabelText('Available seats')).toHaveValue(3)
    expect(screen.getByLabelText('Total Ride Price (INR)')).toHaveValue(750)
    expect(screen.getByLabelText('Vehicle make')).toHaveValue('Honda')
    expect(screen.getByLabelText('Vehicle type')).toHaveValue('car')
    expect(screen.getByLabelText('Vehicle plate')).toHaveValue('KA01AB1234')
    expect(
      screen.getByRole('checkbox', { name: /women-only preference ride/i }),
    ).toBeChecked()
    expect(screen.getByLabelText('Departure')).not.toHaveValue('')
    expect(rideMocks.updateRide).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Total Ride Price (INR)'))
    await user.type(screen.getByLabelText('Total Ride Price (INR)'), '900')
    await user.click(screen.getByRole('button', { name: /^save changes$/i }))

    await waitFor(() =>
      expect(rideMocks.updateRide).toHaveBeenCalledWith(
        'ride-1',
        expect.objectContaining({
          origin_name: ride.origin_name,
          origin_latitude: 12.9719,
          origin_longitude: 77.6412,
          destination_name: ride.destination_name,
          destination_latitude: 12.9352,
          destination_longitude: 77.6245,
          available_seats: 3,
          total_price: 900,
                    vehicle_make: 'Honda',
            vehicle_type: 'car',

          vehicle_plate: 'KA01AB1234',
          women_only: true,
        }),
      ),
    )
    expect(
      await screen.findByText(/your ride was updated/i),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', {
        name: /publish a ride/i,
      }),
    ).toBeInTheDocument()
    expect(rideMocks.createRide).not.toHaveBeenCalled()
    expect(rideMocks.fetchMyRides.mock.calls.length).toBeGreaterThan(1)
  })

  it('discards edits without sending a request', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({ items: [ride], total: 1 })
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /edit ride:/i }))
    await screen.findByRole('heading', { name: /edit your scheduled ride/i })

    await user.clear(screen.getByLabelText('Available seats'))
    await user.type(screen.getByLabelText('Available seats'), '6')
    await user.click(screen.getByRole('button', { name: /discard changes/i }))

    expect(
      await screen.findByRole('heading', {
        name: /publish a ride/i,
      }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Available seats')).toHaveValue(3)
    expect(screen.getByLabelText('Total Ride Price (INR)')).toHaveValue(0)
    expect(screen.getByLabelText('Pickup location')).toHaveValue('')
    expect(
      screen.getByRole('button', { name: /publish ride/i }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^save changes$/i }),
    ).not.toBeInTheDocument()
    expect(rideMocks.updateRide).not.toHaveBeenCalled()
  })

  it('keeps edit mode when saving changes fails', async () => {
    const user = userEvent.setup()
    rideMocks.fetchMyRides.mockResolvedValue({ items: [ride], total: 1 })
    rideMocks.updateRide.mockRejectedValueOnce(new Error('Network down'))
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /edit ride:/i }))
    await screen.findByRole('heading', { name: /edit your scheduled ride/i })

    await user.click(screen.getByRole('button', { name: /^save changes$/i }))

    expect(
      await screen.findByText(/we could not save your changes/i),
    ).toBeInTheDocument()
    expect(rideMocks.updateRide).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole('heading', { name: /edit your scheduled ride/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /^save changes$/i }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^save changes$/i }))
    await waitFor(() =>
      expect(rideMocks.updateRide).toHaveBeenCalledTimes(2),
    )
    expect(
      await screen.findByText(/your ride was updated/i),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/we could not save your changes/i),
    ).not.toBeInTheDocument()
  })

  it('lets any authenticated user publish a ride with a women-only preference', async () => {
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    window.history.pushState({}, '', '/rides/offer')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /publish a ride/i }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/rides/offer')
    expect(
      screen.getByRole('checkbox', { name: /women-only preference ride/i }),
    ).toBeEnabled()
    expect(rideMocks.createRide).not.toHaveBeenCalled()
  })

  it('lets any authenticated user search rides and filter by women-only preference', async () => {
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    window.history.pushState({}, '', '/rides')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /browse upcoming rides/i }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/rides')
    expect(
      screen.getByRole('checkbox', {
        name: /women-only preference rides only/i,
      }),
    ).toBeEnabled()
  })
})

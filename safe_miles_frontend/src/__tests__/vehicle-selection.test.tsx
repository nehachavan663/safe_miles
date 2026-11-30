import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { testUser } from '../test/fixtures'
import type { LocationSuggestion, Ride } from '../types'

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
vi.mock('../components/LocationMapPicker', () => ({
  LocationMapPicker: () => null,
}))

const pickup: LocationSuggestion = {
  id: 'p', name: 'Indiranagar', label: 'Indiranagar, Bengaluru',
  address: 'Indiranagar, Bengaluru', area: 'Indiranagar', city: 'Bengaluru',
  state: 'Karnataka', country: 'India', latitude: 12.9719, longitude: 77.6412,
}
const destination: LocationSuggestion = {
  id: 'd', name: 'Koramangala', label: 'Koramangala, Bengaluru',
  address: 'Koramangala, Bengaluru', area: 'Koramangala', city: 'Bengaluru',
  state: 'Karnataka', country: 'India', latitude: 12.9352, longitude: 77.6245,
}

const savedRide: Ride = {
  id: 'ride-saved',
  driver_id: testUser.id,
  origin_name: pickup.label,
  origin_latitude: '12.971900',
  origin_longitude: '77.641200',
  destination_name: destination.label,
  destination_latitude: '12.935200',
  destination_longitude: '77.624500',
  departure_time: '2030-01-01T10:00:00Z',
  available_seats: 3,
  price_per_seat: '250.00',
  vehicle_make: 'Tata Nexon',
  vehicle_type: 'car',
  vehicle_plate: 'KA01AB1234',
  women_only: true,
  status: 'scheduled',
  created_at: '2026-11-24T10:00:00Z',
  driver: { id: testUser.id, full_name: testUser.full_name, username: testUser.username },
}

async function fillTrip(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Pickup location'), 'Indiranagar')
  await user.click(await screen.findByRole('option', { name: /Indiranagar/i }))
  await user.type(screen.getByLabelText('Destination location'), 'Koramangala')
  await user.click(await screen.findByRole('option', { name: /Koramangala/i }))
  fireEvent.change(screen.getByLabelText('Departure'), {
    target: { value: '2030-01-01T10:00' },
  })
}

describe('vehicle make and type selection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.pushState({}, '', '/rides/offer')
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    rideMocks.fetchMyRides.mockResolvedValue({ items: [], total: 0 })
    rideMocks.fetchAllRides.mockResolvedValue({ items: [], total: 0 })
    rideMocks.createRide.mockResolvedValue(savedRide)
    bookingMocks.fetchIncomingRequests.mockResolvedValue([])
    bookingMocks.fetchOutgoingRequests.mockResolvedValue([])
    bookingMocks.fetchMyBookings.mockResolvedValue([])
    geocodingMocks.searchLocations.mockImplementation(async (query: string) =>
      query.toLowerCase().includes('indira') ? [pickup] : [destination],
    )
    routingMocks.fetchRoadRoute.mockResolvedValue({
      coordinates: [[12.9719, 77.6412], [12.9352, 77.6245]],
      distanceKm: 6,
      durationMinutes: 18,
    })
  })

  it('suggests makes, lists vehicle types and allows custom makes', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('heading', { name: /publish a ride/i })

    const make = screen.getByLabelText('Vehicle make') as HTMLInputElement
    const type = screen.getByLabelText('Vehicle type') as HTMLSelectElement
    const datalist = document.getElementById('vehicle-make-options')
    expect(datalist).not.toBeNull()
    expect(
      Array.from(datalist?.querySelectorAll('option') ?? []).map((option) =>
        option.getAttribute('value'),
      ),
    ).toEqual(expect.arrayContaining(['Maruti Suzuki', 'Honda']))
    expect(within(type).getAllByRole('option').map((o) => o.textContent)).toEqual(
      expect.arrayContaining(['Bike', 'Car', 'Auto', 'Taxi', 'Van', 'Bus', 'Other']),
    )
    expect(screen.queryByLabelText('Vehicle model')).not.toBeInTheDocument()

    await user.type(make, 'Maruti Suzuki')
    await user.selectOptions(type, 'car')
    expect(make.value).toBe('Maruti Suzuki')
    expect(type.value).toBe('car')

    await user.clear(make)
    await user.type(make, 'Custom Make')
    expect(make.value).toBe('Custom Make')
  })

  it('requires both make and type before publishing', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('heading', { name: /publish a ride/i })
    await fillTrip(user)

    await user.click(screen.getByRole('button', { name: /publish ride/i }))
    expect(await screen.findByText('Enter the vehicle make.')).toBeInTheDocument()
    expect(screen.getByText('Select a vehicle type.')).toBeInTheDocument()
    expect(rideMocks.createRide).not.toHaveBeenCalled()
  })

  it('submits separate make and type values', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByRole('heading', { name: /publish a ride/i })
    await fillTrip(user)
    await user.type(screen.getByLabelText('Vehicle make'), 'Maruti Suzuki')
    await user.selectOptions(screen.getByLabelText('Vehicle type'), 'car')
    await user.click(screen.getByRole('button', { name: /publish ride/i }))

    await waitFor(() =>
      expect(rideMocks.createRide).toHaveBeenCalledWith(
        expect.objectContaining({
          vehicle_make: 'Maruti Suzuki',
          vehicle_type: 'car',
        }),
      ),
    )
    expect(
      await screen.findByText(/your maruti suzuki \(car\) ride is now listed/i),
    ).toBeInTheDocument()
  })

  it('displays a saved vehicle make and type without placeholders', async () => {
    rideMocks.fetchMyRides.mockResolvedValue({ items: [savedRide], total: 1 })
    render(<App />)
    expect(await screen.findByText(/Tata Nexon · Car/)).toBeInTheDocument()
    expect(screen.queryByText(/undefined|null/)).not.toBeInTheDocument()
  })
})

import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { LiveLocationPanel } from '../components/LiveLocationPanel'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../context/ToastContext'
import { useGpsTracking } from '../hooks/useGpsTracking'
import { testUser } from '../test/fixtures'
import type { Trip, TrustedContact } from '../types'

const authMocks = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  registerAccount: vi.fn(),
  updateCurrentUser: vi.fn(),
}))

const safetyMocks = vi.hoisted(() => ({
  fetchTrustedContacts: vi.fn(),
  createTrustedContact: vi.fn(),
  updateTrustedContact: vi.fn(),
  deleteTrustedContact: vi.fn(),
  fetchTripLocations: vi.fn(),
  fetchLatestTripLocations: vi.fn(),
  shareTripLocation: vi.fn(),
  createEmergencyAlert: vi.fn(),
  fetchMyEmergencyAlerts: vi.fn(),
  fetchEmergencyDeliveryConfig: vi.fn(),
  resolveEmergencyAlert: vi.fn(),
  createSafetyReport: vi.fn(),
  fetchMySafetyReports: vi.fn(),
  fetchAdminSafetyReports: vi.fn(),
  reviewSafetyReport: vi.fn(),
  fetchAdminEmergencyAlerts: vi.fn(),
  resolveAdminEmergencyAlert: vi.fn(),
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
vi.mock('../services/safety', () => safetyMocks)
vi.mock('../services/trips', () => tripMocks)
vi.mock('../services/bookings', () => bookingMocks)
vi.mock('../services/notifications', () => notificationMocks)
vi.mock('../components/LiveTripMap', () => ({
  LiveTripMap: ({ latestLocations }: { latestLocations: { locations: unknown[] } | null }) => (
    <div data-testid="live-trip-map">
      Locations count: {latestLocations?.locations?.length ?? 0}
    </div>
  ),
}))

const existingContact: TrustedContact = {
  id: 'c1',
  name: 'Ananya Verma',
  phone: '+91 98765 43210',
  email: 'ananya@example.com',
  relationship: 'Sister',
  is_primary: true,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
}

const activeTrip: Trip = {
  id: 'trip-active-1',
  status: 'in_progress',
  origin_name: 'Indiranagar, Bengaluru',
  origin_latitude: '12.971900',
  origin_longitude: '77.641200',
  destination_name: 'Koramangala, Bengaluru',
  destination_latitude: '12.935200',
  destination_longitude: '77.624500',
  departure_time: '2030-01-01T10:00:00Z',
  started_at: '2026-11-29T10:00:00Z',
  completed_at: null,
  available_seats: 1,
  price_per_seat: '250.00',
  vehicle_make: 'Honda',
  vehicle_type: 'car',
  vehicle_plate: 'KA01AB1234',
  women_only: true,
  driver: { id: testUser.id, full_name: testUser.full_name, username: testUser.username },
  bookings: [
    {
      id: 'b1',
      passenger: { id: 'p1', full_name: 'Diya Kapoor', username: 'diya' },
      seats_booked: 1,
      total_price: '250.00',
      status: 'confirmed',
      created_at: '2026-11-29T09:00:00Z',
    },
  ],
  viewer_role: 'driver',
  your_booking: null,
}

describe('Phase 2: Trusted Contacts improvements', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    safetyMocks.fetchTrustedContacts.mockResolvedValue([existingContact])
    safetyMocks.fetchLatestTripLocations.mockResolvedValue({
      locations: [],
      pending_user_ids: [testUser.id, 'p1'],
    })
    tripMocks.fetchTrips.mockResolvedValue([])
    bookingMocks.fetchIncomingRequests.mockResolvedValue([])
    bookingMocks.fetchOutgoingRequests.mockResolvedValue([])
    bookingMocks.fetchMyBookings.mockResolvedValue([])
    notificationMocks.fetchNotifications.mockResolvedValue([])
  })

  it('validates email format in trusted contacts form', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/trusted-contacts')
    render(<App />)

    expect(await screen.findByText('Ananya Verma')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Contact name'), 'Pooja Hegde')
    await user.type(screen.getByLabelText('Phone number'), '+91 98765 00000')
    await user.type(screen.getByLabelText(/email address/i), 'invalid-email-format')
    await user.click(screen.getByRole('button', { name: 'Add contact' }))

    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument()
    expect(safetyMocks.createTrustedContact).not.toHaveBeenCalled()
  })

  it('opens inline edit form, updates contact details, and saves', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/trusted-contacts')
    safetyMocks.updateTrustedContact.mockResolvedValue({
      ...existingContact,
      name: 'Ananya Verma (Updated)',
      email: 'ananya.updated@example.com',
    })
    render(<App />)

    expect(await screen.findByText('Ananya Verma')).toBeInTheDocument()

    // Click edit button
    const editBtn = screen.getByRole('button', { name: /edit ananya verma/i })
    await user.click(editBtn)

    // Edit form fields should be visible
    const editNameField = screen.getByDisplayValue('Ananya Verma')
    await user.clear(editNameField)
    await user.type(editNameField, 'Ananya Verma (Updated)')

    const editEmailField = screen.getByDisplayValue('ananya@example.com')
    await user.clear(editEmailField)
    await user.type(editEmailField, 'ananya.updated@example.com')

    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(safetyMocks.updateTrustedContact).toHaveBeenCalledWith('c1', {
        name: 'Ananya Verma (Updated)',
        phone: '+91 98765 43210',
        email: 'ananya.updated@example.com',
        relationship: 'Sister',
        is_primary: true,
      })
    })

    expect(await screen.findByText('Ananya Verma (Updated)')).toBeInTheDocument()
  })

  it('shows delete confirmation and removes contact when confirmed', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/trusted-contacts')
    safetyMocks.deleteTrustedContact.mockResolvedValue(undefined)
    render(<App />)

    expect(await screen.findByText('Ananya Verma')).toBeInTheDocument()

    const removeBtn = screen.getByRole('button', { name: /remove ananya verma/i })
    await user.click(removeBtn)

    expect(screen.getByRole('alert')).toHaveTextContent(/remove ananya verma\? this cannot be undone/i)

    const confirmBtn = screen.getByRole('button', { name: 'Yes, remove' })
    await user.click(confirmBtn)

    await waitFor(() => {
      expect(safetyMocks.deleteTrustedContact).toHaveBeenCalledWith('c1')
    })
    expect(screen.queryByText('Ananya Verma')).not.toBeInTheDocument()
  })
})

describe('Phase 2: GPS tracking hook & panel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    safetyMocks.fetchLatestTripLocations.mockResolvedValue({
      locations: [],
      pending_user_ids: [testUser.id, 'p1'],
    })
  })

  it('handles GPS permission denied gracefully in hook', () => {
    let errorCallback: (error: GeolocationPositionError) => void = () => {}
    const mockWatchPosition = vi.fn((_success, error) => {
      errorCallback = error
      return 101
    })
    const mockClearWatch = vi.fn()

    vi.stubGlobal('navigator', {
      geolocation: {
        watchPosition: mockWatchPosition,
        clearWatch: mockClearWatch,
      },
    })

    const onPosition = vi.fn()
    const { result } = renderHook(() =>
      useGpsTracking({ onPosition, enabled: true }),
    )

    act(() => {
      result.current.startTracking()
    })

    expect(result.current.status).toBe('requesting')

    // Simulate browser permission denied
    act(() => {
      errorCallback({
        code: 1, // PERMISSION_DENIED
        message: 'User denied Geolocation',
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      } as GeolocationPositionError)
    })

    expect(result.current.status).toBe('denied')
    expect(result.current.errorMessage).toContain('Location access was denied')
    expect(mockClearWatch).toHaveBeenCalledWith(101)
  })

  it('receives position and stops tracking on unmount or disable', () => {
    let successCallback: (pos: GeolocationPosition) => void = () => {}
    const mockWatchPosition = vi.fn((success) => {
      successCallback = success
      return 202
    })
    const mockClearWatch = vi.fn()

    vi.stubGlobal('navigator', {
      geolocation: {
        watchPosition: mockWatchPosition,
        clearWatch: mockClearWatch,
      },
    })

    const onPosition = vi.fn()
    const { result, unmount } = renderHook(
      ({ enabled }) => useGpsTracking({ onPosition, enabled }),
      { initialProps: { enabled: true } },
    )

    act(() => {
      result.current.startTracking()
    })

    // Simulate GPS fix
    act(() => {
      successCallback({
        coords: {
          latitude: 12.9716123456,
          longitude: 77.5946987654,
          accuracy: 10.126789,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
        },
        timestamp: 1764411000000,
      } as GeolocationPosition)
    })

    expect(result.current.status).toBe('active')
    expect(onPosition).toHaveBeenCalledWith({
      latitude: 12.971612,
      longitude: 77.594699,
      accuracy: 10.13,
      timestamp: 1764411000000,
    })

    // Unmount clears the watcher
    unmount()
    expect(mockClearWatch).toHaveBeenCalledWith(202)
  })

  it('renders LiveLocationPanel with start/stop sharing controls for ongoing trip', async () => {
    const user = userEvent.setup()

    render(
      <ToastProvider>
        <AuthProvider>
          <LiveLocationPanel trip={activeTrip} />
        </AuthProvider>
      </ToastProvider>,
    )

    expect(await screen.findByText('Live location')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start sharing' })).toBeInTheDocument()
    expect(await screen.findByTestId('live-trip-map')).toBeInTheDocument()

    // Clicking start sharing initiates tracking
    await user.click(screen.getByRole('button', { name: 'Start sharing' }))
    expect(await screen.findByRole('button', { name: 'Stop sharing' })).toBeInTheDocument()

    // Clicking stop sharing stops tracking
    await user.click(screen.getByRole('button', { name: 'Stop sharing' }))
    expect(await screen.findByRole('button', { name: 'Start sharing' })).toBeInTheDocument()
  })
})

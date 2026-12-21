import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { testUser } from '../test/fixtures'
import type {
  EmergencyAlert,
  EmergencyAlertResponse,
  Rating,
  SafetyReport,
  Trip,
  TripBooking,
  TrustedContact,
} from '../types'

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
  fetchAdminEmergencyMonitoring: vi.fn(),
  retryAdminEmergencyDeliveries: vi.fn(),
  resolveAdminEmergencyAlert: vi.fn(),
}))

const ratingMocks = vi.hoisted(() => ({
  createRating: vi.fn(),
  fetchWrittenRatings: vi.fn(),
  fetchReceivedRatings: vi.fn(),
}))

const tripMocks = vi.hoisted(() => ({
  fetchTrips: vi.fn(),
}))

vi.mock('../services/auth', () => authMocks)
vi.mock('../services/safety', () => safetyMocks)
vi.mock('../services/ratings', () => ratingMocks)
vi.mock('../services/trips', () => tripMocks)

const adminUser = { ...testUser, role: 'admin' as const }

const contact: TrustedContact = {
  id: 'contact-1',
  name: 'Asha Sharma',
  phone: '+919876543210',
  email: null,
  relationship: 'sister',
  is_primary: false,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
}

const booking: TripBooking = {
  id: 'booking-1',
  passenger: {
    id: 'passenger-1',
    full_name: 'Meera Iyer',
    username: 'meera.iyer',
  },
  seats_booked: 1,
  total_price: '250.00',
  status: 'completed',
  created_at: '2026-11-20T10:00:00Z',
}

function makeTrip(status: Trip['status']): Trip {
  return {
    id: 'trip-1',
    status,
    origin_name: 'Indiranagar, Bengaluru',
    origin_latitude: '12.971900',
    origin_longitude: '77.641200',
    destination_name: 'Koramangala, Bengaluru',
    destination_latitude: '12.935200',
    destination_longitude: '77.624500',
    departure_time: '2026-11-29T10:00:00Z',
    started_at: status === 'in_progress' ? '2026-11-29T10:05:00Z' : null,
    completed_at: status === 'completed' ? '2026-11-29T11:00:00Z' : null,
    available_seats: 3,
    price_per_seat: '250.00',
    vehicle_make: 'Honda',
    vehicle_type: 'car',
    vehicle_plate: 'KA01AB1234',
    women_only: true,
    driver: {
      id: 'driver-1',
      full_name: 'Kavya Nair',
      username: 'kavya.nair',
    },
    bookings: [booking],
    viewer_role: 'passenger',
    your_booking: booking,
  }
}

const activeTrip = makeTrip('in_progress')
const completedTrip = makeTrip('completed')

const alert: EmergencyAlert = {
  id: 'alert-1',
  user_id: testUser.id,
  ride_id: activeTrip.id,
  latitude: '12.971600',
  longitude: '77.641200',
  location_recorded_at: '2026-11-29T10:10:00Z',
  location_accuracy: '25.00',
  message: 'Need help',
  status: 'active',
  triggered_at: '2026-11-29T10:10:00Z',
  resolved_at: null,
}

const alertResponse: EmergencyAlertResponse = {
  alert,
  in_app_notifications_created: 2,
  external_delivery: 'none',
  delivery_mode: 'disabled',
  deliveries: [],
  location_available: true,
  location_note: null,
  is_stale: false,
}

const report: SafetyReport = {
  id: 'report-1',
  reporter_id: testUser.id,
  reported_user_id: null,
  ride_id: activeTrip.id,
  category: 'Unsafe driving',
  description: 'The driver exceeded the speed limit.',
  status: 'open',
  created_at: '2026-11-29T10:15:00Z',
  updated_at: '2026-11-29T10:15:00Z',
}

const rating: Rating = {
  id: 'rating-1',
  ride_id: completedTrip.id,
  reviewer_id: testUser.id,
  reviewee_id: completedTrip.driver.id,
  rating: 5,
  comment: 'Safe and punctual',
  created_at: '2026-11-29T11:05:00Z',
}

describe('safety, ratings and moderation pages', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    authMocks.loginAccount.mockResolvedValue(testUser)
    authMocks.registerAccount.mockResolvedValue(testUser)
    authMocks.logoutAccount.mockResolvedValue(undefined)
    authMocks.updateCurrentUser.mockResolvedValue(testUser)

    safetyMocks.fetchTrustedContacts.mockResolvedValue([contact])
    safetyMocks.createTrustedContact.mockResolvedValue(contact)
    safetyMocks.updateTrustedContact.mockResolvedValue({
      ...contact,
      is_primary: true,
    })
    safetyMocks.deleteTrustedContact.mockResolvedValue(undefined)
    safetyMocks.fetchTripLocations.mockResolvedValue([])
    safetyMocks.shareTripLocation.mockResolvedValue(undefined)
    safetyMocks.createEmergencyAlert.mockResolvedValue(alertResponse)
    safetyMocks.fetchMyEmergencyAlerts.mockResolvedValue([])
    safetyMocks.resolveEmergencyAlert.mockResolvedValue({
      ...alert,
      status: 'resolved',
    })
    safetyMocks.createSafetyReport.mockResolvedValue(report)
    safetyMocks.fetchMySafetyReports.mockResolvedValue([])
    safetyMocks.fetchAdminSafetyReports.mockResolvedValue([report])
    safetyMocks.reviewSafetyReport.mockResolvedValue({
      ...report,
      status: 'under_review',
    })
    safetyMocks.fetchAdminEmergencyAlerts.mockResolvedValue([alert])
    safetyMocks.fetchAdminEmergencyMonitoring.mockResolvedValue([])
    safetyMocks.retryAdminEmergencyDeliveries.mockResolvedValue({
      requeued: 0,
      skipped: 0,
    })
    safetyMocks.resolveAdminEmergencyAlert.mockResolvedValue({
      ...alert,
      status: 'resolved',
    })

    ratingMocks.createRating.mockResolvedValue(rating)
    ratingMocks.fetchWrittenRatings.mockResolvedValue([])
    ratingMocks.fetchReceivedRatings.mockResolvedValue([])
    tripMocks.fetchTrips.mockResolvedValue([])
  })

  it('adds a trusted contact from the safety network page', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/trusted-contacts')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /trusted contacts/i }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Asha Sharma')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Contact name'), 'Ravi Sharma')
    await user.type(screen.getByLabelText('Phone number'), '+91 98765 43211')
    await user.click(screen.getByRole('button', { name: 'Add contact' }))

    await waitFor(() =>
      expect(safetyMocks.createTrustedContact).toHaveBeenCalledWith({
        name: 'Ravi Sharma',
        phone: '+91 98765 43211',
        relationship: null,
        is_primary: false,
      }),
    )
  })

  it('links to the dedicated SOS page instead of duplicating the alert form', async () => {
    window.history.pushState({}, '', '/safety')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /safety & emergency/i }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('link', { name: /open sos emergency/i }),
    ).toHaveAttribute('href', '/safety/sos')
    expect(safetyMocks.createEmergencyAlert).not.toHaveBeenCalled()
  })

  it('submits a rating for a completed trip participant', async () => {
    const user = userEvent.setup()
    tripMocks.fetchTrips.mockResolvedValue([completedTrip])
    window.history.pushState({}, '', '/ratings')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /^ratings$/i }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Kavya Nair')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Submit rating' }))

    await waitFor(() =>
      expect(ratingMocks.createRating).toHaveBeenCalledWith({
        ride_id: completedTrip.id,
        reviewee_id: completedTrip.driver.id,
        rating: 5,
        comment: null,
      }),
    )
  })

  it('lets admins review reports and resolve alerts', async () => {
    const user = userEvent.setup()
    authMocks.fetchCurrentUser.mockResolvedValue(adminUser)
    window.history.pushState({}, '', '/admin')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /safety moderation/i }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('The driver exceeded the speed limit.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Review' }))
    await waitFor(() =>
      expect(safetyMocks.reviewSafetyReport).toHaveBeenCalledWith(
        'report-1',
        'under_review',
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Mark resolved' }))
    await waitFor(() =>
      expect(safetyMocks.resolveAdminEmergencyAlert).toHaveBeenCalledWith(
        'alert-1',
        'resolved',
      ),
    )
  })
})

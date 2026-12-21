import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { testUser } from '../test/fixtures'
import type {
  EmergencyAlert,
  EmergencyAlertDetail,
  EmergencyAlertResponse,
  SosDeliveryRecord,
  Trip,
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
  fetchActiveEmergencyAlert: vi.fn(),
  fetchEmergencyDeliveryConfig: vi.fn(),
  fetchEmergencyAlertDetail: vi.fn(),
  fetchEmergencyAlertDeliveries: vi.fn(),
  fetchEmergencyAlertLocation: vi.fn(),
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
}))

vi.mock('../services/auth', () => authMocks)
vi.mock('../services/safety', () => safetyMocks)
vi.mock('../services/trips', () => tripMocks)

const contact: TrustedContact = {
  id: 'contact-1',
  name: 'Asha Sharma',
  phone: '+919876543210',
  email: 'asha@example.com',
  relationship: 'sister',
  is_primary: true,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
}

const trip: Trip = {
  id: 'trip-1',
  status: 'in_progress',
  origin_name: 'Indiranagar, Bengaluru',
  origin_latitude: '12.971900',
  origin_longitude: '77.641200',
  destination_name: 'Koramangala, Bengaluru',
  destination_latitude: '12.935200',
  destination_longitude: '77.624500',
  departure_time: '2026-11-29T10:00:00Z',
  started_at: '2026-11-29T10:05:00Z',
  completed_at: null,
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
  bookings: [],
  viewer_role: 'passenger',
  your_booking: null,
}

const alert: EmergencyAlert = {
  id: 'alert-1',
  user_id: testUser.id,
  ride_id: trip.id,
  latitude: '12.971600',
  longitude: '77.641200',
  location_recorded_at: '2026-11-29T10:10:00Z',
  location_accuracy: '25.00',
  message: 'Need help near the metro',
  status: 'active',
  triggered_at: '2026-11-29T10:10:00Z',
  resolved_at: null,
}

const delivery: SosDeliveryRecord = {
  id: 'delivery-1',
  emergency_alert_id: alert.id,
  trusted_contact_id: contact.id,
  contact_name: contact.name,
  channel: 'sms',
  recipient: '+***3210',
  provider: 'mock-sms',
  status: 'accepted',
  attempt_count: 1,
  last_attempt_at: '2026-11-29T10:10:01Z',
  next_retry_at: null,
  delivered_at: null,
  failed_at: null,
  failure_code: null,
  failure_reason: null,
  created_at: '2026-11-29T10:10:00Z',
  updated_at: '2026-11-29T10:10:01Z',
}

function makeResponse(
  overrides: Partial<EmergencyAlertResponse> = {},
): EmergencyAlertResponse {
  return {
    alert,
    in_app_notifications_created: 2,
    external_delivery: 'accepted',
    delivery_mode: 'mock',
    deliveries: [delivery],
    location_available: true,
    location_note: null,
    is_stale: false,
    ...overrides,
  }
}

const activeDetail: EmergencyAlertDetail = {
  alert,
  location: {
    available: true,
    latitude: '12.971600',
    longitude: '77.641200',
    accuracy: '25.00',
    recorded_at: alert.location_recorded_at,
    is_stale: false,
    note: null,
  },
  access: { issued: 1, active: 1, revoked: 0, expired: 0 },
  external_delivery: 'accepted',
  delivery_mode: 'mock',
  deliveries: [delivery],
}

function mockGeolocation(
  denied = false,
  coords: { latitude?: number; longitude?: number; accuracy?: number } = {},
) {
  const getCurrentPosition = vi.fn(
    (
      success: PositionCallback,
      failure?: PositionErrorCallback | null,
      _options?: PositionOptions,
    ) => {
      if (denied) {
        failure?.({
          code: 1,
          message: 'denied',
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        } as GeolocationPositionError)
        return
      }

      success({
        coords: {
          latitude: coords.latitude ?? 12.9716,
          longitude: coords.longitude ?? 77.6412,
          accuracy: coords.accuracy ?? 18,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
        },
        timestamp: Date.parse('2026-11-29T10:10:00Z'),
      } as GeolocationPosition)
    },
  )

  Object.defineProperty(window.navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  })
  return getCurrentPosition
}

describe('SOS emergency page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    authMocks.loginAccount.mockResolvedValue(testUser)
    authMocks.logoutAccount.mockResolvedValue(undefined)
    authMocks.registerAccount.mockResolvedValue(testUser)
    authMocks.updateCurrentUser.mockResolvedValue(testUser)

    safetyMocks.fetchTrustedContacts.mockResolvedValue([contact])
    safetyMocks.createTrustedContact.mockResolvedValue(contact)
    safetyMocks.updateTrustedContact.mockResolvedValue(contact)
    safetyMocks.deleteTrustedContact.mockResolvedValue(undefined)
    safetyMocks.fetchTripLocations.mockResolvedValue([])
    safetyMocks.shareTripLocation.mockResolvedValue(undefined)
    safetyMocks.createEmergencyAlert.mockResolvedValue(makeResponse())
    safetyMocks.fetchMyEmergencyAlerts.mockResolvedValue([alert])
    safetyMocks.fetchActiveEmergencyAlert.mockResolvedValue(null)
    safetyMocks.fetchEmergencyDeliveryConfig.mockResolvedValue({
      delivery_mode: 'disabled',
      email_provider: 'resend',
      email_enabled: false,
      email_credentials_configured: false,
      email_delivery_ready: false,
      sms_enabled: false,
      sms_credentials_configured: false,
      sms_delivery_ready: false,
    })
    safetyMocks.fetchEmergencyAlertDetail.mockResolvedValue(activeDetail)
    safetyMocks.fetchEmergencyAlertDeliveries.mockResolvedValue([delivery])
    safetyMocks.fetchEmergencyAlertLocation.mockResolvedValue(
      activeDetail.location,
    )
    safetyMocks.resolveEmergencyAlert.mockResolvedValue({
      ...alert,
      status: 'resolved',
    })
    safetyMocks.createSafetyReport.mockResolvedValue(undefined)
    safetyMocks.fetchMySafetyReports.mockResolvedValue([])
    safetyMocks.fetchAdminSafetyReports.mockResolvedValue([])
    safetyMocks.reviewSafetyReport.mockResolvedValue(undefined)
    safetyMocks.fetchAdminEmergencyAlerts.mockResolvedValue([])
    safetyMocks.resolveAdminEmergencyAlert.mockResolvedValue(alert)

    tripMocks.fetchTrips.mockResolvedValue([trip])
    mockGeolocation()
  })

  it('requires confirmation and labels the mock delivery mode after sending', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /sos emergency/i }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Asha Sharma')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /use my current location/i }))
    await user.type(
      screen.getByLabelText(/what is happening/i),
      'Need help near the metro',
    )
    await user.click(screen.getByRole('button', { name: /^send sos$/i }))

    expect(safetyMocks.createEmergencyAlert).not.toHaveBeenCalled()
    expect(
      screen.getByRole('heading', { name: /confirm emergency alert/i }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText(/external delivery is disabled on this server/i),
    ).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: /send sos now/i }))

    await waitFor(() =>
      expect(safetyMocks.createEmergencyAlert).toHaveBeenCalledWith({
        ride_id: trip.id,
        latitude: 12.9716,
        longitude: 77.6412,
        accuracy: 18,
        message: 'Need help near the metro',
      }),
    )
    expect(
      await screen.findByText(/external delivery: accepted\. mode: mock/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/3210/)).toBeInTheDocument()
  })

  it('shows an active alert and resolves it without duplicate sends', async () => {
    const user = userEvent.setup()
    safetyMocks.fetchActiveEmergencyAlert.mockResolvedValue(activeDetail)
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /active sos alert/i }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^send sos$/i })).toBeNull()
    expect(screen.getByText(/3210/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /mark safe and resolve/i }))

    expect(
      await screen.findByRole('heading', { name: /confirm resolve/i }),
    ).toBeInTheDocument()
    expect(safetyMocks.resolveEmergencyAlert).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /confirm resolve/i }))

    await waitFor(() =>
      expect(safetyMocks.resolveEmergencyAlert).toHaveBeenCalledWith(
        alert.id,
        'resolved',
      ),
    )
  })

  it('sends without location and states when external delivery is disabled', async () => {
    const user = userEvent.setup()
    mockGeolocation(true)
    safetyMocks.createEmergencyAlert.mockResolvedValue(
      makeResponse({
        external_delivery: 'none',
        delivery_mode: 'disabled',
        deliveries: [],
        in_app_notifications_created: 1,
      }),
    )
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /sos emergency/i }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /use my current location/i }))
    expect(
      await screen.findByText(/location access was denied or unavailable/i),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^send sos$/i }))
    await user.click(screen.getByRole('button', { name: /send sos now/i }))

    await waitFor(() =>
      expect(safetyMocks.createEmergencyAlert).toHaveBeenCalledWith({
        ride_id: trip.id,
        latitude: null,
        longitude: null,
        accuracy: null,
        message: null,
      }),
    )
    expect(
      (await screen.findAllByText(/external delivery is disabled on this server/i))
        .length,
    ).toBeGreaterThan(0)
  })

  it('quick-adds a trusted contact from the SOS page', async () => {
    const user = userEvent.setup()
    safetyMocks.createTrustedContact.mockResolvedValue({
      ...contact,
      id: 'contact-2',
      name: 'Ravi Sharma',
      phone: '+919876543211',
      email: null,
      relationship: null,
      is_primary: false,
    })
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    await screen.findByRole('heading', { name: /sos emergency/i })
    await user.click(screen.getByRole('button', { name: /add contact/i }))

    await user.type(screen.getByLabelText(/contact name/i), '  Ravi   Sharma ')
    await user.type(screen.getByLabelText(/phone number/i), '+91 98765 43211')
    await user.click(screen.getByRole('button', { name: /save contact/i }))

    await waitFor(() =>
      expect(safetyMocks.createTrustedContact).toHaveBeenCalledWith({
        name: 'Ravi Sharma',
        phone: '+91 98765 43211',
        email: null,
        relationship: null,
        is_primary: false,
      }),
    )
    expect(await screen.findByText(/trusted contact added/i)).toBeInTheDocument()
  })

  it('shows valid email contact count, live config, location and message in confirmation', async () => {
    const user = userEvent.setup()
    safetyMocks.fetchTrustedContacts.mockResolvedValue([
      contact,
      {
        ...contact,
        id: 'contact-no-email',
        name: 'Ravi No Email',
        phone: '+919876543211',
        email: null,
        is_primary: false,
      },
    ])
    safetyMocks.fetchEmergencyDeliveryConfig.mockResolvedValue({
      delivery_mode: 'live',
      email_provider: 'resend',
      email_enabled: true,
      email_credentials_configured: true,
      email_delivery_ready: true,
      sms_enabled: false,
      sms_credentials_configured: false,
      sms_delivery_ready: false,
    })
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    await screen.findByRole('heading', { name: /sos emergency/i })
    await user.click(screen.getByRole('button', { name: /use my current location/i }))
    await user.type(
      screen.getByLabelText(/what is happening/i),
      'Need help near the metro',
    )
    await user.click(screen.getByRole('button', { name: /^send sos$/i }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent(
      /1 trusted contact\(s\) with a valid email address will be alerted by email/i,
    )
    expect(dialog).toHaveTextContent(/1 contact\(s\) have no valid email address/i)
    expect(dialog).toHaveTextContent(/12\.971600, 77\.641200/)
    expect(dialog).toHaveTextContent(/need help near the metro/i)
    expect(dialog).toHaveTextContent(/live email delivery via resend is configured/i)
    expect(dialog).not.toHaveTextContent(
      /external delivery is disabled on this server/i,
    )
  })

  it('normalizes GPS coordinates and accuracy before sending SOS', async () => {
    const user = userEvent.setup()
    mockGeolocation(false, {
      latitude: 12.97161234567,
      longitude: 77.64129876543,
      accuracy: 18.126789,
    })
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    await screen.findByRole('heading', { name: /sos emergency/i })
    await user.click(screen.getByRole('button', { name: /use my current location/i }))
    await user.click(screen.getByRole('button', { name: /^send sos$/i }))
    await user.click(screen.getByRole('button', { name: /send sos now/i }))

    await waitFor(() =>
      expect(safetyMocks.createEmergencyAlert).toHaveBeenCalledWith({
        ride_id: trip.id,
        latitude: 12.971612,
        longitude: 77.641299,
        accuracy: 18.13,
        message: null,
      }),
    )
  })

  it('shows provider failure details and preserves the saved alert', async () => {
    const user = userEvent.setup()
    safetyMocks.fetchEmergencyDeliveryConfig.mockResolvedValue({
      delivery_mode: 'live',
      email_provider: 'resend',
      email_enabled: true,
      email_credentials_configured: true,
      email_delivery_ready: true,
      sms_enabled: false,
      sms_credentials_configured: false,
      sms_delivery_ready: false,
    })
    safetyMocks.createEmergencyAlert.mockResolvedValue(
      makeResponse({
        external_delivery: 'failed',
        delivery_mode: 'live',
        deliveries: [
          {
            ...delivery,
            channel: 'email',
            recipient: 'a***@example.com',
            provider: 'resend',
            status: 'failed',
            failure_code: 'provider_rejected',
            failure_reason: 'Sender address is not verified',
          },
        ],
      }),
    )
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    await screen.findByRole('heading', { name: /sos emergency/i })
    await user.click(screen.getByRole('button', { name: /^send sos$/i }))
    await user.click(screen.getByRole('button', { name: /send sos now/i }))

    expect(
      (await screen.findAllByText(/sos alert saved, but email delivery failed/i))
        .length,
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByText(/sender address is not verified/i).length,
    ).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: /last sos alert/i })).toBeInTheDocument()
    expect(screen.queryByText(/emergency email delivery confirmed/i)).toBeNull()
  })

  it('prevents duplicate SOS submissions while a request is processing', async () => {
    const user = userEvent.setup()
    let resolveAlert: (value: EmergencyAlertResponse) => void = () => {}
    safetyMocks.createEmergencyAlert.mockImplementation(
      () =>
        new Promise<EmergencyAlertResponse>((resolve) => {
          resolveAlert = resolve
        }),
    )
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    await screen.findByRole('heading', { name: /sos emergency/i })
    await user.click(screen.getByRole('button', { name: /^send sos$/i }))
    const confirmButton = screen.getByRole('button', { name: /send sos now/i })
    fireEvent.click(confirmButton)
    fireEvent.click(confirmButton)

    expect(safetyMocks.createEmergencyAlert).toHaveBeenCalledTimes(1)
    const sendingButton = await screen.findByRole('button', {
      name: /sending sos/i,
    })
    expect(sendingButton).toBeDisabled()
    fireEvent.click(sendingButton)
    expect(safetyMocks.createEmergencyAlert).toHaveBeenCalledTimes(1)

    resolveAlert(makeResponse())
    await waitFor(() => expect(sendingButton).not.toBeInTheDocument())
  })

  it('shows Sendliberty email readiness and disabled SMS in confirmation', async () => {
    const user = userEvent.setup()
    safetyMocks.fetchEmergencyDeliveryConfig.mockResolvedValue({
      delivery_mode: 'live',
      email_provider: 'sendliberty',
      email_enabled: true,
      email_credentials_configured: true,
      email_delivery_ready: true,
      sms_enabled: false,
      sms_credentials_configured: false,
      sms_delivery_ready: false,
    })
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    await screen.findByRole('heading', { name: /sos emergency/i })
    await user.click(screen.getByRole('button', { name: /^send sos$/i }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent(
      /live email delivery via sendliberty is configured and enabled/i,
    )
    expect(dialog).toHaveTextContent(/sms delivery is disabled/i)
    expect(dialog).not.toHaveTextContent(/requires sos_email_provider=resend/i)
  })

  it('shows saved SOS alert history', async () => {
    safetyMocks.fetchMyEmergencyAlerts.mockResolvedValue([
      {
        ...alert,
        id: 'alert-history',
        message: 'Earlier emergency near the station',
        status: 'resolved',
        triggered_at: '2026-11-20T10:00:00Z',
      },
    ])
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /recent sos alerts/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/earlier emergency near the station/i),
    ).toBeInTheDocument()
  })
})

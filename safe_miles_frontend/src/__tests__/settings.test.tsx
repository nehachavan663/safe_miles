import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { testUser } from '../test/fixtures'
import type { TrustedContact, UserPreferences } from '../types'

const authMocks = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  registerAccount: vi.fn(),
  updateCurrentUser: vi.fn(),
}))

const settingsMocks = vi.hoisted(() => ({
  fetchUserPreferences: vi.fn(),
  updateUserPreferences: vi.fn(),
  changeEmail: vi.fn(),
  changePassword: vi.fn(),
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
  fetchAdminEmergencyMonitoring: vi.fn(),
  retryAdminEmergencyDeliveries: vi.fn(),
  resolveAdminEmergencyAlert: vi.fn(),
}))

vi.mock('../services/auth', () => authMocks)
vi.mock('../services/settings', () => settingsMocks)
vi.mock('../services/safety', () => safetyMocks)

const preferences: UserPreferences = {
  booking_notifications: true,
  ride_notifications: true,
  trip_notifications: true,
  allow_trip_location_sharing: true,
}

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

function renderSettings() {
  window.history.pushState({}, '', '/settings')
  return render(<App />)
}

describe('settings page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    authMocks.loginAccount.mockResolvedValue(testUser)
    authMocks.logoutAccount.mockResolvedValue(undefined)
    authMocks.registerAccount.mockResolvedValue(testUser)
    authMocks.updateCurrentUser.mockResolvedValue(testUser)

    settingsMocks.fetchUserPreferences.mockResolvedValue(preferences)
    settingsMocks.updateUserPreferences.mockImplementation(
      async (payload: Partial<UserPreferences>) => ({
        ...preferences,
        ...payload,
      }),
    )
    settingsMocks.changeEmail.mockResolvedValue({
      ...testUser,
      email: 'new.owner@example.com',
    })
    settingsMocks.changePassword.mockResolvedValue({
      message: 'Your password has been changed.',
    })

    safetyMocks.fetchTrustedContacts.mockResolvedValue([contact])
    safetyMocks.fetchMyEmergencyAlerts.mockResolvedValue([])
    safetyMocks.fetchActiveEmergencyAlert.mockResolvedValue(null)
  })

  it('loads preferences and saves notification and privacy changes', async () => {
    const user = userEvent.setup()
    renderSettings()

    expect(
      await screen.findByRole('heading', { name: /^settings$/i }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Asha Sharma')).toBeInTheDocument()
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument()

    const bookingToggle = await screen.findByRole('checkbox', {
      name: /booking and ride requests/i,
    })
    await user.click(bookingToggle)
    await user.click(screen.getByRole('button', { name: /save preferences/i }))

    await waitFor(() =>
      expect(settingsMocks.updateUserPreferences).toHaveBeenCalledWith({
        booking_notifications: false,
      }),
    )
    expect(await screen.findByText(/preferences saved/i)).toBeInTheDocument()

    const locationToggle = screen.getByRole('checkbox', {
      name: /allow live trip location sharing/i,
    })
    await user.click(locationToggle)
    await user.click(screen.getByRole('button', { name: /save preferences/i }))

    await waitFor(() =>
      expect(settingsMocks.updateUserPreferences).toHaveBeenLastCalledWith({
        allow_trip_location_sharing: false,
      }),
    )
  })

  it('changes the email after validating the current password', async () => {
    const user = userEvent.setup()
    renderSettings()

    const form = await screen.findByRole('form', {
      name: /change email address/i,
    })
    await user.type(
      within(form).getByLabelText(/new email address/i),
      'New.Owner@Example.com',
    )
    await user.type(
      within(form).getByLabelText(/current password/i),
      'StrongPass1!',
    )
    await user.click(within(form).getByRole('button', { name: /update email/i }))

    await waitFor(() =>
      expect(settingsMocks.changeEmail).toHaveBeenCalledWith({
        new_email: 'new.owner@example.com',
        current_password: 'StrongPass1!',
      }),
    )
    expect(
      await screen.findByText(/your email address has been updated/i),
    ).toBeInTheDocument()
    expect(authMocks.fetchCurrentUser).toHaveBeenCalledTimes(2)
  })

  it('changes the password and rejects mismatched confirmation', async () => {
    const user = userEvent.setup()
    renderSettings()

    const form = await screen.findByRole('form', {
      name: /change password/i,
    })
    await user.type(
      within(form).getByLabelText(/^current password$/i),
      'StrongPass1!',
    )
    await user.type(
      within(form).getByLabelText(/^new password$/i),
      'EvenStronger2@',
    )
    await user.type(
      within(form).getByLabelText(/confirm new password/i),
      'Different3#',
    )
    await user.click(
      within(form).getByRole('button', { name: /change password/i }),
    )

    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument()
    expect(settingsMocks.changePassword).not.toHaveBeenCalled()

    await user.clear(within(form).getByLabelText(/confirm new password/i))
    await user.type(
      within(form).getByLabelText(/confirm new password/i),
      'EvenStronger2@',
    )
    await user.click(
      within(form).getByRole('button', { name: /change password/i }),
    )

    await waitFor(() =>
      expect(settingsMocks.changePassword).toHaveBeenCalledWith({
        current_password: 'StrongPass1!',
        new_password: 'EvenStronger2@',
        confirm_password: 'EvenStronger2@',
      }),
    )
    expect(
      await screen.findByText(/your password has been changed/i),
    ).toBeInTheDocument()
  })

  it('switches the saved theme from the appearance panel', async () => {
    const user = userEvent.setup()
    renderSettings()

    await screen.findByRole('heading', { name: /appearance/i })
    await user.click(screen.getByRole('button', { name: /^dark$/i }))

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    expect(window.localStorage.getItem('safe-miles-theme')).toBe('dark')
  })
})

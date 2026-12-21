import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { testUser } from '../test/fixtures'

const authMocks = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  registerAccount: vi.fn(),
  updateCurrentUser: vi.fn(),
}))

const dashboardMocks = vi.hoisted(() => ({
  fetchTrips: vi.fn(),
  fetchTrip: vi.fn(),
  startTrip: vi.fn(),
  completeTrip: vi.fn(),
  fetchIncomingRequests: vi.fn(),
  fetchOutgoingRequests: vi.fn(),
  fetchMyBookings: vi.fn(),
  fetchNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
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

vi.mock('../services/auth', () => authMocks)
vi.mock('../services/trips', () => dashboardMocks)
vi.mock('../services/bookings', () => dashboardMocks)
vi.mock('../services/notifications', () => dashboardMocks)
vi.mock('../services/rides', () => rideMocks)

async function acknowledgeWomenOnlyTravel(
  user: ReturnType<typeof userEvent.setup>,
) {
  await user.click(
    screen.getByRole('checkbox', {
      name: /i understand and acknowledge that safe miles is intended for women-only travel/i,
    }),
  )
  await user.click(screen.getByRole('button', { name: /continue to login/i }))
}

describe('authentication flows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.sessionStorage.clear()
    window.history.pushState({}, '', '/')
    authMocks.fetchCurrentUser.mockRejectedValue(new Error('Not authenticated'))
    authMocks.loginAccount.mockResolvedValue(testUser)
    authMocks.registerAccount.mockResolvedValue(testUser)
    authMocks.logoutAccount.mockResolvedValue(undefined)
    authMocks.updateCurrentUser.mockResolvedValue(testUser)
    dashboardMocks.fetchTrips.mockResolvedValue([])
    dashboardMocks.fetchIncomingRequests.mockResolvedValue([])
    dashboardMocks.fetchOutgoingRequests.mockResolvedValue([])
    dashboardMocks.fetchMyBookings.mockResolvedValue([])
    dashboardMocks.fetchNotifications.mockResolvedValue([])
    rideMocks.fetchMyRides.mockResolvedValue({ items: [], total: 0 })
  })

  it('registers against the API and redirects to login with a confirmation', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/register')
    render(<App />)

    await screen.findByRole('heading', { name: /join safe miles/i })

    await user.type(screen.getByLabelText('Full name'), '  Aarohi   Sharma ')
    await user.type(screen.getByLabelText('Username'), 'Aarohi.Sharma')
    await user.type(screen.getByLabelText('Email address'), 'Aarohi@Example.com')
    await user.type(screen.getByLabelText('Password'), 'StrongPass1!')
    await user.type(screen.getByLabelText('Confirm password'), 'StrongPass1!')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() =>
      expect(authMocks.registerAccount).toHaveBeenCalledTimes(1),
    )
    expect(authMocks.registerAccount).toHaveBeenCalledWith({
      full_name: 'Aarohi Sharma',
      username: 'aarohi.sharma',
      email: 'aarohi@example.com',
      password: 'StrongPass1!',
      confirm_password: 'StrongPass1!',
      accept_terms: true,
    })

    await screen.findByRole('heading', {
      name: 'Safe Miles – Women-Only Travel',
    })
    expect(window.location.pathname).toBe('/login')

    await acknowledgeWomenOnlyTravel(user)
    expect(
      await screen.findByText(/your account has been created/i),
    ).toBeInTheDocument()
  })

  it('logs in and redirects to the protected dashboard', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/login')
    render(<App />)

    await screen.findByRole('heading', {
      name: 'Safe Miles – Women-Only Travel',
    })
    await acknowledgeWomenOnlyTravel(user)
    await screen.findByRole('heading', { name: /^sign in$/i })

    await user.type(screen.getByLabelText('Email address'), 'Aarohi@Example.com')
    await user.type(screen.getByLabelText('Password'), 'StrongPass1!')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    await waitFor(() =>
      expect(authMocks.loginAccount).toHaveBeenCalledWith({
        email: 'aarohi@example.com',
        password: 'StrongPass1!',
      }),
    )

    expect(
      await screen.findByRole('heading', { name: /welcome back, aarohi/i }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('redirects unauthenticated users away from protected routes', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    await screen.findByRole('heading', {
      name: 'Safe Miles – Women-Only Travel',
    })

    expect(window.location.pathname).toBe('/login')
    await acknowledgeWomenOnlyTravel(user)
    await screen.findByRole('heading', { name: /^sign in$/i })
    expect(
      screen.getByText(/please sign in to continue to your dashboard/i),
    ).toBeInTheDocument()
  })

  it('does not expose the removed verification page', async () => {
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    window.history.pushState({}, '', '/verification')
    render(<App />)

    await screen.findByRole('heading', {
      name: /this route is off the map/i,
    })
  })

  it('does not expose the removed admin review page', async () => {
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    window.history.pushState({}, '', '/admin/verifications')
    render(<App />)

    await screen.findByRole('heading', {
      name: /this route is off the map/i,
    })
  })

  it('logs out, clears the session and returns to login', async () => {
    const user = userEvent.setup()
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    await screen.findByRole('heading', { name: /welcome back, aarohi/i })

    await user.click(screen.getAllByRole('button', { name: /sign out/i })[0])

    await waitFor(() =>
      expect(authMocks.logoutAccount).toHaveBeenCalledTimes(1),
    )
    await screen.findByRole('heading', {
      name: 'Safe Miles – Women-Only Travel',
    })
    expect(window.location.pathname).toBe('/login')
    await acknowledgeWomenOnlyTravel(user)
    await screen.findByRole('heading', { name: /^sign in$/i })
  })

  it('renders profile data supplied by the API without a gender field', async () => {
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    window.history.pushState({}, '', '/profile')
    render(<App />)

    await screen.findByRole('heading', { name: /profile details/i })

    expect(screen.getByLabelText('Full name')).toHaveValue('Aarohi Sharma')
    expect(screen.getByLabelText('Username')).toHaveValue('aarohi.sharma')
    expect(screen.getByLabelText('Email address')).toHaveValue(
      'aarohi@example.com',
    )
    expect(screen.queryByLabelText('Gender')).not.toBeInTheDocument()
    expect(screen.getByText(/account member/i)).toBeInTheDocument()
  })

  it('saves profile updates without changing gender', async () => {
    const user = userEvent.setup()
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    authMocks.updateCurrentUser.mockResolvedValue({
      ...testUser,
      full_name: 'Aarohi S. Verma',
    })
    window.history.pushState({}, '', '/profile')
    render(<App />)

    await screen.findByRole('heading', { name: /profile details/i })

    const fullNameInput = screen.getByLabelText('Full name')
    await user.clear(fullNameInput)
    await user.type(fullNameInput, 'Aarohi S. Verma')
    await user.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() =>
      expect(authMocks.updateCurrentUser).toHaveBeenCalledWith({
        full_name: 'Aarohi S. Verma',
        username: 'aarohi.sharma',
      }),
    )
    expect(
      await screen.findByText(/your profile has been updated/i),
    ).toBeInTheDocument()
  })

  it('opens the responsive sidebar with ride actions and no My Trips link', async () => {
    const user = userEvent.setup()
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    await screen.findByRole('heading', { name: /welcome back, aarohi/i })

    const aside = document.querySelector('aside')
    expect(aside).not.toBeNull()

    await user.click(screen.getByRole('button', { name: /open navigation/i }))

    expect(aside).toHaveClass('is-open')
    expect(
      within(aside as HTMLElement).getByRole('link', {
        name: 'Ride Requests',
      }),
    ).toHaveAttribute('href', '/rides/requests')
    expect(
      within(aside as HTMLElement).queryByRole('link', { name: 'My Trips' }),
    ).not.toBeInTheDocument()
    expect(
      within(aside as HTMLElement).getByRole('link', {
        name: 'Trusted Contacts',
      }),
    ).toHaveAttribute('href', '/trusted-contacts')
  })

  it('shows the full dashboard navigation for authenticated users', async () => {
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /welcome back, aarohi/i }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')

    const aside = document.querySelector('aside')
    expect(aside).not.toBeNull()
    expect(
      within(aside as HTMLElement).getByRole('link', { name: 'Dashboard' }),
    ).toHaveAttribute('href', '/dashboard')
    expect(
      within(aside as HTMLElement).getByRole('link', {
        name: 'SOS Emergency',
      }),
    ).toHaveAttribute('href', '/safety/sos')
    expect(
      within(aside as HTMLElement).getByRole('link', {
        name: 'Trusted Contacts',
      }),
    ).toHaveAttribute('href', '/trusted-contacts')
  })

  it('opens safety routes for authenticated users', async () => {
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    window.history.pushState({}, '', '/safety/sos')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /sos emergency/i }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/safety/sos')
  })

  it('shows the dashboard to admins', async () => {
    authMocks.fetchCurrentUser.mockResolvedValue({
      ...testUser,
      role: 'admin',
    })
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /welcome back, aarohi/i }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
  })
})

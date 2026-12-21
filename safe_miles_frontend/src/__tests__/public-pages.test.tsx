import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthContext } from '../context/auth-context'
import type { AuthContextValue } from '../context/auth-context'
import Login from '../pages/Login'
import Register from '../pages/Register'
import Welcome from '../pages/Welcome'

function makeAuth(
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue {
  return {
    user: null,
    isLoading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    updateProfile: vi.fn(),
    refreshUser: vi.fn(),
    ...overrides,
  }
}

function renderPage(
  ui: ReactNode,
  auth: AuthContextValue = makeAuth(),
  initialEntries: string[] = ['/'],
) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </AuthContext.Provider>,
  )
}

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

describe('public pages', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
  })

  it('renders the landing page with the tagline and primary actions', () => {
    renderPage(<Welcome />)

    expect(
      screen.getByRole('heading', { name: /every mile, more secure/i }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: /get started/i }).length,
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByRole('link', { name: /sign in/i }).length,
    ).toBeGreaterThan(0)
    expect(
      screen.getByRole('heading', { name: /smart ride matching/i }),
    ).toBeInTheDocument()
  })

  it('validates required registration fields', async () => {
    const user = userEvent.setup()
    renderPage(<Register />, makeAuth(), ['/register'])

    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(screen.getByText('Enter your full name.')).toBeInTheDocument()
    expect(screen.getByText('Choose a username.')).toBeInTheDocument()
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Create a password.')).toBeInTheDocument()
    expect(screen.getByText('Confirm your password.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Gender')).not.toBeInTheDocument()
    expect(
      screen.getByText(/please accept the terms and privacy notice/i),
    ).toBeInTheDocument()
  })

  it('registers without a gender field', async () => {
    const user = userEvent.setup()
    const register = vi.fn().mockResolvedValue(undefined)
    renderPage(<Register />, makeAuth({ register }), ['/register'])

    await user.type(screen.getByLabelText('Full name'), 'Aarohi Sharma')
    await user.type(screen.getByLabelText('Username'), 'aarohi.sharma')
    await user.type(screen.getByLabelText('Email address'), 'aarohi@example.com')
    await user.type(screen.getByLabelText('Password'), 'StrongPass1!')
    await user.type(screen.getByLabelText('Confirm password'), 'StrongPass1!')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(register).toHaveBeenCalledTimes(1)
    expect(register).toHaveBeenCalledWith({
      full_name: 'Aarohi Sharma',
      username: 'aarohi.sharma',
      email: 'aarohi@example.com',
      password: 'StrongPass1!',
      confirm_password: 'StrongPass1!',
      accept_terms: true,
    })
    expect(
      screen.queryByText(/available only to women/i),
    ).not.toBeInTheDocument()
  })

  it('rejects weak and mismatched registration passwords', async () => {
    const user = userEvent.setup()
    renderPage(<Register />, makeAuth(), ['/register'])

    await user.type(screen.getByLabelText('Full name'), 'Aarohi Sharma')
    await user.type(screen.getByLabelText('Username'), 'aarohi.sharma')
    await user.type(screen.getByLabelText('Email address'), 'aarohi@example.com')
    await user.type(screen.getByLabelText('Password'), 'weakpass')
    await user.type(screen.getByLabelText('Confirm password'), 'different')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(
      screen.getByText(/password must include an uppercase letter/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument()
  })

  it('rejects passwords shorter than eight characters', async () => {
    const user = userEvent.setup()
    renderPage(<Register />, makeAuth(), ['/register'])

    await user.type(screen.getByLabelText('Full name'), 'Aarohi Sharma')
    await user.type(screen.getByLabelText('Username'), 'aarohi.sharma')
    await user.type(screen.getByLabelText('Email address'), 'aarohi@example.com')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.type(screen.getByLabelText('Confirm password'), 'short')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(
      screen.getByText(/password must be at least 8 characters/i),
    ).toBeInTheDocument()
  })

  it('requires the women-only declaration before showing the login form', async () => {
    const user = userEvent.setup()
    renderPage(<Login />, makeAuth(), ['/login'])

    expect(
      screen.getByRole('heading', {
        name: 'Safe Miles – Women-Only Travel',
      }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Email address')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /continue to login/i }))
    expect(
      screen.getByText(
        /please acknowledge the women-only travel declaration before continuing/i,
      ),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Email address')).not.toBeInTheDocument()

    await acknowledgeWomenOnlyTravel(user)
    expect(screen.getByLabelText('Email address')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
  })

  it('validates the login form', async () => {
    const user = userEvent.setup()
    renderPage(<Login />, makeAuth(), ['/login'])
    await acknowledgeWomenOnlyTravel(user)

    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
  })

  it('toggles password visibility on the login form', async () => {
    const user = userEvent.setup()
    renderPage(<Login />, makeAuth(), ['/login'])
    await acknowledgeWomenOnlyTravel(user)

    const passwordInput = screen.getByLabelText('Password')
    expect(passwordInput).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: /show password/i }))
    expect(passwordInput).toHaveAttribute('type', 'text')

    await user.click(screen.getByRole('button', { name: /hide password/i }))
    expect(passwordInput).toHaveAttribute('type', 'password')
  })
})

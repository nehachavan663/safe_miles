import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { Alert } from '../components/Alert'
import { CheckIcon, LockIcon, ShieldIcon, SparklesIcon } from '../components/Icons'
import { PasswordField } from '../components/PasswordField'
import { TextField } from '../components/TextField'
import { WomenOnlyDeclaration } from '../components/WomenOnlyDeclaration'
import { useAuth } from '../hooks/useAuth'
import { getApiErrorMessage } from '../services/api'
import type { LoginFormValues } from '../utils/validation'
import {
  normalizeEmail,
  validateEmail,
  validateLoginForm,
} from '../utils/validation'
import type { FieldErrors } from '../utils/validation'
import {
  acknowledgeWomenOnlyTravel,
  hasAcknowledgedWomenOnlyTravel,
} from '../utils/womenOnlyAcknowledgement'

interface LoginLocationState {
  message?: string
  email?: string
  from?: string
}

const assurances = [
  'Secure, HttpOnly session cookies',
  'Private profile and account details',
  'Smart ride discovery from your dashboard',
]

export default function Login() {
  const location = useLocation()
  const navigate = useNavigate()
  const { login } = useAuth()
  const locationState = (location.state ?? {}) as LoginLocationState

  const [values, setValues] = useState<LoginFormValues>({
    email: locationState.email ?? '',
    password: '',
  })
  const [errors, setErrors] = useState<FieldErrors<LoginFormValues>>({})
  const [serverError, setServerError] = useState('')
  const [notice, setNotice] = useState(locationState.message ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [hasAcknowledged, setHasAcknowledged] = useState(
    hasAcknowledgedWomenOnlyTravel,
  )

  function handleAcknowledge() {
    acknowledgeWomenOnlyTravel()
    setHasAcknowledged(true)
  }

  function setField<K extends keyof LoginFormValues>(
    field: K,
    value: LoginFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function validateField(field: keyof LoginFormValues) {
    let message: string | undefined

    if (field === 'email') {
      message = validateEmail(values.email)
    } else if (!values.password) {
      message = 'Enter your password.'
    }

    setErrors((current) => {
      const next = { ...current }
      if (message) {
        next[field] = message
      } else {
        delete next[field]
      }
      return next
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return

    const nextErrors = validateLoginForm(values)
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      setServerError('')
      return
    }

    setIsSubmitting(true)
    setServerError('')
    setNotice('')

    try {
      await login({
        email: normalizeEmail(values.email),
        password: values.password,
      })
      navigate(locationState.from ?? '/dashboard', { replace: true })
    } catch (error) {
      setServerError(
        getApiErrorMessage(
          error,
          'We could not sign you in. Please try again.',
        ),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!hasAcknowledged) {
    return <WomenOnlyDeclaration onContinue={handleAcknowledge} />
  }

  return (
    <section className="auth-page">
      <div className="site-container auth-grid">
        <div className="auth-card">
          <div className="auth-header">
            <span className="auth-eyebrow">
              <SparklesIcon width={15} height={15} />
              Secure sign-in
            </span>
            <h1 className="auth-title">Sign in</h1>
            <p className="auth-description">Access your Safe Miles dashboard.</p>
          </div>

          <div className="form-stack u-mb-6">
            {locationState.from ? (
              <Alert variant="info">
                Please sign in to continue to your dashboard.
              </Alert>
            ) : null}
            {notice ? <Alert variant="success">{notice}</Alert> : null}
            {serverError ? <Alert variant="error">{serverError}</Alert> : null}
          </div>

          <form onSubmit={handleSubmit} noValidate className="form-stack">
            <TextField
              id="email"
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={values.email}
              onChange={(event) => setField('email', event.target.value)}
              onBlur={() => validateField('email')}
              error={errors.email}
              disabled={isSubmitting}
              required
            />

            <PasswordField
              id="password"
              label="Password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={values.password}
              onChange={(event) => setField('password', event.target.value)}
              onBlur={() => validateField('password')}
              error={errors.password}
              disabled={isSubmitting}
              required
            />

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary btn-lg btn-block"
            >
              {isSubmitting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Signing in…
                </>
              ) : (
                'Sign in'
              )}
            </button>
          </form>

          <p className="auth-switch">
            New to Safe Miles? <Link to="/register">Create an account</Link>
          </p>
        </div>

        <aside className="auth-aside">
          <ShieldIcon width={34} height={34} />
          <h2 className="auth-aside-title">
            Welcome back to your safety circle.
          </h2>
          <p className="auth-aside-text">
            Sign in to manage your profile and keep your account ready for new
            safety features as they become available.
          </p>
          <ul className="auth-list">
            {assurances.map((item) => (
              <li key={item} className="auth-list-item">
                <span className="auth-list-check">
                  <CheckIcon width={13} height={13} />
                </span>
                {item}
              </li>
            ))}
          </ul>
          <div className="auth-note">
            <LockIcon width={16} height={16} className="u-mb-4" />
            Your session is stored in an HttpOnly cookie and expires
            automatically. Your password is never kept in the browser.
          </div>
        </aside>
      </div>
    </section>
  )
}

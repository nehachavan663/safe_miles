import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { Alert } from '../components/Alert'
import { CheckIcon, LockIcon, ShieldIcon, SparklesIcon } from '../components/Icons'
import { PasswordField } from '../components/PasswordField'
import { TextField } from '../components/TextField'
import { useAuth } from '../hooks/useAuth'
import { getApiErrorMessage } from '../services/api'
import type { RegisterFormValues } from '../utils/validation'
import {
  GENDER_OPTIONS,
  getPasswordRequirements,
  normalizeEmail,
  normalizeFullName,
  normalizeUsername,
  validateConfirmPassword,
  validateEmail,
  validateFullName,
  validatePassword,
  validateRegisterForm,
  validateRegistrationGender,
  validateUsername,
} from '../utils/validation'
import type { FieldErrors } from '../utils/validation'

const initialValues: RegisterFormValues = {
  fullName: '',
  username: '',
  email: '',
  password: '',
  confirmPassword: '',
  gender: '',
  acceptTerms: false,
}

const benefits = [
  {
    icon: ShieldIcon,
    title: 'Secure by default',
    description: 'Passwords are hashed with Argon2 and never stored in plain text.',
  },
  {
    icon: LockIcon,
    title: 'Private profile',
    description: 'Your account details are only available inside your dashboard.',
  },
  {
    icon: SparklesIcon,
    title: 'Ready for matching',
    description: 'Your profile will be ready when women-only matching launches.',
  },
]

export default function Register() {
  const [values, setValues] = useState<RegisterFormValues>(initialValues)
  const [errors, setErrors] = useState<FieldErrors<RegisterFormValues>>({})
  const [serverError, setServerError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { register } = useAuth()
  const navigate = useNavigate()

  const requirements = getPasswordRequirements(values.password)
  const metCount = requirements.filter((requirement) => requirement.met).length
  const strengthPercent = Math.round(
    (metCount / Math.max(requirements.length, 1)) * 100,
  )
  const strengthClass =
    metCount >= 4 ? 'is-strong' : metCount >= 2 ? 'is-fair' : ''
  const strengthLabel =
    metCount === 0
      ? 'Start typing'
      : metCount >= 4
        ? 'Strong'
        : metCount >= 2
          ? 'Getting there'
          : 'Needs work'

  function setField<K extends keyof RegisterFormValues>(
    field: K,
    value: RegisterFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function validateField(field: keyof RegisterFormValues) {
    let message: string | undefined

    switch (field) {
      case 'fullName':
        message = validateFullName(values.fullName)
        break
      case 'username':
        message = validateUsername(values.username)
        break
      case 'email':
        message = validateEmail(values.email)
        break
      case 'password':
        message = validatePassword(values.password)
        break
      case 'confirmPassword':
        message = validateConfirmPassword(
          values.password,
          values.confirmPassword,
        )
        break
      case 'gender':
        message = validateRegistrationGender(values.gender)
        break
      case 'acceptTerms':
        if (!values.acceptTerms) {
          message = 'Please accept the terms and privacy notice.'
        }
        break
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

    const nextErrors = validateRegisterForm(values)
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      setServerError('')
      return
    }

    setIsSubmitting(true)
    setServerError('')

    try {
      await register({
        full_name: normalizeFullName(values.fullName),
        username: normalizeUsername(values.username),
        email: normalizeEmail(values.email),
        password: values.password,
        confirm_password: values.confirmPassword,
        gender: values.gender,
        accept_terms: values.acceptTerms,
      })

      navigate('/login', {
        replace: true,
        state: {
          message:
            'Your account has been created. Sign in to open your dashboard.',
          email: normalizeEmail(values.email),
        },
      })
    } catch (error) {
      setServerError(
        getApiErrorMessage(
          error,
          'We could not create your account. Please try again.',
        ),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="auth-page">
      <div className="site-container auth-grid">
        <div className="auth-card">
          <div className="auth-header">
            <span className="auth-eyebrow">
              <SparklesIcon width={15} height={15} />
              Create account
            </span>
            <h1 className="auth-title">Join Safe Miles</h1>
            <p className="auth-description">
              Build your private profile today and start discovering women-only
              rides from your dashboard.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="form-stack">
            {serverError ? <Alert variant="error">{serverError}</Alert> : null}

            <TextField
              id="full-name"
              label="Full name"
              type="text"
              autoComplete="name"
              placeholder="Your full name"
              value={values.fullName}
              onChange={(event) => setField('fullName', event.target.value)}
              onBlur={() => validateField('fullName')}
              error={errors.fullName}
              disabled={isSubmitting}
              required
            />

            <TextField
              id="username"
              label="Username"
              type="text"
              autoComplete="username"
              placeholder="e.g. aarohi.sharma"
              value={values.username}
              onChange={(event) => setField('username', event.target.value)}
              onBlur={() => validateField('username')}
              error={errors.username}
              hint="3–30 characters. Letters, numbers, underscores and periods."
              disabled={isSubmitting}
              required
            />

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

            <div className="field">
              <label className="field-label" htmlFor="gender">
                Gender
              </label>
              <select
                id="gender"
                className={`field-input${errors.gender ? ' has-error' : ''}`.trim()}
                value={values.gender}
                onChange={(event) => setField('gender', event.target.value)}
                onBlur={() => validateField('gender')}
                disabled={isSubmitting}
                aria-invalid={errors.gender ? 'true' : undefined}
                aria-describedby={errors.gender ? 'gender-error' : undefined}
                required
              >
                <option value="">Select gender</option>
                {GENDER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="field-hint">
                Safe Miles is currently available only to women. Your gender is
                self-declared and is not verified.
              </p>
              {errors.gender ? (
                <p id="gender-error" role="alert" className="field-error">
                  {errors.gender}
                </p>
              ) : null}
            </div>

            <div className="form-grid">
              <PasswordField
                id="password"
                label="Password"
                autoComplete="new-password"
                placeholder="Create a password"
                value={values.password}
                onChange={(event) => setField('password', event.target.value)}
                onBlur={() => validateField('password')}
                error={errors.password}
                disabled={isSubmitting}
                required
              />
              <PasswordField
                id="confirm-password"
                label="Confirm password"
                autoComplete="new-password"
                placeholder="Repeat password"
                value={values.confirmPassword}
                onChange={(event) =>
                  setField('confirmPassword', event.target.value)
                }
                onBlur={() => validateField('confirmPassword')}
                error={errors.confirmPassword}
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="password-strength">
              <div className="password-strength-head">
                <span>Password strength</span>
                <span>{strengthLabel}</span>
              </div>
              <div className="password-strength-track">
                <div
                  className={`password-strength-fill ${strengthClass}`.trim()}
                  style={{ width: `${strengthPercent}%` }}
                />
              </div>
              <ul className="password-requirements">
                {requirements.map((requirement) => (
                  <li
                    key={requirement.label}
                    className={`password-requirement ${
                      requirement.met ? 'is-met' : ''
                    }`.trim()}
                  >
                    <span className="password-requirement-mark">
                      {requirement.met ? (
                        <CheckIcon width={10} height={10} />
                      ) : (
                        <span className="password-requirement-dot" />
                      )}
                    </span>
                    {requirement.label}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={values.acceptTerms}
                  onChange={(event) =>
                    setField('acceptTerms', event.target.checked)
                  }
                  onBlur={() => validateField('acceptTerms')}
                  disabled={isSubmitting}
                  aria-invalid={errors.acceptTerms ? true : undefined}
                  aria-describedby={
                    errors.acceptTerms ? 'accept-terms-error' : undefined
                  }
                  className="checkbox-input"
                />
                <span>
                  I accept the Safe Miles terms of service and privacy notice.
                </span>
              </label>
              {errors.acceptTerms ? (
                <p id="accept-terms-error" role="alert" className="field-error">
                  {errors.acceptTerms}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary btn-lg btn-block"
            >
              {isSubmitting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Creating account…
                </>
              ) : (
                'Create account'
              )}
            </button>
          </form>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>

        <aside className="auth-aside">
          <span className="badge badge-primary">
            <ShieldIcon width={13} height={13} />
            Secure account setup
          </span>
          <h2 className="auth-aside-title">
            A safer journey starts with a secure profile.
          </h2>
          <p className="auth-aside-text">
            Your credentials are protected, your profile stays private, and ride
            discovery is available from your dashboard.
          </p>

          <div className="form-stack u-mt-8">
            {benefits.map((benefit) => (
              <div key={benefit.title} className="u-flex u-gap-3">
                <span className="auth-list-check">
                  <benefit.icon width={17} height={17} />
                </span>
                <div>
                  <p className="auth-aside-item-title">{benefit.title}</p>
                  <p className="auth-aside-text u-mt-2">
                    {benefit.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="auth-note">
            Browse women-only rides or offer your own journey from your
            dashboard.
          </div>
        </aside>
      </div>
    </section>
  )
}

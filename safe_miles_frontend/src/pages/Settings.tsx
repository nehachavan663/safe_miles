import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../components/Alert'
import {
  BellIcon,
  CheckIcon,
  LockIcon,
  MailIcon,
  MapPinIcon,
  MoonIcon,
  SettingsIcon,
  ShieldIcon,
  SunIcon,
  UsersIcon,
} from '../components/Icons'
import { PasswordField } from '../components/PasswordField'
import { TextField } from '../components/TextField'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'
import { useToast } from '../hooks/useToast'
import { getApiErrorMessage } from '../services/api'
import { fetchTrustedContacts } from '../services/safety'
import {
  changeEmail,
  changePassword,
  fetchUserPreferences,
  updateUserPreferences,
} from '../services/settings'
import type {
  TrustedContact,
  UserPreferences,
  UserPreferencesUpdate,
} from '../types'
import {
  normalizeEmail,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
} from '../utils/validation'

const preferenceKeys: (keyof UserPreferences)[] = [
  'booking_notifications',
  'ride_notifications',
  'trip_notifications',
  'allow_trip_location_sharing',
]

interface EmailFormValues {
  email: string
  currentPassword: string
}

interface EmailFormErrors {
  email?: string
  currentPassword?: string
}

interface PasswordFormValues {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

interface PasswordFormErrors {
  currentPassword?: string
  newPassword?: string
  confirmPassword?: string
}

const emptyEmailForm: EmailFormValues = { email: '', currentPassword: '' }
const emptyPasswordForm: PasswordFormValues = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
}

function isDirty(
  current: UserPreferences | null,
  draft: UserPreferences | null,
): boolean {
  if (current === null || draft === null) return false
  return preferenceKeys.some((key) => current[key] !== draft[key])
}

export default function Settings() {
  const { user, refreshUser } = useAuth()
  const { theme, setTheme } = useTheme()
  const { notify } = useToast()

  const [preferences, setPreferences] = useState<UserPreferences | null>(null)
  const [draft, setDraft] = useState<UserPreferences | null>(null)
  const [preferencesLoading, setPreferencesLoading] = useState(true)
  const [preferencesSaving, setPreferencesSaving] = useState(false)
  const [preferencesError, setPreferencesError] = useState('')
  const [contacts, setContacts] = useState<TrustedContact[]>([])

  const [emailValues, setEmailValues] = useState(emptyEmailForm)
  const [emailErrors, setEmailErrors] = useState<EmailFormErrors>({})
  const [emailError, setEmailError] = useState('')
  const [emailSuccess, setEmailSuccess] = useState('')
  const [emailSaving, setEmailSaving] = useState(false)

  const [passwordValues, setPasswordValues] = useState(emptyPasswordForm)
  const [passwordErrors, setPasswordErrors] = useState<PasswordFormErrors>({})
  const [passwordError, setPasswordError] = useState('')
  const [passwordSuccess, setPasswordSuccess] = useState('')
  const [passwordSaving, setPasswordSaving] = useState(false)

  useEffect(() => {
    let isActive = true

    fetchUserPreferences()
      .then((items) => {
        if (!isActive) return
        setPreferences(items)
        setDraft(items)
        setPreferencesError('')
      })
      .catch((error) => {
        if (!isActive) return
        setPreferencesError(
          getApiErrorMessage(error, 'Could not load your preferences.'),
        )
      })
      .finally(() => {
        if (isActive) setPreferencesLoading(false)
      })

    fetchTrustedContacts()
      .then((items) => {
        if (isActive) setContacts(items)
      })
      .catch(() => undefined)

    return () => {
      isActive = false
    }
  }, [])

  const hasChanges = useMemo(
    () => isDirty(preferences, draft),
    [preferences, draft],
  )

  if (!user) {
    return null
  }

  const currentEmail = user.email

  function setPreference(key: keyof UserPreferences, value: boolean) {
    setDraft((current) => (current ? { ...current, [key]: value } : current))
    setPreferencesError('')
  }

  async function handleSavePreferences() {
    if (!draft || !hasChanges || preferencesSaving) return
    const payload: UserPreferencesUpdate = {}
    for (const key of preferenceKeys) {
      if (preferences?.[key] !== draft[key]) {
        payload[key] = draft[key]
      }
    }

    setPreferencesSaving(true)
    setPreferencesError('')
    try {
      const updated = await updateUserPreferences(payload)
      setPreferences(updated)
      setDraft(updated)
      notify('Preferences saved.', 'success')
    } catch (error) {
      setPreferencesError(
        getApiErrorMessage(error, 'Could not save your preferences.'),
      )
    } finally {
      setPreferencesSaving(false)
    }
  }

  function setEmailValue(field: keyof EmailFormValues, value: string) {
    setEmailValues((current) => ({ ...current, [field]: value }))
    setEmailErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
    setEmailError('')
    setEmailSuccess('')
  }

  async function handleEmailChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (emailSaving) return

    const errors: EmailFormErrors = {}
    const emailValidation = validateEmail(emailValues.email)
    if (emailValidation) errors.email = emailValidation
    if (!emailValues.currentPassword) {
      errors.currentPassword = 'Enter your current password.'
    }
    if (normalizeEmail(emailValues.email) === currentEmail) {
      errors.email = 'Enter a different email address.'
    }
    if (Object.keys(errors).length > 0) {
      setEmailErrors(errors)
      return
    }

    setEmailSaving(true)
    setEmailError('')
    setEmailSuccess('')
    try {
      await changeEmail({
        new_email: normalizeEmail(emailValues.email),
        current_password: emailValues.currentPassword,
      })
      await refreshUser()
      setEmailValues(emptyEmailForm)
      setEmailSuccess('Your email address has been updated.')
      notify('Email address updated.', 'success')
    } catch (error) {
      setEmailError(
        getApiErrorMessage(error, 'Could not update your email address.'),
      )
    } finally {
      setEmailSaving(false)
    }
  }

  function setPasswordValue(field: keyof PasswordFormValues, value: string) {
    setPasswordValues((current) => ({ ...current, [field]: value }))
    setPasswordErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
    setPasswordError('')
    setPasswordSuccess('')
  }

  async function handlePasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (passwordSaving) return

    const errors: PasswordFormErrors = {}
    if (!passwordValues.currentPassword) {
      errors.currentPassword = 'Enter your current password.'
    }
    const passwordValidation = validatePassword(passwordValues.newPassword)
    if (passwordValidation) errors.newPassword = passwordValidation
    const confirmValidation = validateConfirmPassword(
      passwordValues.newPassword,
      passwordValues.confirmPassword,
    )
    if (confirmValidation) errors.confirmPassword = confirmValidation
    if (Object.keys(errors).length > 0) {
      setPasswordErrors(errors)
      return
    }

    setPasswordSaving(true)
    setPasswordError('')
    setPasswordSuccess('')
    try {
      await changePassword({
        current_password: passwordValues.currentPassword,
        new_password: passwordValues.newPassword,
        confirm_password: passwordValues.confirmPassword,
      })
      setPasswordValues(emptyPasswordForm)
      setPasswordSuccess(
        'Your password has been changed. Use it the next time you sign in.',
      )
      notify('Password changed.', 'success')
    } catch (error) {
      setPasswordError(
        getApiErrorMessage(error, 'Could not change your password.'),
      )
    } finally {
      setPasswordSaving(false)
    }
  }

  return (
    <section className="settings-page">
      <header className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">
            <SettingsIcon width={14} height={14} />
            Preferences
          </span>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Manage your account security, notifications and live-location
            privacy. Safety alerts always stay available.
          </p>
        </div>
      </header>

      {preferencesError && !draft ? (
        <Alert variant="error">{preferencesError}</Alert>
      ) : null}

      <div className="settings-grid">
        <div className="settings-stack">
          <section className="card" aria-labelledby="settings-account-title">
            <div className="card-header">
              <div>
                <h2 className="card-title" id="settings-account-title">
                  Account and security
                </h2>
                <p className="card-description">
                  Update your sign-in email or password. Your email is never
                  shown to other members.
                </p>
              </div>
              <LockIcon width={20} height={20} />
            </div>

            <div className="form-stack u-mt-5">
              <div className="settings-summary">
                <div className="settings-summary-row">
                  <MailIcon width={16} height={16} />
                  <span>
                    <strong>{user.email}</strong>
                    <br />
                    Current sign-in email
                  </span>
                </div>
                <div className="settings-summary-row">
                  <UsersIcon width={16} height={16} />
                  <span>
                    Profile details such as your name, username and phone are
                    managed in{' '}
                    <Link to="/profile">My Profile</Link>.
                  </span>
                </div>
              </div>

              <form
                className="form-stack settings-divider"
                onSubmit={handleEmailChange}
                noValidate
                aria-label="Change email address"
              >
                <h3 className="card-title">Change email</h3>
                {emailError ? <Alert variant="error">{emailError}</Alert> : null}
                {emailSuccess ? (
                  <Alert variant="success">{emailSuccess}</Alert>
                ) : null}
                <TextField
                  id="settings-email"
                  label="New email address"
                  type="email"
                  autoComplete="email"
                  value={emailValues.email}
                  onChange={(event) =>
                    setEmailValue('email', event.target.value)
                  }
                  error={emailErrors.email}
                  disabled={emailSaving}
                />
                <PasswordField
                  id="settings-email-password"
                  label="Current password"
                  autoComplete="current-password"
                  value={emailValues.currentPassword}
                  onChange={(event) =>
                    setEmailValue('currentPassword', event.target.value)
                  }
                  error={emailErrors.currentPassword}
                  disabled={emailSaving}
                  hint="Required to confirm a sign-in email change."
                />
                <div>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={emailSaving}
                  >
                    {emailSaving ? 'Updating…' : 'Update email'}
                  </button>
                </div>
              </form>

              <form
                className="form-stack settings-divider"
                onSubmit={handlePasswordChange}
                noValidate
                aria-label="Change password"
              >
                <h3 className="card-title">Change password</h3>
                {passwordError ? (
                  <Alert variant="error">{passwordError}</Alert>
                ) : null}
                {passwordSuccess ? (
                  <Alert variant="success">{passwordSuccess}</Alert>
                ) : null}
                <PasswordField
                  id="settings-current-password"
                  label="Current password"
                  autoComplete="current-password"
                  value={passwordValues.currentPassword}
                  onChange={(event) =>
                    setPasswordValue('currentPassword', event.target.value)
                  }
                  error={passwordErrors.currentPassword}
                  disabled={passwordSaving}
                />
                <PasswordField
                  id="settings-new-password"
                  label="New password"
                  autoComplete="new-password"
                  value={passwordValues.newPassword}
                  onChange={(event) =>
                    setPasswordValue('newPassword', event.target.value)
                  }
                  error={passwordErrors.newPassword}
                  disabled={passwordSaving}
                  hint="At least 8 characters with uppercase, lowercase, a number and a special character."
                />
                <PasswordField
                  id="settings-confirm-password"
                  label="Confirm new password"
                  autoComplete="new-password"
                  value={passwordValues.confirmPassword}
                  onChange={(event) =>
                    setPasswordValue('confirmPassword', event.target.value)
                  }
                  error={passwordErrors.confirmPassword}
                  disabled={passwordSaving}
                />
                <div>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={passwordSaving}
                  >
                    {passwordSaving ? 'Changing…' : 'Change password'}
                  </button>
                </div>
              </form>
            </div>
          </section>

          <section className="card" aria-labelledby="settings-notifications-title">
            <div className="card-header">
              <div>
                <h2 className="card-title" id="settings-notifications-title">
                  Notifications
                </h2>
                <p className="card-description">
                  Choose which in-app updates you receive. These preferences are
                  enforced by the notification service.
                </p>
              </div>
              <BellIcon width={20} height={20} />
            </div>

            {preferencesLoading ? (
              <div className="loading-row u-mt-5">
                <span className="spinner" aria-hidden="true" />
                Loading preferences…
              </div>
            ) : draft ? (
              <div className="form-stack u-mt-5">
                <label className="settings-toggle-row">
                  <span className="settings-toggle-copy">
                    <strong>Booking and ride requests</strong>
                    <p>
                      Request submitted, approved, rejected, withdrawn and
                      cancelled updates.
                    </p>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.booking_notifications}
                    onChange={(event) =>
                      setPreference(
                        'booking_notifications',
                        event.target.checked,
                      )
                    }
                    disabled={preferencesSaving}
                  />
                </label>

                <label className="settings-toggle-row">
                  <span className="settings-toggle-copy">
                    <strong>Ride updates</strong>
                    <p>Changes when a published ride is cancelled.</p>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.ride_notifications}
                    onChange={(event) =>
                      setPreference('ride_notifications', event.target.checked)
                    }
                    disabled={preferencesSaving}
                  />
                </label>

                <label className="settings-toggle-row">
                  <span className="settings-toggle-copy">
                    <strong>Trip status</strong>
                    <p>Trip started and trip completed updates.</p>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.trip_notifications}
                    onChange={(event) =>
                      setPreference('trip_notifications', event.target.checked)
                    }
                    disabled={preferencesSaving}
                  />
                </label>

                <Alert variant="info">
                  SOS alerts and trusted-contact safety notifications cannot be
                  disabled.
                </Alert>
              </div>
            ) : (
              <p className="field-hint u-mt-4">
                Preferences are unavailable right now. Try reloading the page.
              </p>
            )}
          </section>

          <section className="card" aria-labelledby="settings-privacy-title">
            <div className="card-header">
              <div>
                <h2 className="card-title" id="settings-privacy-title">
                  Privacy
                </h2>
                <p className="card-description">
                  Control whether live locations you share during a trip are
                  visible to other participants.
                </p>
              </div>
              <MapPinIcon width={20} height={20} />
            </div>

            {draft ? (
              <div className="form-stack u-mt-5">
                <label className="settings-toggle-row">
                  <span className="settings-toggle-copy">
                    <strong>Allow live trip location sharing</strong>
                    <p>
                      When off, your location cannot be submitted for a trip and
                      previous trip locations are hidden from participants. SOS
                      alerts can still attach the location you explicitly
                      capture.
                    </p>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.allow_trip_location_sharing}
                    onChange={(event) =>
                      setPreference(
                        'allow_trip_location_sharing',
                        event.target.checked,
                      )
                    }
                    disabled={preferencesSaving}
                  />
                </label>
                <div>
                  <Link className="btn btn-secondary" to="/safety">
                    Open Safety Center
                  </Link>
                </div>
              </div>
            ) : (
              <p className="field-hint u-mt-4">
                Privacy preferences are unavailable right now.
              </p>
            )}
          </section>

          {draft ? (
            <section className="settings-save-bar" aria-label="Save preferences">
              <div>
                <p className="field-hint">
                  Notification and privacy changes are saved together.
                </p>
                {preferencesError ? (
                  <Alert variant="error">{preferencesError}</Alert>
                ) : null}
              </div>
              <div className="u-flex u-flex-wrap u-gap-3 u-items-center">
                {hasChanges ? (
                  <p className="field-hint">You have unsaved changes.</p>
                ) : null}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleSavePreferences()}
                  disabled={!hasChanges || preferencesSaving}
                >
                  {preferencesSaving ? 'Saving…' : 'Save preferences'}
                </button>
              </div>
            </section>
          ) : null}
        </div>

        <aside className="settings-stack">
          <section className="card" aria-labelledby="settings-appearance-title">
            <div className="card-header">
              <div>
                <h2 className="card-title" id="settings-appearance-title">
                  Appearance
                </h2>
                <p className="card-description">
                  Your theme is saved on this device.
                </p>
              </div>
              {theme === 'dark' ? (
                <MoonIcon width={20} height={20} />
              ) : (
                <SunIcon width={20} height={20} />
              )}
            </div>
            <div className="settings-theme-options u-mt-5">
              <button
                type="button"
                className={`btn ${
                  theme === 'light' ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
              >
                <SunIcon width={16} height={16} />
                Light
              </button>
              <button
                type="button"
                className={`btn ${
                  theme === 'dark' ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
              >
                <MoonIcon width={16} height={16} />
                Dark
              </button>
            </div>
          </section>

          <section className="card" aria-labelledby="settings-sos-title">
            <div className="card-header">
              <div>
                <h2 className="card-title" id="settings-sos-title">
                  SOS readiness
                </h2>
                <p className="card-description">
                  Check your emergency contacts before you need them.
                </p>
              </div>
              <ShieldIcon width={20} height={20} />
            </div>
            <div className="settings-summary u-mt-5">
              <div className="settings-summary-row">
                <UsersIcon width={16} height={16} />
                <span>
                  <strong>
                    {contacts.length} trusted contact
                    {contacts.length === 1 ? '' : 's'}
                  </strong>
                  <br />
                  {contacts.length > 0
                    ? contacts.map((contact) => contact.name).join(', ')
                    : 'Add at least one contact before an emergency.'}
                </span>
              </div>
              <div className="settings-summary-row">
                <CheckIcon width={16} height={16} />
                <span>
                  SOS alerts cannot be muted. Trusted contacts are notified when
                  delivery is enabled.
                </span>
              </div>
            </div>
            <div className="u-flex u-flex-wrap u-gap-2 u-mt-5">
              <Link className="btn btn-secondary" to="/trusted-contacts">
                Manage contacts
              </Link>
              <Link className="btn btn-danger" to="/safety/sos">
                Open SOS
              </Link>
            </div>
          </section>

          <section className="card" aria-labelledby="settings-data-title">
            <div className="card-header">
              <div>
                <h2 className="card-title" id="settings-data-title">
                  Account and data
                </h2>
                <p className="card-description">
                  Account deletion is not available in this version. Contact an
                  administrator if you need your account reviewed.
                </p>
              </div>
            </div>
            <div className="u-mt-5">
              <p className="field-hint">
                Safe Miles keeps your account until an administrator removes it
                so trip, safety and emergency records stay accurate.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </section>
  )
}

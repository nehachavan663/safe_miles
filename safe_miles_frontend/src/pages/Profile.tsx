import { useState } from 'react'
import type { FormEvent } from 'react'

import { Alert } from '../components/Alert'
import {
  CalendarIcon,
  CheckIcon,
  LockIcon,
  MailIcon,
  PhoneIcon,
  ShieldIcon,
  UserIcon,
} from '../components/Icons'
import { TextField } from '../components/TextField'
import { useAuth } from '../hooks/useAuth'
import { getApiErrorMessage } from '../services/api'
import { formatDate, getInitials } from '../utils/format'
import {
  GENDER_OPTIONS,
  normalizeFullName,
  normalizeUsername,
  validateDateOfBirth,
  validateFullName,
  validatePhone,
  validateUsername,
} from '../utils/validation'

interface ProfileFormValues {
  fullName: string
  username: string
  phone: string
  gender: string
  dateOfBirth: string
}

interface ProfileFormErrors {
  fullName?: string
  username?: string
  phone?: string
  dateOfBirth?: string
}

export default function Profile() {
  const { user, updateProfile } = useAuth()

  const [values, setValues] = useState<ProfileFormValues>({
    fullName: user?.full_name ?? '',
    username: user?.username ?? '',
    phone: user?.phone ?? '',
    gender: user?.gender ?? '',
    dateOfBirth: user?.date_of_birth ?? '',
  })
  const [errors, setErrors] = useState<ProfileFormErrors>({})
  const [serverError, setServerError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  if (!user) {
    return null
  }

  const isDirty =
    values.fullName !== user.full_name ||
    values.username !== user.username ||
    values.phone !== (user.phone ?? '') ||
    values.gender !== (user.gender ?? '') ||
    values.dateOfBirth !== (user.date_of_birth ?? '')
  const initials = getInitials(user.full_name)
  const roleLabel = user.role === 'admin' ? 'Administrator' : 'Account member'

  function setField(field: keyof ProfileFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => {
      if (!current[field as keyof ProfileFormErrors]) return current
      const next = { ...current }
      delete next[field as keyof ProfileFormErrors]
      return next
    })
    setSuccessMessage('')
  }

  function validateField(field: keyof ProfileFormErrors) {
    let message: string | undefined
    if (field === 'fullName') message = validateFullName(values.fullName)
    if (field === 'username') message = validateUsername(values.username)
    if (field === 'phone') message = validatePhone(values.phone)
    if (field === 'dateOfBirth') {
      message = validateDateOfBirth(values.dateOfBirth)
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
    console.log('PROFILE handleSubmit', values.gender, user?.gender, 'isDirty', isDirty)
    event.preventDefault()
    if (isSaving || !isDirty) return

    const nextErrors: ProfileFormErrors = {}
    const fullNameError = validateFullName(values.fullName)
    const usernameError = validateUsername(values.username)
    const phoneError = validatePhone(values.phone)
    const dateOfBirthError = validateDateOfBirth(values.dateOfBirth)
    if (fullNameError) nextErrors.fullName = fullNameError
    if (usernameError) nextErrors.username = usernameError
    if (phoneError) nextErrors.phone = phoneError
    if (dateOfBirthError) nextErrors.dateOfBirth = dateOfBirthError

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      setSuccessMessage('')
      return
    }

    setIsSaving(true)
    setServerError('')
    setSuccessMessage('')

    try {
      const payload: {
        full_name: string
        username: string
        phone?: string | null
        gender?: string | null
        date_of_birth?: string | null
      } = {
        full_name: normalizeFullName(values.fullName),
        username: normalizeUsername(values.username),
      }

      if (values.phone !== (user?.phone ?? '')) {
        payload.phone = values.phone.trim() ? values.phone.trim() : null
      }
      if (values.gender !== (user?.gender ?? '')) {
        payload.gender = values.gender || null
      }
      if (values.dateOfBirth !== (user?.date_of_birth ?? '')) {
        payload.date_of_birth = values.dateOfBirth || null
      }

      console.log('PROFILE about to updateProfile', updateProfile.toString())
      const updated = await updateProfile(payload).then(r=>{console.log('THEN', r.gender); return r;}).catch(e=>{console.log('CATCH', e); throw e;})
      console.log('PROFILE updateProfile done')
      setValues({
        fullName: updated.full_name,
        username: updated.username,
        phone: updated.phone ?? '',
        gender: updated.gender ?? '',
        dateOfBirth: updated.date_of_birth ?? '',
      })
      setSuccessMessage('Your profile has been updated.')
    } catch (error) {
      setServerError(
        getApiErrorMessage(
          error,
          'We could not save your profile. Please try again.',
        ),
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div>
      <div className="page-header">
        <span className="page-eyebrow">
          <UserIcon width={14} height={14} />
          My Profile
        </span>
        <h1 className="page-title">Profile details</h1>
        <p className="page-description">
          Keep your name, username and travel-safety details up to date. These
          details are stored securely in PostgreSQL.
        </p>
      </div>

      <div className="profile-header u-mt-6">
        <div className="profile-identity">
          <span className="avatar avatar-lg">{initials}</span>
          <div className="profile-meta">
            <p className="profile-name">{user.full_name}</p>
            <p className="profile-username">@{user.username}</p>
            <p className="profile-email">{user.email}</p>
          </div>
        </div>
        <div className="u-flex u-items-center u-gap-3">
          <span className="status-pill">
            <span className="status-dot status-dot-success" />
            {user.is_active ? 'Active' : 'Inactive'}
          </span>
          <span className="badge badge-neutral">{roleLabel}</span>
        </div>
      </div>

      <div className="profile-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Editable information</h2>
              <p className="card-description">
                Update the details connected to your Safe Miles account.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="form-stack u-mt-5">
            {serverError ? <Alert variant="error">{serverError}</Alert> : null}
            {successMessage ? (
              <Alert variant="success" title="Saved">
                {successMessage}
              </Alert>
            ) : null}

            <div className="form-grid">
              <TextField
                id="full-name"
                label="Full name"
                type="text"
                autoComplete="name"
                value={values.fullName}
                onChange={(event) => setField('fullName', event.target.value)}
                onBlur={() => validateField('fullName')}
                error={errors.fullName}
                disabled={isSaving}
                required
              />

              <TextField
                id="username"
                label="Username"
                type="text"
                autoComplete="username"
                value={values.username}
                onChange={(event) => setField('username', event.target.value)}
                onBlur={() => validateField('username')}
                error={errors.username}
                hint="Changing your username checks availability before saving."
                disabled={isSaving}
                required
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="phone">
                Phone number
              </label>
              <div className="field-control">
                <input
                  id="phone"
                  type="tel"
                  autoComplete="tel"
                  className={`field-input${errors.phone ? ' has-error' : ''}`.trim()}
                  value={values.phone}
                  onChange={(event) => setField('phone', event.target.value)}
                  onBlur={() => validateField('phone')}
                  disabled={isSaving}
                  placeholder="+1 555 010 4455"
                  aria-invalid={errors.phone ? 'true' : undefined}
                />
              </div>
              {errors.phone ? (
                <p className="field-error">{errors.phone}</p>
              ) : (
                <p className="field-hint">
                  Optional. Used only for safety and trip coordination.
                </p>
              )}
            </div>

            <div className="form-grid">
              <div className="field">
                <label className="field-label" htmlFor="gender">
                  Gender
                </label>
                <select
                  id="gender"
                  className="field-input"
                  value={values.gender}
                  onChange={(event) => setField('gender', event.target.value)}
                  disabled={isSaving}
                >
                  <option value="">Select gender</option>
                  {GENDER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="date-of-birth">
                  Date of birth
                </label>
                <input
                  id="date-of-birth"
                  type="date"
                  autoComplete="bday"
                  className={`field-input${errors.dateOfBirth ? ' has-error' : ''}`.trim()}
                  value={values.dateOfBirth}
                  onChange={(event) =>
                    setField('dateOfBirth', event.target.value)
                  }
                  onBlur={() => validateField('dateOfBirth')}
                  disabled={isSaving}
                  aria-invalid={errors.dateOfBirth ? 'true' : undefined}
                />
                {errors.dateOfBirth ? (
                  <p className="field-error">{errors.dateOfBirth}</p>
                ) : (
                  <p className="field-hint">
                    Optional. You must be at least 18 to travel with Safe Miles.
                  </p>
                )}
              </div>
            </div>

            <TextField
              id="email"
              label="Email address"
              type="email"
              value={user.email}
              readOnly
              disabled
              hint="Email changes are disabled to keep your account secure."
              endAdornment={<LockIcon width={16} height={16} />}
            />

            <div className="profile-actions">
              <p className="profile-actions-note">
                Changes are saved immediately to your account.
              </p>
              <button
                type="submit"
                disabled={isSaving || !isDirty}
                className="btn btn-primary"
              >
                {isSaving ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    Saving…
                  </>
                ) : (
                  <>
                    <CheckIcon width={16} height={16} />
                    Save changes
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        <div className="profile-side">
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Account information</h2>
                <p className="card-description">
                  Read-only details about your account.
                </p>
              </div>
              <ShieldIcon width={20} height={20} />
            </div>

            <dl className="info-list">
              <div className="info-row">
                <dt className="info-label">
                  <MailIcon width={13} height={13} />
                  Email
                </dt>
                <dd className="info-value">{user.email}</dd>
              </div>
              <div className="info-row">
                <dt className="info-label">
                  <PhoneIcon width={13} height={13} />
                  Phone
                </dt>
                <dd className="info-value">
                  {user.phone ?? 'Not provided'}
                </dd>
              </div>
              <div className="info-row">
                <dt className="info-label">
                  <CalendarIcon width={13} height={13} />
                  Account created
                </dt>
                <dd className="info-value">{formatDate(user.created_at)}</dd>
              </div>
              <div className="info-row">
                <dt className="info-label">Account status</dt>
                <dd className="info-value u-flex u-items-center u-gap-2">
                  <span className="status-dot status-dot-success" />
                  {user.is_active ? 'Active' : 'Inactive'}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  )
}

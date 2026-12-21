import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../components/Alert'
import {
  AlertCircleIcon,
  ArrowRightIcon,
  MapPinIcon,
  PhoneIcon,
  PlusCircleIcon,
  ShieldIcon,
  UsersIcon,
  XIcon,
} from '../components/Icons'
import { TextField } from '../components/TextField'
import { useToast } from '../hooks/useToast'
import { getApiErrorMessage } from '../services/api'
import {
  createEmergencyAlert,
  createTrustedContact,
  fetchActiveEmergencyAlert,
  fetchEmergencyDeliveryConfig,
  fetchEmergencyAlertDeliveries,
  fetchEmergencyAlertLocation,
  fetchMyEmergencyAlerts,
  fetchTrustedContacts,
  resolveEmergencyAlert,
} from '../services/safety'
import { fetchTrips } from '../services/trips'
import type {
  EmergencyAlert,
  EmergencyAlertDetail,
  EmergencyAlertResponse,
  SosDeliveryConfig,
  SosDeliveryRecord,
  SosDeliveryStatus,
  SosLocationInfo,
  Trip,
  TrustedContact,
} from '../types'
import { formatDateTime } from '../utils/format'
import { normalizeAccuracy, normalizeCoordinate } from '../utils/geo'
import { GPS_CONFIG } from '../utils/gpsConfig'
import {
  normalizeFullName,
  validateEmail,
  validateFullName,
  validatePhone,
} from '../utils/validation'

interface SosPosition {
  latitude: number
  longitude: number
  accuracy: number | null
  capturedAt: string
}

function readCurrentPosition(): Promise<SosPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('This browser does not support location sharing.'))
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: normalizeCoordinate(position.coords.latitude),
          longitude: normalizeCoordinate(position.coords.longitude),
          accuracy: Number.isFinite(position.coords.accuracy)
            ? normalizeAccuracy(position.coords.accuracy)
            : null,
          capturedAt: new Date(
            position.timestamp || Date.now(),
          ).toISOString(),
        })
      },
      () => reject(new Error('Location access was denied or unavailable.')),
      GPS_CONFIG.GEOLOCATION_OPTIONS,
    )
  })
}

function tripLabel(trip: Trip): string {
  return `${trip.origin_name} → ${trip.destination_name} · ${formatDateTime(
    trip.departure_time,
  )}`
}

function deliveryLabel(status: string): string {
  return status.replaceAll('_', ' ').replace(/^./, (value) => value.toUpperCase())
}

function deliveryTone(status: SosDeliveryStatus): string {
  if (status === 'accepted' || status === 'sent' || status === 'delivered') {
    return 'badge-live'
  }
  if (status === 'failed' || status === 'undeliverable' || status === 'cancelled') {
    return 'badge-error'
  }
  if (status === 'queued' || status === 'sending' || status === 'retrying') {
    return 'badge-soon'
  }
  return 'badge-neutral'
}

function modeNotice(
  mode: EmergencyAlertResponse['delivery_mode'],
  config?: SosDeliveryConfig | null,
): string {
  if (mode === 'live') {
    if (config && config.delivery_mode === 'live') {
      const providerLabel =
        config.email_provider === 'sendliberty'
          ? 'Sendliberty'
          : config.email_provider === 'resend'
            ? 'Resend'
            : null
      if (!providerLabel) {
        return 'Live mode is enabled, but email delivery requires SOS_EMAIL_PROVIDER=sendliberty or resend on the server.'
      }
      if (!config.email_enabled) {
        return 'Live mode is enabled, but email delivery is turned off on the server (SOS_EMAIL_ENABLED=false).'
      }
      if (!config.email_credentials_configured) {
        return `Live email delivery is turned on, but ${providerLabel} credentials are missing on the server.`
      }
      if (!config.email_delivery_ready) {
        return `Live email delivery via ${providerLabel} is not ready on the server. Check the provider settings.`
      }
      const smsNotice = config.sms_enabled
        ? 'SMS delivery is also enabled.'
        : 'SMS delivery is disabled; only email notifications are sent.'
      return `Live email delivery via ${providerLabel} is configured and enabled for trusted contacts. ${smsNotice} Use this only during a real emergency.`
    }
    return 'Live delivery mode is enabled. Email delivery configuration could not be verified.'
  }
  if (mode === 'mock') {
    return 'Simulation only. Mock providers record messages locally; no real SMS or email is sent.'
  }
  if (mode === 'sandbox') {
    return 'Sandbox providers may accept messages without real-world delivery. Do not rely on them alone.'
  }
  return 'External delivery is disabled on this server. The alert is recorded in the app only.'
}

function contactHasValidEmail(contact: TrustedContact): boolean {
  const email = contact.email?.trim()
  return Boolean(email && validateEmail(email) === undefined)
}

interface DeliveryOutcome {
  variant: 'success' | 'error' | 'info'
  title: string
  message: string
  toast: string
  toastVariant: 'success' | 'error' | 'info'
}

function failureSummary(deliveries: SosDeliveryRecord[]): string {
  const failures = deliveries.filter((delivery) =>
    ['failed', 'undeliverable', 'cancelled'].includes(delivery.status),
  )
  return failures
    .map((delivery) => {
      const reason =
        delivery.failure_reason ??
        delivery.failure_code ??
        'the provider did not accept the delivery'
      return `${delivery.contact_name ?? delivery.channel}: ${reason}`
    })
    .join('; ')
}

function describeDeliveryOutcome(
  response: EmergencyAlertResponse,
  validEmailContacts: number,
): DeliveryOutcome {
  const deliveries = response.deliveries
  const confirmed = deliveries.filter(
    (delivery) => delivery.status === 'delivered',
  ).length
  const accepted = deliveries.filter((delivery) =>
    ['accepted', 'sent', 'delivered'].includes(delivery.status),
  ).length
  const failures = failureSummary(deliveries)

  switch (response.external_delivery) {
    case 'delivered':
      return {
        variant: 'success',
        title: 'Emergency email delivery confirmed',
        message: `The email provider confirmed delivery for ${confirmed || accepted} trusted contact(s).`,
        toast: 'Emergency email delivery confirmed.',
        toastVariant: 'success',
      }
    case 'accepted':
      return {
        variant: 'success',
        title: 'SOS alert saved; email accepted by the provider',
        message: `The email provider accepted ${accepted} delivery attempt(s). Delivery is not yet confirmed.`,
        toast: 'SOS alert saved. The email provider accepted the alert.',
        toastVariant: 'success',
      }
    case 'partial':
      return {
        variant: 'error',
        title: 'SOS alert saved; some email deliveries failed',
        message: `${accepted} delivery attempt(s) were accepted, but some failed. ${
          failures || 'Check the delivery list for details.'
        }`,
        toast: 'SOS alert saved, but some email deliveries failed.',
        toastVariant: 'error',
      }
    case 'failed':
      return {
        variant: 'error',
        title: 'SOS alert saved, but email delivery failed',
        message: `The emergency alert record was preserved. ${
          failures || 'The email provider rejected the delivery.'
        }`,
        toast: 'SOS alert saved, but email delivery failed.',
        toastVariant: 'error',
      }
    case 'queued':
      return {
        variant: 'info',
        title: 'SOS alert saved; email delivery queued',
        message:
          'Email delivery is queued or retrying and is not yet confirmed. Refresh the alert status for updates.',
        toast: 'SOS alert saved. Email delivery is queued.',
        toastVariant: 'info',
      }
    case 'unavailable':
      return {
        variant: validEmailContacts > 0 ? 'error' : 'info',
        title: 'SOS alert saved; no email was sent',
        message:
          validEmailContacts > 0
            ? 'The alert was saved, but no email delivery was attempted. Check server email settings, then retry or contact your trusted contacts directly.'
            : 'The alert was saved, but no trusted contact has a valid email address, so no email was sent.',
        toast: 'SOS alert saved, but no email delivery was attempted.',
        toastVariant: validEmailContacts > 0 ? 'error' : 'info',
      }
    default:
      return {
        variant: 'info',
        title: 'SOS alert saved in the app only',
        message:
          'External delivery is disabled on this server. The alert is recorded in the app only.',
        toast: 'SOS alert recorded in the app only.',
        toastVariant: 'info',
      }
  }
}

export default function SosEmergency() {
  const { notify } = useToast()
  const [contacts, setContacts] = useState<TrustedContact[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [rideId, setRideId] = useState('')
  const [message, setMessage] = useState('')
  const [position, setPosition] = useState<SosPosition | null>(null)
  const [activeAlert, setActiveAlert] = useState<EmergencyAlertDetail | null>(
    null,
  )
  const [lastResponse, setLastResponse] =
    useState<EmergencyAlertResponse | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [resolveTarget, setResolveTarget] = useState<
    'resolved' | 'false_alarm' | null
  >(null)
  const [locating, setLocating] = useState(false)
  const [sending, setSending] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [resolving, setResolving] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [locationError, setLocationError] = useState('')
  const [history, setHistory] = useState<EmergencyAlert[]>([])
  const [showAddContact, setShowAddContact] = useState(false)
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [contactError, setContactError] = useState('')
  const [addingContact, setAddingContact] = useState(false)
  const [deliveryConfig, setDeliveryConfig] = useState<SosDeliveryConfig | null>(
    null,
  )
  const sendingRef = useRef(false)

  const activeTrips = useMemo(
    () => trips.filter((trip) => trip.status === 'in_progress'),
    [trips],
  )
  const emailContacts = useMemo(
    () => contacts.filter(contactHasValidEmail),
    [contacts],
  )

  const loadActiveAlert = useCallback(async () => {
    try {
      setActiveAlert(await fetchActiveEmergencyAlert())
    } catch (loadError) {
      setError(
        getApiErrorMessage(loadError, 'Could not check for an active SOS alert.'),
      )
    }
  }, [])

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await fetchMyEmergencyAlerts())
    } catch {
      setHistory([])
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(async () => {
      const [contactsResult, tripsResult, historyResult, configResult] =
        await Promise.allSettled([
          fetchTrustedContacts(),
          fetchTrips(),
          fetchMyEmergencyAlerts(),
          fetchEmergencyDeliveryConfig(),
        ])
      if (contactsResult.status === 'fulfilled') {
        setContacts(contactsResult.value)
      }
      if (tripsResult.status === 'fulfilled') {
        setTrips(tripsResult.value)
        const inProgress = tripsResult.value.filter(
          (trip) => trip.status === 'in_progress',
        )
        setRideId((current) => current || inProgress[0]?.id || '')
      }
      if (historyResult.status === 'fulfilled') {
        setHistory(historyResult.value)
      }
      if (configResult.status === 'fulfilled') {
        setDeliveryConfig(configResult.value)
      }
      await loadActiveAlert()
    })
  }, [loadActiveAlert])

  useEffect(() => {
    if (activeAlert === null) return
    const timer = window.setInterval(() => {
      void loadActiveAlert()
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [activeAlert, loadActiveAlert])

  useEffect(() => {
    if (!confirming && resolveTarget === null && !showAddContact) return
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key !== 'Escape' ||
        sending ||
        resolving ||
        addingContact
      ) {
        return
      }
      if (resolveTarget !== null) {
        setResolveTarget(null)
      } else if (showAddContact) {
        setShowAddContact(false)
      } else {
        setConfirming(false)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [
    confirming,
    resolveTarget,
    resolving,
    sending,
    showAddContact,
    addingContact,
  ])

  async function handleUseLocation() {
    setLocating(true)
    setLocationError('')
    try {
      setPosition(await readCurrentPosition())
      notify('Location captured. It will be attached to your SOS alert.', 'success')
    } catch (captureError) {
      setLocationError(
        captureError instanceof Error
          ? captureError.message
          : 'We could not read your location.',
      )
    } finally {
      setLocating(false)
    }
  }

  async function handleAddContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (addingContact) return

    const nameError = validateFullName(contactName)
    const phoneError = contactPhone.trim()
      ? validatePhone(contactPhone)
      : 'Phone number is required.'
    const emailError = contactEmail.trim()
      ? validateEmail(contactEmail)
      : undefined
    const validationError = nameError ?? phoneError ?? emailError
    if (validationError) {
      setContactError(validationError)
      return
    }

    setAddingContact(true)
    setContactError('')
    try {
      const contact = await createTrustedContact({
        name: normalizeFullName(contactName),
        phone: contactPhone.trim(),
        email: contactEmail.trim() || null,
        relationship: null,
        is_primary: contacts.length === 0,
      })
      setContacts((current) => [
        ...current.map((item) =>
          contact.is_primary ? { ...item, is_primary: false } : item,
        ),
        contact,
      ])
      setShowAddContact(false)
      setContactName('')
      setContactPhone('')
      setContactEmail('')
      notify('Trusted contact added.', 'success')
    } catch (addError) {
      setContactError(
        getApiErrorMessage(addError, 'Could not add this contact.'),
      )
    } finally {
      setAddingContact(false)
    }
  }

  async function handleSend() {
    if (sending || sendingRef.current) return
    sendingRef.current = true
    setSending(true)
    setError('')
    try {
      const response = await createEmergencyAlert({
        ride_id: rideId || null,
        latitude:
          position?.latitude == null
            ? null
            : normalizeCoordinate(position.latitude),
        longitude:
          position?.longitude == null
            ? null
            : normalizeCoordinate(position.longitude),
        accuracy:
          position?.accuracy == null
            ? null
            : normalizeAccuracy(position.accuracy),
        message: message.trim() || null,
      })
      setLastResponse(response)
      setConfirming(false)
      setMessage('')
      const outcome = describeDeliveryOutcome(response, emailContacts.length)
      notify(outcome.toast, outcome.toastVariant)
      await Promise.all([loadActiveAlert(), loadHistory()])
    } catch (sendError) {
      const text = getApiErrorMessage(sendError, 'We could not send your SOS alert.')
      setError(text)
      notify(text, 'error')
      await Promise.all([loadActiveAlert(), loadHistory()])
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  async function handleResolve(status: 'resolved' | 'false_alarm') {
    if (!activeAlert || resolving) return
    setResolving(status)
    setError('')
    try {
      await resolveEmergencyAlert(activeAlert.alert.id, status)
      setActiveAlert(null)
      notify(
        status === 'resolved' ? 'SOS alert resolved.' : 'SOS alert marked as a false alarm.',
        'success',
      )
      await loadHistory()
    } catch (resolveError) {
      setError(
        getApiErrorMessage(resolveError, 'We could not update this alert.'),
      )
    } finally {
      setResolving(null)
    }
  }

  async function confirmResolve() {
    if (resolveTarget === null) return
    await handleResolve(resolveTarget)
    setResolveTarget(null)
  }

  async function handleRefreshStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeAlert || refreshing) return
    setRefreshing(true)
    try {
      const [deliveries, location] = await Promise.all([
        fetchEmergencyAlertDeliveries(activeAlert.alert.id),
        fetchEmergencyAlertLocation(activeAlert.alert.id),
      ])
      setActiveAlert((current) =>
        current ? { ...current, deliveries, location } : current,
      )
    } catch (refreshError) {
      setError(
        getApiErrorMessage(refreshError, 'Could not refresh delivery status.'),
      )
    } finally {
      setRefreshing(false)
    }
  }

  const visibleDeliveries: SosDeliveryRecord[] =
    lastResponse?.deliveries ?? activeAlert?.deliveries ?? []
  const visibleLocation: SosLocationInfo | null = activeAlert?.location ?? null
  const noticeMode =
    deliveryConfig?.delivery_mode ??
    lastResponse?.delivery_mode ??
    activeAlert?.delivery_mode ??
    'disabled'
  const lastOutcome = lastResponse
    ? describeDeliveryOutcome(lastResponse, emailContacts.length)
    : null
  const excludedHistoryIds = new Set(
    [activeAlert?.alert.id, lastResponse?.alert.id].filter(
      (id): id is string => Boolean(id),
    ),
  )
  const recentAlerts = history
    .filter((item) => !excludedHistoryIds.has(item.id))
    .slice(0, 5)

  return (
    <section className="sos-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Emergency</p>
          <h1>SOS Emergency</h1>
          <p className="page-subtitle">
            Share your location and alert every trusted contact in one step.
          </p>
        </div>
        <span className="sos-header-icon" aria-hidden="true">
          <AlertCircleIcon width={28} height={28} />
        </span>
      </header>

      <Alert variant="info">
        Safe Miles cannot contact emergency services. If you are in immediate
        danger, call your local emergency number first.
      </Alert>

      {error ? <Alert variant="error">{error}</Alert> : null}

      {activeAlert ? (
        <section className="card sos-active-card" aria-labelledby="sos-active-title">
          <div className="card-header">
            <div>
              <h2 className="card-title" id="sos-active-title">
                Active SOS alert
              </h2>
              <p className="card-description">
                Triggered {formatDateTime(activeAlert.alert.triggered_at)}
              </p>
            </div>
            <span className="badge badge-error">Active</span>
          </div>
          <div className="form-stack u-mt-5">
            <Alert variant="info">
              {modeNotice(activeAlert.delivery_mode, deliveryConfig)}
            </Alert>
            <p className="sos-alert-message">
              {activeAlert.alert.message ?? 'No message provided'}
            </p>
            <div className="sos-detail-grid">
              <div>
                <span className="field-label">Location</span>
                <p>
                  {visibleLocation?.available
                    ? `${visibleLocation.latitude}, ${visibleLocation.longitude}`
                    : 'No location was shared'}
                </p>
                {visibleLocation?.is_stale ? (
                  <p className="field-hint">Location may be out of date.</p>
                ) : null}
              </div>
              <div>
                <span className="field-label">Trusted contact links</span>
                <p>
                  {activeAlert.access.active} active ·{' '}
                  {activeAlert.access.revoked} revoked
                </p>
              </div>
              <div>
                <span className="field-label">External delivery</span>
                <p>{activeAlert.external_delivery}</p>
              </div>
            </div>
            {activeAlert.deliveries.length > 0 ? (
              <ul className="sos-delivery-list">
                {activeAlert.deliveries.map((delivery) => (
                  <li key={delivery.id} className="sos-delivery-row">
                    <div>
                      <strong>{delivery.contact_name ?? delivery.channel}</strong>
                      <p className="field-hint">
                        {delivery.channel.toUpperCase()} · {delivery.recipient}
                      </p>
                      {delivery.failure_reason ? (
                        <p className="field-hint">{delivery.failure_reason}</p>
                      ) : null}
                    </div>
                    <span className={`badge ${deliveryTone(delivery.status)}`}>
                      {deliveryLabel(delivery.status)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            <form className="sos-inline-form" onSubmit={handleRefreshStatus}>
              <button
                type="submit"
                className="btn btn-secondary"
                disabled={refreshing}
              >
                {refreshing ? 'Refreshing…' : 'Refresh delivery status'}
              </button>
            </form>
            <div className="sos-resolve-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setResolveTarget('resolved')}
                disabled={resolveTarget !== null}
              >
                Mark safe and resolve
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setResolveTarget('false_alarm')}
                disabled={resolveTarget !== null}
              >
                Stand down (false alarm)
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="sos-layout">
          <section className="card sos-trigger-card" aria-labelledby="sos-trigger-title">
            <div className="card-header">
              <div>
                <h2 className="card-title" id="sos-trigger-title">
                  Send an SOS alert
                </h2>
                <p className="card-description">
                  We alert in-app participants and attempt delivery to your
                  trusted contacts.
                </p>
              </div>
              <ShieldIcon width={20} height={20} />
            </div>
            <div className="form-stack u-mt-5">
              <Alert variant="info">{modeNotice(noticeMode)}</Alert>

              <div className="sos-readiness">
                <div className="sos-readiness-item">
                  <UsersIcon width={18} height={18} />
                  <div>
                    <strong>
                      {contacts.length} trusted contact
                      {contacts.length === 1 ? '' : 's'} · {emailContacts.length}{' '}
                      with a valid email
                    </strong>
                    <p className="field-hint">
                      {contacts.length > 0
                        ? contacts.map((contact) => contact.name).join(', ')
                        : 'Add contacts before you need them.'}
                    </p>
                    {contacts.length > emailContacts.length ? (
                      <p className="field-hint">
                        {contacts.length - emailContacts.length} contact
                        {contacts.length - emailContacts.length === 1
                          ? ' has'
                          : 's have'}{' '}
                        no valid email address and will not receive an email.
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="u-flex u-flex-wrap u-gap-2">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowAddContact(true)}
                  >
                    <PlusCircleIcon width={14} height={14} />
                    Add contact
                  </button>
                  <Link className="btn btn-secondary btn-sm" to="/trusted-contacts">
                    Manage contacts <ArrowRightIcon width={14} height={14} />
                  </Link>
                </div>
              </div>

              <div className="sos-readiness-item">
                <MapPinIcon width={18} height={18} />
                <div>
                  <strong>
                    {position
                      ? `Location captured (±${Math.round(position.accuracy ?? 0)} m)`
                      : 'Location not captured'}
                  </strong>
                  <p className="field-hint">
                    {position
                      ? `${position.latitude.toFixed(6)}, ${position.longitude.toFixed(6)}`
                      : 'Recommended, but the SOS can be sent without it.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void handleUseLocation()}
                  disabled={locating}
                >
                  {locating ? 'Locating…' : 'Use my current location'}
                </button>
              </div>
              {locationError ? (
                <Alert variant="error">{locationError}</Alert>
              ) : null}

              <div className="field">
                <label htmlFor="sos-trip" className="field-label">
                  Related trip (optional)
                </label>
                <select
                  id="sos-trip"
                  className="field-input"
                  value={rideId}
                  onChange={(event) => setRideId(event.target.value)}
                >
                  <option value="">No active trip</option>
                  {activeTrips.map((trip) => (
                    <option key={trip.id} value={trip.id}>
                      {tripLabel(trip)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="sos-message" className="field-label">
                  What is happening? (optional)
                </label>
                <textarea
                  id="sos-message"
                  className="field-input sos-message-input"
                  value={message}
                  maxLength={400}
                  rows={3}
                  placeholder="Share a landmark or a short description."
                  onChange={(event) => setMessage(event.target.value)}
                />
              </div>

              <button
                type="button"
                className="btn btn-danger sos-send-button"
                onClick={() => setConfirming(true)}
              >
                <AlertCircleIcon width={18} height={18} />
                Send SOS
              </button>
            </div>
          </section>

          <aside className="sos-help-card">
            <h2>Before you send</h2>
            <ul>
              <li>Add trusted contacts so there is someone to alert.</li>
              <li>Capture your location while you still can.</li>
              <li>Check that the message includes a landmark if possible.</li>
              <li>
                <Link to="/safety">Open Safety Center</Link> for trip location
                sharing and safety reports.
              </li>
            </ul>
          </aside>
        </div>
      )}

      {lastResponse && !activeAlert ? (
        <section className="card" aria-labelledby="sos-result-title">
          <div className="card-header">
            <div>
              <h2 className="card-title" id="sos-result-title">
                Last SOS alert
              </h2>
              <p className="card-description">
                Triggered {formatDateTime(lastResponse.alert.triggered_at)}
              </p>
            </div>
            <span className="badge badge-primary">
              {lastResponse.alert.status}
            </span>
          </div>
          <div className="form-stack u-mt-5">
            <Alert
              variant={lastOutcome?.variant ?? 'info'}
              title={lastOutcome?.title}
            >
              {lastOutcome?.message}{' '}
              {lastResponse.in_app_notifications_created} in-app notification(s)
              created. External delivery: {lastResponse.external_delivery}. Mode:{' '}
              {lastResponse.delivery_mode}.
            </Alert>
            <Alert variant="info">
              {modeNotice(lastResponse.delivery_mode, deliveryConfig)}
            </Alert>
            <div className="sos-detail-grid">
              <div>
                <span className="field-label">Location</span>
                <p>
                  {lastResponse.location_available
                    ? `${lastResponse.alert.latitude}, ${lastResponse.alert.longitude}`
                    : 'No location was shared'}
                </p>
                {lastResponse.is_stale ? (
                  <p className="field-hint">Location may be out of date.</p>
                ) : null}
              </div>
              <div>
                <span className="field-label">Delivery attempts</span>
                <p>{visibleDeliveries.length}</p>
              </div>
            </div>
            {visibleDeliveries.length > 0 ? (
              <ul className="sos-delivery-list">
                {visibleDeliveries.map((delivery) => (
                  <li key={delivery.id} className="sos-delivery-row">
                    <div>
                      <strong>{delivery.contact_name ?? delivery.channel}</strong>
                      <p className="field-hint">
                        {delivery.channel.toUpperCase()} · {delivery.recipient}
                      </p>
                      {delivery.failure_reason ? (
                        <p className="field-hint">{delivery.failure_reason}</p>
                      ) : null}
                    </div>
                    <span className={`badge ${deliveryTone(delivery.status)}`}>
                      {deliveryLabel(delivery.status)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </section>
      ) : null}

      {recentAlerts.length > 0 ? (
        <section className="card" aria-labelledby="sos-history-title">
          <div className="card-header">
            <div>
              <h2 className="card-title" id="sos-history-title">
                Recent SOS alerts
              </h2>
              <p className="card-description">
                Your saved emergency history, newest first.
              </p>
            </div>
            <span className="badge badge-neutral">{history.length} total</span>
          </div>
          <ul className="sos-delivery-list u-mt-5">
            {recentAlerts.map((item) => (
              <li key={item.id} className="sos-delivery-row">
                <div>
                  <strong>{item.message ?? 'No message provided'}</strong>
                  <p className="field-hint">
                    {formatDateTime(item.triggered_at)} ·{' '}
                    {item.latitude !== null && item.longitude !== null
                      ? `${item.latitude}, ${item.longitude}`
                      : 'No location attached'}
                  </p>
                </div>
                <span
                  className={`badge ${
                    item.status === 'active'
                      ? 'badge-error'
                      : item.status === 'resolved'
                        ? 'badge-live'
                        : 'badge-neutral'
                  }`}
                >
                  {deliveryLabel(item.status)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {confirming ? (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-confirm-title"
        >
          <div className="modal-panel sos-confirm-panel">
            <div className="sos-confirm-header">
              <h2 className="modal-title" id="sos-confirm-title">
                Confirm emergency alert
              </h2>
              <button
                type="button"
                className="icon-button"
                aria-label="Close confirmation"
                onClick={() => setConfirming(false)}
                disabled={sending}
              >
                <XIcon width={18} height={18} />
              </button>
            </div>
            <div className="modal-ride-summary">
              <p>
                <PhoneIcon width={14} height={14} /> {emailContacts.length}{' '}
                trusted contact(s) with a valid email address will be alerted by
                email.
              </p>
              {contacts.length > emailContacts.length ? (
                <p className="field-hint">
                  {contacts.length - emailContacts.length} contact(s) have no
                  valid email address and will not be emailed.
                </p>
              ) : null}
              <p>
                <MapPinIcon width={14} height={14} />{' '}
                {position
                  ? `${position.latitude.toFixed(6)}, ${position.longitude.toFixed(6)}`
                  : 'No location attached'}
              </p>
              <p>
                <strong>Emergency message:</strong>{' '}
                {message.trim() || 'No message provided'}
              </p>
              <p>
                <ShieldIcon width={14} height={14} />{' '}
                {modeNotice(noticeMode, deliveryConfig)}
              </p>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirming(false)}
                disabled={sending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void handleSend()}
                disabled={sending}
              >
                {sending ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    Sending SOS…
                  </>
                ) : (
                  'Send SOS now'
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {resolveTarget !== null ? (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-resolve-title"
        >
          <div className="modal-panel sos-confirm-panel">
            <div className="sos-confirm-header">
              <h2 className="modal-title" id="sos-resolve-title">
                Confirm resolve
              </h2>
              <button
                type="button"
                className="icon-button"
                aria-label="Close resolve confirmation"
                onClick={() => setResolveTarget(null)}
                disabled={resolving !== null}
              >
                <XIcon width={18} height={18} />
              </button>
            </div>
            <div className="modal-ride-summary">
              <p>
                <ShieldIcon width={14} height={14} />{' '}
                {resolveTarget === 'resolved'
                  ? 'This marks your SOS alert as safe and revokes trusted-contact links.'
                  : 'This marks your SOS alert as a false alarm and revokes trusted-contact links.'}
              </p>
              <p>Alert: {activeAlert?.alert.message ?? 'No message provided'}</p>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setResolveTarget(null)}
                disabled={resolving !== null}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void confirmResolve()}
                disabled={resolving !== null}
              >
                {resolving !== null ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    Updating…
                  </>
                ) : (
                  'Confirm resolve'
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showAddContact ? (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-contact-title"
        >
          <div className="modal-panel sos-confirm-panel">
            <div className="sos-confirm-header">
              <h2 className="modal-title" id="sos-contact-title">
                Add a trusted contact
              </h2>
              <button
                type="button"
                className="icon-button"
                aria-label="Close contact form"
                onClick={() => setShowAddContact(false)}
                disabled={addingContact}
              >
                <XIcon width={18} height={18} />
              </button>
            </div>
            <form
              className="form-stack u-mt-5"
              onSubmit={handleAddContact}
              noValidate
            >
              {contactError ? <Alert variant="error">{contactError}</Alert> : null}
              <TextField
                id="sos-contact-name"
                label="Contact name"
                value={contactName}
                onChange={(event) => {
                  setContactName(event.target.value)
                  setContactError('')
                }}
                autoComplete="name"
                disabled={addingContact}
              />
              <TextField
                id="sos-contact-phone"
                label="Phone number"
                value={contactPhone}
                onChange={(event) => {
                  setContactPhone(event.target.value)
                  setContactError('')
                }}
                placeholder="+91 98765 43210"
                autoComplete="tel"
                disabled={addingContact}
              />
              <TextField
                id="sos-contact-email"
                label="Email address (optional)"
                type="email"
                value={contactEmail}
                onChange={(event) => {
                  setContactEmail(event.target.value)
                  setContactError('')
                }}
                autoComplete="email"
                disabled={addingContact}
              />
              <p className="field-hint">
                {contacts.length === 0
                  ? 'This contact will be marked as your primary contact.'
                  : 'You can change your primary contact from the Trusted Contacts page.'}
              </p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAddContact(false)}
                  disabled={addingContact}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={addingContact}
                >
                  {addingContact ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      Saving…
                    </>
                  ) : (
                    'Save contact'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  )
}

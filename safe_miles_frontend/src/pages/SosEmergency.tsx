import { useCallback, useEffect, useMemo, useState } from 'react'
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
  SosDeliveryRecord,
  SosDeliveryStatus,
  SosLocationInfo,
  Trip,
  TrustedContact,
} from '../types'
import { formatDateTime } from '../utils/format'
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
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy ?? null,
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

function modeNotice(mode: EmergencyAlertResponse['delivery_mode']): string {
  if (mode === 'live') {
    return 'Live delivery is configured for trusted contacts. Use this only during a real emergency.'
  }
  if (mode === 'mock') {
    return 'Simulation only. Mock providers record messages locally; no real SMS or email is sent.'
  }
  if (mode === 'sandbox') {
    return 'Sandbox providers may accept messages without real-world delivery. Do not rely on them alone.'
  }
  return 'External delivery is disabled on this server. The alert is recorded in the app only.'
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

  const activeTrips = useMemo(
    () => trips.filter((trip) => trip.status === 'in_progress'),
    [trips],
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
      const [contactsResult, tripsResult, historyResult] =
        await Promise.allSettled([
          fetchTrustedContacts(),
          fetchTrips(),
          fetchMyEmergencyAlerts(),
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
    if (sending) return
    setSending(true)
    setError('')
    try {
      const response = await createEmergencyAlert({
        ride_id: rideId || null,
        latitude: position?.latitude ?? null,
        longitude: position?.longitude ?? null,
        accuracy: position?.accuracy ?? null,
        message: message.trim() || null,
      })
      setLastResponse(response)
      setConfirming(false)
      setMessage('')
      notify('SOS alert sent.', 'success')
      await Promise.all([loadActiveAlert(), loadHistory()])
    } catch (sendError) {
      const text = getApiErrorMessage(sendError, 'We could not send your SOS alert.')
      setError(text)
      notify(text, 'error')
      await Promise.all([loadActiveAlert(), loadHistory()])
    } finally {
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
  const noticeMode = lastResponse?.delivery_mode ?? activeAlert?.delivery_mode ?? 'disabled'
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
              {modeNotice(activeAlert.delivery_mode)}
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
                      {contacts.length === 1 ? '' : 's'}
                    </strong>
                    <p className="field-hint">
                      {contacts.length > 0
                        ? contacts.map((contact) => contact.name).join(', ')
                        : 'Add contacts before you need them.'}
                    </p>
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
            <Alert variant="success">
              Alert saved. {lastResponse.in_app_notifications_created} in-app
              notification(s) created. External delivery:{' '}
              {lastResponse.external_delivery}. Mode:{' '}
              {lastResponse.delivery_mode}.
            </Alert>
            <Alert variant="info">{modeNotice(lastResponse.delivery_mode)}</Alert>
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
                <PhoneIcon width={14} height={14} /> {contacts.length} trusted
                contact(s) will be alerted.
              </p>
              <p>
                <MapPinIcon width={14} height={14} />{' '}
                {position
                  ? `${position.latitude.toFixed(6)}, ${position.longitude.toFixed(6)}`
                  : 'No location attached'}
              </p>
              <p>
                <ShieldIcon width={14} height={14} />{' '}
                {modeNotice(noticeMode)}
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

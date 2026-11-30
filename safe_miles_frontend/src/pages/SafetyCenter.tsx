import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { Alert } from '../components/Alert'
import { ShieldIcon } from '../components/Icons'
import { TextField } from '../components/TextField'
import { useToast } from '../hooks/useToast'
import { getApiErrorMessage } from '../services/api'
import {
  createEmergencyAlert,
  createSafetyReport,
  fetchMyEmergencyAlerts,
  fetchMySafetyReports,
  fetchTripLocations,
  resolveEmergencyAlert,
  shareTripLocation,
} from '../services/safety'
import { fetchTrips } from '../services/trips'
import type {
  EmergencyAlert,
  EmergencyAlertResponse,
  SafetyReport,
  Trip,
  TripLocation,
} from '../types'
import { formatDateTime } from '../utils/format'

interface LocationValues {
  rideId: string
  latitude: string
  longitude: string
}

interface AlertValues {
  rideId: string
  latitude: string
  longitude: string
  message: string
}

interface ReportValues {
  rideId: string
  category: string
  description: string
}

const emptyLocation: LocationValues = { rideId: '', latitude: '', longitude: '' }
const emptyAlert: AlertValues = {
  rideId: '',
  latitude: '',
  longitude: '',
  message: '',
}
const emptyReport: ReportValues = { rideId: '', category: '', description: '' }

export default function SafetyCenter() {
  const { notify } = useToast()
  const [trips, setTrips] = useState<Trip[]>([])
  const [activeTrips, setActiveTrips] = useState<Trip[]>([])
  const [locations, setLocations] = useState<TripLocation[]>([])
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([])
  const [reports, setReports] = useState<SafetyReport[]>([])
  const [lastResponse, setLastResponse] =
    useState<EmergencyAlertResponse | null>(null)
  const [locationValues, setLocationValues] = useState(emptyLocation)
  const [alertValues, setAlertValues] = useState(emptyAlert)
  const [reportValues, setReportValues] = useState(emptyReport)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const busyRef = useRef<string | null>(null)

  const load = useCallback(async () => {
    const [tripsResult, alertsResult, reportsResult] = await Promise.allSettled([
      fetchTrips(),
      fetchMyEmergencyAlerts(),
      fetchMySafetyReports(),
    ])

    if (tripsResult.status === 'fulfilled') {
      setTrips(tripsResult.value)
      const inProgress = tripsResult.value.filter(
        (trip) => trip.status === 'in_progress',
      )
      setActiveTrips(inProgress)
      setLocationValues((current) =>
        current.rideId || inProgress.length === 0
          ? current
          : { ...current, rideId: inProgress[0].id },
      )
      setAlertValues((current) =>
        current.rideId || inProgress.length === 0
          ? current
          : { ...current, rideId: inProgress[0].id },
      )
      setReportValues((current) =>
        current.rideId || inProgress.length === 0
          ? current
          : { ...current, rideId: inProgress[0].id },
      )
    } else {
      setError(getApiErrorMessage(tripsResult.reason, 'Could not load trips.'))
    }

    if (alertsResult.status === 'fulfilled') {
      setAlerts(alertsResult.value)
    }
    if (reportsResult.status === 'fulfilled') {
      setReports(reportsResult.value)
    }
    setIsLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => load())
  }, [load])

  async function loadLocations(rideId: string) {
    if (!rideId) {
      setLocations([])
      return
    }
    try {
      setLocations(await fetchTripLocations(rideId))
    } catch {
      setLocations([])
    }
  }

  function begin(key: string) {
    if (busyRef.current) return false
    busyRef.current = key
    setBusyKey(key)
    setError('')
    return true
  }

  function end() {
    busyRef.current = null
    setBusyKey(null)
  }

  function parseCoordinates(latitude: string, longitude: string) {
    const trimmedLat = latitude.trim()
    const trimmedLng = longitude.trim()
    if (!trimmedLat && !trimmedLng) {
      return { latitude: null, longitude: null, isValid: true }
    }
    if (!trimmedLat || !trimmedLng) {
      return { latitude: null, longitude: null, isValid: false }
    }
    const latNum = Number(trimmedLat)
    const lngNum = Number(trimmedLng)
    if (
      !Number.isFinite(latNum) ||
      !Number.isFinite(lngNum) ||
      latNum < -90 ||
      latNum > 90 ||
      lngNum < -180 ||
      lngNum > 180
    ) {
      return { latitude: null, longitude: null, isValid: false }
    }
    return {
      latitude: latNum,
      longitude: lngNum,
      isValid: true,
    }
  }

  async function handleShareLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!begin('share')) return
    try {
      const coordinates = parseCoordinates(
        locationValues.latitude,
        locationValues.longitude,
      )
      if (
        !coordinates.isValid ||
        coordinates.latitude === null ||
        coordinates.longitude === null
      ) {
        notify('Enter both valid latitude (-90 to 90) and longitude (-180 to 180).', 'error')
        return
      }
      await shareTripLocation(
        locationValues.rideId,
        coordinates.latitude,
        coordinates.longitude,
      )
      await loadLocations(locationValues.rideId)
      notify('Location shared with your trip participants.', 'success')
    } catch (shareError) {
      notify(
        getApiErrorMessage(shareError, 'We could not share this location.'),
        'error',
      )
    } finally {
      end()
    }
  }

  async function handleSendAlert() {
    if (!begin('alert')) return
    try {
      const coordinates = parseCoordinates(
        alertValues.latitude,
        alertValues.longitude,
      )
      if (!coordinates.isValid) {
        notify('Enter both valid latitude (-90 to 90) and longitude (-180 to 180), or leave both blank.', 'error')
        return
      }
      const response = await createEmergencyAlert({
        ride_id: alertValues.rideId || null,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        message: alertValues.message || null,
      })
      setLastResponse(response)
      setAlertValues({ ...emptyAlert, rideId: alertValues.rideId })
      notify('SOS alert recorded and shared in the app.', 'success')
      await load()
    } catch (alertError) {
      notify(
        getApiErrorMessage(alertError, 'We could not record this alert.'),
        'error',
      )
    } finally {
      end()
    }
  }

  async function handleResolve(alert: EmergencyAlert) {
    if (!begin(`resolve:${alert.id}`)) return
    try {
      await resolveEmergencyAlert(alert.id, 'resolved')
      notify('Alert marked as resolved.', 'success')
      await load()
    } catch (resolveError) {
      notify(
        getApiErrorMessage(resolveError, 'We could not resolve this alert.'),
        'error',
      )
    } finally {
      end()
    }
  }

  async function handleReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!begin('report')) return
    try {
      await createSafetyReport({
        ride_id: reportValues.rideId || null,
        category: reportValues.category.trim(),
        description: reportValues.description.trim(),
      })
      setReportValues({ ...emptyReport, rideId: reportValues.rideId })
      notify('Report submitted for review.', 'success')
      await load()
    } catch (reportError) {
      notify(
        getApiErrorMessage(reportError, 'We could not submit this report.'),
        'error',
      )
    } finally {
      end()
    }
  }

  function tripLabel(trip: Trip) {
    return `${trip.origin_name} → ${trip.destination_name} · ${formatDateTime(
      trip.departure_time,
    )}`
  }

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">
            <ShieldIcon width={14} height={14} />
            Safety centre
          </span>
          <h1 className="page-title">Safety &amp; Emergency</h1>
          <p className="page-subtitle">
            Share a live trip location, record an SOS alert and report a safety
            concern.
          </p>
        </div>
      </div>

      {error ? (
        <div className="u-mt-6">
          <Alert variant="error">{error}</Alert>
        </div>
      ) : null}

      {isLoading ? (
        <div className="loading-row u-mt-6">
          <span className="spinner" aria-hidden="true" />
          Loading your safety tools…
        </div>
      ) : (
        <div className="ride-page-grid u-mt-6">
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Share a trip location</h2>
                <p className="card-description">
                  Available only while a ride is in progress. Participants can
                  see recent updates.
                </p>
              </div>
              <ShieldIcon width={20} height={20} />
            </div>
            {activeTrips.length === 0 ? (
              <p className="field-hint u-mt-4">
                No trip is in progress. Start a ride before sharing a location.
              </p>
            ) : (
              <form
                onSubmit={handleShareLocation}
                className="form-stack u-mt-5"
              >
                <div className="field">
                  <label htmlFor="location-trip" className="field-label">
                    Active trip
                  </label>
                  <select
                    id="location-trip"
                    className="field-input"
                    value={locationValues.rideId}
                    onChange={(event) => {
                      setLocationValues({
                        ...locationValues,
                        rideId: event.target.value,
                      })
                      void loadLocations(event.target.value)
                    }}
                  >
                    {activeTrips.map((trip) => (
                      <option key={trip.id} value={trip.id}>
                        {tripLabel(trip)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="coordinate-grid">
                  <TextField
                    id="location-latitude"
                    label="Latitude"
                    type="number"
                    step="any"
                    value={locationValues.latitude}
                    onChange={(event) =>
                      setLocationValues({
                        ...locationValues,
                        latitude: event.target.value,
                      })
                    }
                    placeholder="12.971600"
                  />
                  <TextField
                    id="location-longitude"
                    label="Longitude"
                    type="number"
                    step="any"
                    value={locationValues.longitude}
                    onChange={(event) =>
                      setLocationValues({
                        ...locationValues,
                        longitude: event.target.value,
                      })
                    }
                    placeholder="77.641200"
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busyKey !== null}
                >
                  {busyKey === 'share' ? 'Sharing…' : 'Share location'}
                </button>
                {locations.length > 0 ? (
                  <ul className="account-health-list">
                    {locations.slice(0, 5).map((location) => (
                      <li key={location.id} className="health-row">
                        <div>
                          <span className="health-label">
                            {location.latitude}, {location.longitude}
                          </span>
                          <span className="health-status">
                            {formatDateTime(location.recorded_at)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </form>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">SOS alert</h2>
                <p className="card-description">
                  Creates a safety alert for you and the participants of the
                  selected trip.
                </p>
              </div>
              <ShieldIcon width={20} height={20} />
            </div>
            <div className="form-stack u-mt-5">
              <Alert variant="info">
                In-app alert only. No SMS, email or push provider is configured,
                so trusted contacts are not automatically notified.
              </Alert>
              {lastResponse ? (
                <Alert variant="success">
                  Alert saved. {lastResponse.in_app_notifications_created} in-app
                  notification(s) created. External delivery: none.
                </Alert>
              ) : null}
              <div className="field">
                <label htmlFor="alert-trip" className="field-label">
                  Related trip (optional)
                </label>
                <select
                  id="alert-trip"
                  className="field-input"
                  value={alertValues.rideId}
                  onChange={(event) =>
                    setAlertValues({ ...alertValues, rideId: event.target.value })
                  }
                >
                  <option value="">No active trip</option>
                  {activeTrips.map((trip) => (
                    <option key={trip.id} value={trip.id}>
                      {tripLabel(trip)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="coordinate-grid">
                <TextField
                  id="alert-latitude"
                  label="Latitude (optional)"
                  type="number"
                  step="any"
                  value={alertValues.latitude}
                  onChange={(event) =>
                    setAlertValues({
                      ...alertValues,
                      latitude: event.target.value,
                    })
                  }
                />
                <TextField
                  id="alert-longitude"
                  label="Longitude (optional)"
                  type="number"
                  step="any"
                  value={alertValues.longitude}
                  onChange={(event) =>
                    setAlertValues({
                      ...alertValues,
                      longitude: event.target.value,
                    })
                  }
                />
              </div>
              <TextField
                id="alert-message"
                label="What is happening? (optional)"
                value={alertValues.message}
                onChange={(event) =>
                  setAlertValues({ ...alertValues, message: event.target.value })
                }
                placeholder="Share a landmark or a short description."
              />
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void handleSendAlert()}
                disabled={busyKey !== null}
              >
                {busyKey === 'alert' ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    Sending SOS…
                  </>
                ) : (
                  'Send SOS alert'
                )}
              </button>
              {alerts.length > 0 ? (
                <ul className="account-health-list">
                  {alerts.map((alert) => (
                    <li key={alert.id} className="health-row">
                      <div>
                        <span className="health-label">{alert.status}</span>
                        <p className="field-hint u-mt-1">
                          {alert.message ?? 'No message provided'}
                        </p>
                        <span className="health-status">
                          {formatDateTime(alert.triggered_at)}
                        </span>
                      </div>
                      {alert.status === 'active' ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void handleResolve(alert)}
                          disabled={busyKey !== null}
                        >
                          Mark resolved
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Report a safety concern</h2>
                <p className="card-description">
                  Reports go to Safe Miles administrators for review.
                </p>
              </div>
              <ShieldIcon width={20} height={20} />
            </div>
            <form onSubmit={handleReport} className="form-stack u-mt-5">
              <div className="field">
                <label htmlFor="report-trip" className="field-label">
                  Related trip
                </label>
                <select
                  id="report-trip"
                  className="field-input"
                  value={reportValues.rideId}
                  onChange={(event) =>
                    setReportValues({
                      ...reportValues,
                      rideId: event.target.value,
                    })
                  }
                >
                  <option value="">No specific trip</option>
                  {trips.map((trip) => (
                    <option key={trip.id} value={trip.id}>
                      {tripLabel(trip)}
                    </option>
                  ))}
                </select>
              </div>
              <TextField
                id="report-category"
                label="Category"
                value={reportValues.category}
                onChange={(event) =>
                  setReportValues({
                    ...reportValues,
                    category: event.target.value,
                  })
                }
                placeholder="Unsafe driving"
              />
              <div className="field">
                <label htmlFor="report-description" className="field-label">
                  Description
                </label>
                <textarea
                  id="report-description"
                  className="field-input"
                  rows={4}
                  value={reportValues.description}
                  onChange={(event) =>
                    setReportValues({
                      ...reportValues,
                      description: event.target.value,
                    })
                  }
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busyKey !== null}
              >
                {busyKey === 'report' ? 'Submitting…' : 'Submit report'}
              </button>
              {reports.length > 0 ? (
                <ul className="account-health-list">
                  {reports.map((report) => (
                    <li key={report.id} className="health-row">
                      <div>
                        <span className="health-label">
                          {report.category} · {report.status}
                        </span>
                        <p className="field-hint u-mt-1">
                          {report.description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
            </form>
          </section>
        </div>
      )}
    </div>
  )
}

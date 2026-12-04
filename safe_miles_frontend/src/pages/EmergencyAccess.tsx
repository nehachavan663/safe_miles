import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'

import { Alert } from '../components/Alert'
import { MapPinIcon, ShieldIcon } from '../components/Icons'
import { getApiErrorMessage } from '../services/api'
import { fetchEmergencyAccess } from '../services/safety'
import type { EmergencyAccessInfo } from '../types'
import { formatDateTime } from '../utils/format'

export default function EmergencyAccess() {
  const { token = '' } = useParams()
  const [access, setAccess] = useState<EmergencyAccessInfo | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let isActive = true
    fetchEmergencyAccess(token)
      .then((data) => {
        if (isActive) setAccess(data)
      })
      .catch((loadError) => {
        if (isActive) {
          setError(
            getApiErrorMessage(
              loadError,
              'This emergency link is invalid, expired or revoked.',
            ),
          )
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })
    return () => {
      isActive = false
    }
  }, [token])

  return (
    <section className="site-container u-mt-8">
      <div className="page-header">
        <div>
          <span className="page-eyebrow">
            <ShieldIcon width={14} height={14} />
            Shared emergency
          </span>
          <h1 className="page-title">Emergency location</h1>
          <p className="page-description">
            A Safe Miles member shared this one-time emergency link with you.
          </p>
        </div>
      </div>

      <Alert variant="info">
        Safe Miles cannot contact police, ambulance or other emergency services.
        If someone is in immediate danger, call your local emergency number.
      </Alert>

      {isLoading ? (
        <div className="card u-mt-5">
          <div className="loading-row">
            <span className="spinner" aria-hidden="true" />
            Loading emergency details…
          </div>
        </div>
      ) : error ? (
        <div className="u-mt-5">
          <Alert variant="error">{error}</Alert>
        </div>
      ) : access ? (
        <section className="card u-mt-5" aria-labelledby="emergency-access-title">
          <div className="card-header">
            <div>
              <h2 className="card-title" id="emergency-access-title">
                {access.display_name}
              </h2>
              <p className="card-description">
                Alert status: {access.alert_status.replace('_', ' ')}
              </p>
            </div>
            <span
              className={
                access.is_stale ? 'badge badge-soon' : 'badge badge-live'
              }
            >
              {access.is_stale ? 'Stale location' : 'Location available'}
            </span>
          </div>

          <div className="sos-detail-grid u-mt-5">
            <div>
              <span className="field-label">Location</span>
              <p>
                {access.latitude && access.longitude
                  ? `${access.latitude}, ${access.longitude}`
                  : 'No location was shared'}
              </p>
              {access.location_accuracy ? (
                <p className="field-hint">
                  Accuracy ±{Number(access.location_accuracy).toFixed(0)} m
                </p>
              ) : null}
            </div>
            <div>
              <span className="field-label">
                <MapPinIcon width={13} height={13} /> Captured
              </span>
              <p>
                {access.location_recorded_at
                  ? formatDateTime(access.location_recorded_at)
                  : 'Not recorded'}
              </p>
            </div>
            <div>
              <span className="field-label">Link expires</span>
              <p>{formatDateTime(access.expires_at)}</p>
            </div>
          </div>

          {access.location_note ? (
            <p className="field-hint u-mt-4">{access.location_note}</p>
          ) : null}
        </section>
      ) : null}
    </section>
  )
}

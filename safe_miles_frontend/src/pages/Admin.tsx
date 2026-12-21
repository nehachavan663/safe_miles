import { useCallback, useEffect, useState } from 'react'

import { Alert } from '../components/Alert'
import { ShieldIcon } from '../components/Icons'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { getApiErrorMessage } from '../services/api'



import {
  fetchAdminEmergencyAlerts,
  fetchAdminEmergencyMonitoring,
  fetchAdminSafetyReports,
  resolveAdminEmergencyAlert,
  retryAdminEmergencyDeliveries,
  reviewSafetyReport,
} from '../services/safety'
import type {
  AdminEmergencyAlertRead,
  EmergencyAlert,
  EmergencyAlertStatus,
  SafetyReport,
  SafetyReportReviewStatus,
} from '../types'
import { formatDateTime } from '../utils/format'

export default function Admin() {
  const { user } = useAuth()
  const { notify } = useToast()
  const [reports, setReports] = useState<SafetyReport[]>([])
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([])
  const [monitoring, setMonitoring] = useState<
    Record<string, AdminEmergencyAlertRead>
  >({})
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [reportsResult, alertsResult, monitoringResult] = await Promise.allSettled([
      fetchAdminSafetyReports(),
      fetchAdminEmergencyAlerts(),
      fetchAdminEmergencyMonitoring(),
    ])
    if (reportsResult.status === 'fulfilled') {
      setReports(reportsResult.value)
    } else {
      setError(getApiErrorMessage(reportsResult.reason, 'Could not load reports.'))
    }
    if (alertsResult.status === 'fulfilled') {
      setAlerts(alertsResult.value)
    }
    if (monitoringResult.status === 'fulfilled') {
      setMonitoring(
        Object.fromEntries(
          monitoringResult.value.map((item) => [item.alert.id, item]),
        ),
      )
    }
    setIsLoading(false)
  }, [])

  useEffect(() => {
    if (user?.role !== 'admin') return
    void Promise.resolve().then(() => load())
  }, [load, user?.role])

  async function review(report: SafetyReport, status: SafetyReportReviewStatus) {
    const key = `${report.id}:${status}`
    if (busyKey) return
    setBusyKey(key)
    setError('')
    try {
      const updated = await reviewSafetyReport(report.id, status)
      setReports((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      notify(`Report marked ${updated.status.replace('_', ' ')}.`, 'success')
    } catch (reviewError) {
      notify(
        getApiErrorMessage(reviewError, 'We could not update this report.'),
        'error',
      )
    } finally {
      setBusyKey(null)
    }
  }

  async function resolve(alert: EmergencyAlert, status: EmergencyAlertStatus) {
    const key = `${alert.id}:${status}`
    if (busyKey) return
    setBusyKey(key)
    setError('')
    try {
      const updated = await resolveAdminEmergencyAlert(alert.id, status)
      setAlerts((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      notify(`Alert marked ${updated.status.replace('_', ' ')}.`, 'success')
    } catch (resolveError) {
      notify(
        getApiErrorMessage(resolveError, 'We could not update this alert.'),
        'error',
      )
    } finally {
      setBusyKey(null)
    }
  }

  async function retryDeliveries(alertId: string) {
    const key = `${alertId}:retry`
    if (busyKey) return
    setBusyKey(key)
    setError('')
    try {
      const result = await retryAdminEmergencyDeliveries(alertId)
      notify(
        `Requeued ${result.requeued} delivery record(s); ${result.skipped} skipped.`,
        'success',
      )
      await load()
    } catch (retryError) {
      notify(
        getApiErrorMessage(retryError, 'We could not retry these deliveries.'),
        'error',
      )
    } finally {
      setBusyKey(null)
    }
  }

  if (user?.role !== 'admin') {
    return (
      <div className="u-mt-6">
        <Alert variant="error">
          This area is available to Safe Miles administrators only.
        </Alert>
      </div>
    )
  }

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">
            <ShieldIcon width={14} height={14} />
            Administration
          </span>
          <h1 className="page-title">Safety moderation</h1>
          <p className="page-subtitle">
            Review submitted reports and resolve active emergency alerts.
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
          Loading moderation queue…
        </div>
      ) : (
        <div className="ride-page-grid u-mt-6">
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Safety reports</h2>
                <p className="card-description">
                  {reports.length} report{reports.length === 1 ? '' : 's'} in the
                  queue.
                </p>
              </div>
              <ShieldIcon width={20} height={20} />
            </div>
            {reports.length === 0 ? (
              <p className="field-hint u-mt-4">No safety reports submitted.</p>
            ) : (
              <ul className="account-health-list u-mt-4">
                {reports.map((report) => (
                  <li key={report.id} className="health-row">
                    <div>
                      <span className="health-label">
                        {report.category} · {report.status}
                      </span>
                      <p className="field-hint u-mt-1">{report.description}</p>
                      <span className="health-status">
                        {formatDateTime(report.created_at)}
                      </span>
                    </div>
                    <div>
                      {report.status !== 'under_review' ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void review(report, 'under_review')}
                          disabled={busyKey !== null}
                        >
                          Review
                        </button>
                      ) : null}
                      {report.status !== 'resolved' ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => void review(report, 'resolved')}
                          disabled={busyKey !== null}
                        >
                          Resolve
                        </button>
                      ) : null}
                      {report.status !== 'dismissed' ? (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => void review(report, 'dismissed')}
                          disabled={busyKey !== null}
                        >
                          Dismiss
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Emergency alerts</h2>
                <p className="card-description">
                  {alerts.filter((alert) => alert.status === 'active').length}{' '}
                  active alert(s).
                </p>
              </div>
              <ShieldIcon width={20} height={20} />
            </div>
            {alerts.length === 0 ? (
              <p className="field-hint u-mt-4">No emergency alerts recorded.</p>
            ) : (
              <ul className="account-health-list u-mt-4">
                {alerts.map((alert) => (
                  <li key={alert.id} className="health-row">
                    <div>
                      <span className="health-label">
                        {alert.user_id} · {alert.status}
                      </span>
                      <p className="field-hint u-mt-1">
                        {alert.message ?? 'No message provided'}
                      </p>
                      <span className="health-status">
                        {formatDateTime(alert.triggered_at)}
                      </span>
                      {monitoring[alert.id] ? (
                        <p className="field-hint u-mt-1">
                          SMS {monitoring[alert.id].counts.sms} · Email{' '}
                          {monitoring[alert.id].counts.email} · Accepted{' '}
                          {monitoring[alert.id].counts.accepted} · Delivered{' '}
                          {monitoring[alert.id].counts.confirmed} · Failed{' '}
                          {monitoring[alert.id].counts.failed} · Retrying{' '}
                          {monitoring[alert.id].counts.retrying} · Links{' '}
                          {monitoring[alert.id].active_tokens}
                        </p>
                      ) : null}
                    </div>
                    <div>
                      {monitoring[alert.id] &&
                      (monitoring[alert.id].counts.failed > 0 ||
                        monitoring[alert.id].counts.retrying > 0) ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void retryDeliveries(alert.id)}
                          disabled={busyKey !== null}
                        >
                          Retry delivery
                        </button>
                      ) : null}
                      {alert.status === 'active' ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => void resolve(alert, 'resolved')}
                            disabled={busyKey !== null}
                          >
                            Mark resolved
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void resolve(alert, 'false_alarm')}
                            disabled={busyKey !== null}
                          >
                            False alarm
                          </button>
                        </>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'

import { Alert } from '../components/Alert'
import { BellIcon, CheckIcon } from '../components/Icons'
import { useToast } from '../hooks/useToast'
import { getApiErrorMessage } from '../services/api'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notifications'
import type { AppNotification } from '../types'
import { formatDateTime } from '../utils/format'

export default function Notifications() {
  const { notify } = useToast()
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set())
  const [isMarkingAll, setIsMarkingAll] = useState(false)
  const markAllInFlight = useRef(false)

  async function load() {
    try {
      const items = await fetchNotifications()
      setNotifications(items)
      setError('')
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, 'We could not load notifications.'))
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let isActive = true

    fetchNotifications()
      .then((items) => {
        if (!isActive) return
        setNotifications(items)
        setError('')
      })
      .catch((loadError) => {
        if (!isActive) return
        setError(
          getApiErrorMessage(loadError, 'We could not load notifications.'),
        )
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [])

  function beginBusy(id: string) {
    setBusyIds((current) => new Set(current).add(id))
  }

  function endBusy(id: string) {
    setBusyIds((current) => {
      const next = new Set(current)
      next.delete(id)
      return next
    })
  }

  async function handleMarkRead(notification: AppNotification) {
    if (busyIds.has(notification.id) || markAllInFlight.current) return
    beginBusy(notification.id)
    try {
      const updated = await markNotificationRead(notification.id)
      setNotifications((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      notify('Notification marked as read.', 'success')
    } catch (markError) {
      notify(
        getApiErrorMessage(markError, 'We could not update this notification.'),
        'error',
      )
    } finally {
      endBusy(notification.id)
    }
  }

  async function handleMarkAllRead() {
    if (markAllInFlight.current) return
    markAllInFlight.current = true
    setIsMarkingAll(true)
    try {
      await markAllNotificationsRead()
      await load()
      notify('All notifications marked as read.', 'success')
    } catch (markError) {
      notify(
        getApiErrorMessage(markError, 'We could not update your notifications.'),
        'error',
      )
    } finally {
      markAllInFlight.current = false
      setIsMarkingAll(false)
    }
  }

  const unreadCount = notifications.filter((item) => !item.is_read).length

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">
            <BellIcon width={14} height={14} />
            Notifications
          </span>
          <h1 className="page-title">Your notifications</h1>
          <p className="page-subtitle">
            Booking, ride, trip and safety updates for your account.
          </p>
        </div>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Activity</h2>
            <p className="card-description">
              {unreadCount === 0
                ? 'You are all caught up.'
                : `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}.`}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleMarkAllRead()}
            disabled={isMarkingAll || unreadCount === 0}
          >
            {isMarkingAll ? (
              <>
                <span className="spinner" aria-hidden="true" />
                Updating…
              </>
            ) : (
              'Mark all as read'
            )}
          </button>
        </div>

        {error ? (
          <div className="u-mt-4">
            <Alert variant="error">{error}</Alert>
          </div>
        ) : null}

        {isLoading ? (
          <div className="loading-row u-mt-4">
            <span className="spinner" aria-hidden="true" />
            Loading notifications…
          </div>
        ) : notifications.length === 0 ? (
          <p className="field-hint u-mt-4">
            No notifications yet. Booking and trip updates will appear here.
          </p>
        ) : (
          <ul className="account-health-list u-mt-4">
            {notifications.map((note) => (
              <li key={note.id} className="health-row">
                <div>
                  <span className="health-label">{note.title}</span>
                  <p className="field-hint u-mt-1">{note.message}</p>
                  <span className="health-status">
                    {formatDateTime(note.created_at)}
                  </span>
                </div>
                {note.is_read ? (
                  <span className="status-pill">
                    <CheckIcon width={12} height={12} />
                    Read
                  </span>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleMarkRead(note)}
                    disabled={busyIds.has(note.id) || isMarkingAll}
                  >
                    {busyIds.has(note.id) ? 'Updating…' : 'Mark as read'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

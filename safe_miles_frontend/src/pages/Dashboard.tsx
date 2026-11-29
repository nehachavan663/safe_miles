import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import {
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  LockIcon,
  MailIcon,
  ShieldIcon,
  UserIcon,
} from '../components/Icons'
import { Alert } from '../components/Alert'
import { useAuth } from '../hooks/useAuth'
import { fetchIncomingRequests, fetchOutgoingRequests } from '../services/bookings'
import { fetchNotifications } from '../services/notifications'
import { fetchTrips } from '../services/trips'
import type { AppNotification } from '../types'
import { formatDate, formatDateTime, getFirstName, getInitials } from '../utils/format'

interface DashboardSummary {
  upcoming: number
  active: number
  completed: number
  pendingRequests: number
  notifications: AppNotification[]
}

const emptySummary: DashboardSummary = {
  upcoming: 0,
  active: 0,
  completed: 0,
  pendingRequests: 0,
  notifications: [],
}

export default function Dashboard() {
  const { user } = useAuth()
  const [summary, setSummary] = useState<DashboardSummary>(emptySummary)
  const [isLoadingSummary, setIsLoadingSummary] = useState(true)
  const [summaryError, setSummaryError] = useState('')

  useEffect(() => {
    if (!user) return
    let active = true

    async function load() {
      const [tripsResult, incomingResult, outgoingResult, notesResult] =
        await Promise.allSettled([
          fetchTrips(),
          fetchIncomingRequests(),
          fetchOutgoingRequests(),
          fetchNotifications(),
        ])

      if (!active) return
      const failures = [
        tripsResult,
        incomingResult,
        outgoingResult,
        notesResult,
      ].filter((result) => result.status === 'rejected')
      if (failures.length > 0) {
        setSummaryError('Some dashboard information could not be loaded.')
      }

      const trips = tripsResult.status === 'fulfilled' ? tripsResult.value : []
      const pendingIncoming =
        incomingResult.status === 'fulfilled'
          ? incomingResult.value.filter((item) => item.status === 'pending').length
          : 0
      const pendingOutgoing =
        outgoingResult.status === 'fulfilled'
          ? outgoingResult.value.filter((item) => item.status === 'pending').length
          : 0
      const notes = notesResult.status === 'fulfilled' ? notesResult.value : []

      setSummary({
        upcoming: trips.filter((trip) => trip.status === 'scheduled').length,
        active: trips.filter((trip) => trip.status === 'in_progress').length,
        completed: trips.filter((trip) => trip.status === 'completed').length,
        pendingRequests: pendingIncoming + pendingOutgoing,
        notifications: notes.slice(0, 3),
      })
      setIsLoadingSummary(false)
    }

    void Promise.resolve().then(() => load())
    return () => {
      active = false
    }
  }, [user])

  if (!user) {
    return null
  }

  const firstName = getFirstName(user.full_name)
  const initials = getInitials(user.full_name)

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">Dashboard</span>
          <h1 className="page-title">Welcome back, {firstName}</h1>
          <p className="page-description">
            Browse or offer women-only rides, manage join requests and confirmed
            bookings from one place.
          </p>
        </div>
        <Link to="/profile" className="btn btn-primary">
          View my profile
          <ArrowRightIcon width={16} height={16} />
        </Link>
      </div>

      <div className="dashboard-main-grid u-mt-6">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Profile summary</h2>
              <p className="card-description">
                Your account details at a glance.
              </p>
            </div>
            <UserIcon width={20} height={20} />
          </div>

          <div className="profile-identity u-mt-6">
            <span className="avatar avatar-lg">{initials}</span>
            <div className="profile-meta">
              <p className="profile-name">{user.full_name}</p>
              <p className="profile-username">@{user.username}</p>
              <p className="profile-email u-flex u-items-center u-gap-2">
                <MailIcon width={14} height={14} />
                {user.email}
              </p>
            </div>
          </div>

          <dl className="metric-grid u-mt-6">
            <div className="metric-card">
              <dt className="metric-label">Account status</dt>
              <dd className="metric-value">
                <span className="status-dot status-dot-success" />
                {user.is_active ? 'Active' : 'Inactive'}
              </dd>
            </div>
            <div className="metric-card">
              <dt className="metric-label">Member since</dt>
              <dd className="metric-value">{formatDate(user.created_at)}</dd>
            </div>
            <div className="metric-card">
              <dt className="metric-label">Session</dt>
              <dd className="metric-value">
                <LockIcon width={15} height={15} />
                HttpOnly cookie
              </dd>
            </div>
          </dl>

          <div className="quick-actions u-mt-6">
            <Link to="/profile" className="quick-action">
              Edit profile
              <ArrowRightIcon width={14} height={14} />
            </Link>
            <Link to="/rides" className="quick-action">
              Find a ride
              <ArrowRightIcon width={14} height={14} />
            </Link>
            <Link to="/rides/offer" className="quick-action">
              Offer a ride
              <ArrowRightIcon width={14} height={14} />
            </Link>
            <Link to="/rides/requests" className="quick-action">
              Ride requests
              <ArrowRightIcon width={14} height={14} />
            </Link>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Your activity</h2>
              <p className="card-description">
                Live counts from your rides, requests and notifications.
              </p>
            </div>
            <CalendarIcon width={20} height={20} />
          </div>

          {summaryError ? (
            <div className="u-mt-4">
              <Alert variant="error">{summaryError}</Alert>
            </div>
          ) : null}

          {isLoadingSummary ? (
            <div className="loading-row u-mt-4">
              <span className="spinner" aria-hidden="true" />
              Loading your activity…
            </div>
          ) : (
            <>
              <dl className="metric-grid u-mt-6">
                <div className="metric-card">
                  <dt className="metric-label">Upcoming trips</dt>
                  <dd className="metric-value">{summary.upcoming}</dd>
                </div>
                <div className="metric-card">
                  <dt className="metric-label">Active trips</dt>
                  <dd className="metric-value">{summary.active}</dd>
                </div>
                <div className="metric-card">
                  <dt className="metric-label">Completed</dt>
                  <dd className="metric-value">{summary.completed}</dd>
                </div>
                <div className="metric-card">
                  <dt className="metric-label">Pending requests</dt>
                  <dd className="metric-value">{summary.pendingRequests}</dd>
                </div>
              </dl>

              <div className="quick-actions u-mt-6">
                <Link to="/rides/requests" className="quick-action">
                  Review requests
                  <ArrowRightIcon width={14} height={14} />
                </Link>
                <Link to="/rides" className="quick-action">
                  Find a ride
                  <ArrowRightIcon width={14} height={14} />
                </Link>
              </div>

              <hr className="divider" />

              <h3 className="card-title">Recent notifications</h3>
              {summary.notifications.length === 0 ? (
                <p className="field-hint u-mt-2">
                  No notifications yet. Booking and trip updates will appear
                  here.
                </p>
              ) : (
                <ul className="account-health-list u-mt-3">
                  {summary.notifications.map((note) => (
                    <li key={note.id} className="health-row">
                      <span className="health-label">{note.title}</span>
                      <span className="health-status">
                        {formatDateTime(note.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          <hr className="divider" />

          <div className="card-header">
            <div>
              <h2 className="card-title">Account health</h2>
              <p className="card-description">
                What is complete and what comes next.
              </p>
            </div>
            <ShieldIcon width={20} height={20} />
          </div>

          <ul className="account-health-list">
            {[
              { label: 'Account created', done: true, status: 'Done' },
              { label: 'Profile available', done: true, status: 'Done' },
              { label: 'Secure session', done: true, status: 'Done' },
              { label: 'Ride discovery', done: true, status: 'Available' },
              { label: 'Ride matching & booking', done: true, status: 'Available' },
              { label: 'Ride requests & bookings', done: true, status: 'Available' },
            ].map((item) => (
              <li key={item.label} className="health-row">
                <span className="health-label">
                  <span
                    className={`health-icon ${item.done ? 'is-done' : ''}`.trim()}
                  >
                    {item.done ? (
                      <CheckIcon width={11} height={11} />
                    ) : (
                      <LockIcon width={11} height={11} />
                    )}
                  </span>
                  {item.label}
                </span>
                <span className="health-status">{item.status}</span>
              </li>
            ))}
          </ul>

          <div className="hero-note">
            Browse or offer women-only rides, request a seat and manage join
            requests and confirmed bookings.
          </div>
        </section>
      </div>
    </div>
  )
}

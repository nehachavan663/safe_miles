import { useCallback, useEffect, useRef, useState } from 'react'

import { Alert } from '../components/Alert'
import { CheckIcon, ShieldIcon } from '../components/Icons'
import { TextField } from '../components/TextField'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { getApiErrorMessage } from '../services/api'
import {
  createRating,
  fetchReceivedRatings,
  fetchWrittenRatings,
} from '../services/ratings'
import { fetchTrips } from '../services/trips'
import type { Rating, Trip } from '../types'
import { formatDateTime } from '../utils/format'

interface RatingDraft {
  rating: number
  comment: string
}

interface RatingTarget {
  key: string
  rideId: string
  revieweeId: string
  revieweeName: string
  tripLabel: string
}

const defaultDraft: RatingDraft = { rating: 5, comment: '' }

function buildTargets(trips: Trip[], userId: string): RatingTarget[] {
  const targets: RatingTarget[] = []
  for (const trip of trips) {
    if (trip.status !== 'completed') continue
    const tripLabel = `${trip.origin_name} → ${trip.destination_name} · ${formatDateTime(
      trip.departure_time,
    )}`
    if (trip.driver.id === userId) {
      for (const booking of trip.bookings) {
        if (
          booking.status !== 'confirmed' &&
          booking.status !== 'completed'
        ) {
          continue
        }
        targets.push({
          key: `${trip.id}:${booking.passenger.id}`,
          rideId: trip.id,
          revieweeId: booking.passenger.id,
          revieweeName: booking.passenger.full_name,
          tripLabel,
        })
      }
    } else if (trip.your_booking) {
      targets.push({
        key: `${trip.id}:${trip.driver.id}`,
        rideId: trip.id,
        revieweeId: trip.driver.id,
        revieweeName: trip.driver.full_name,
        tripLabel,
      })
    }
  }
  return targets
}

export default function Ratings() {
  const { user } = useAuth()
  const { notify } = useToast()
  const [trips, setTrips] = useState<Trip[]>([])
  const [written, setWritten] = useState<Rating[]>([])
  const [received, setReceived] = useState<Rating[]>([])
  const [drafts, setDrafts] = useState<Record<string, RatingDraft>>({})
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const busyRef = useRef<string | null>(null)

  const load = useCallback(async () => {
    const [tripsResult, writtenResult, receivedResult] =
      await Promise.allSettled([
        fetchTrips(),
        fetchWrittenRatings(),
        fetchReceivedRatings(),
      ])

    if (tripsResult.status === 'fulfilled') {
      setTrips(tripsResult.value)
    } else {
      setError(getApiErrorMessage(tripsResult.reason, 'Could not load trips.'))
    }
    if (writtenResult.status === 'fulfilled') setWritten(writtenResult.value)
    if (receivedResult.status === 'fulfilled') setReceived(receivedResult.value)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => load())
  }, [load])

  function setDraft(key: string, patch: Partial<RatingDraft>) {
    setDrafts((current) => ({
      ...current,
      [key]: { ...defaultDraft, ...current[key], ...patch },
    }))
  }

  async function submit(target: RatingTarget) {
    if (busyRef.current) return
    busyRef.current = target.key
    setBusyKey(target.key)
    setError('')
    const draft = drafts[target.key] ?? defaultDraft
    try {
      await createRating({
        ride_id: target.rideId,
        reviewee_id: target.revieweeId,
        rating: draft.rating,
        comment: draft.comment.trim() || null,
      })
      notify(`Your rating for ${target.revieweeName} was submitted.`, 'success')
      await load()
    } catch (submitError) {
      notify(
        getApiErrorMessage(submitError, 'We could not submit this rating.'),
        'error',
      )
    } finally {
      busyRef.current = null
      setBusyKey(null)
    }
  }

  const targets = user ? buildTargets(trips, user.id) : []
  const ratedKeys = new Set(
    written.map((rating) => `${rating.ride_id}:${rating.reviewee_id}`),
  )
  const average = received.length
    ? (
        received.reduce((sum, rating) => sum + rating.rating, 0) /
        received.length
      ).toFixed(1)
    : null

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">
            <ShieldIcon width={14} height={14} />
            Community
          </span>
          <h1 className="page-title">Ratings</h1>
          <p className="page-subtitle">
            Rate people you travelled with after a completed ride.
          </p>
        </div>
      </div>

      <div className="ride-page-grid u-mt-6">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Your rating</h2>
              <p className="card-description">
                Based on ratings from other trip participants.
              </p>
            </div>
            <ShieldIcon width={20} height={20} />
          </div>
          <div className="account-health-list u-mt-4">
            <div className="health-row">
              <div>
                <span className="health-label">
                  {average ? `${average} / 5` : 'Not rated yet'}
                </span>
                <p className="field-hint u-mt-1">
                  {received.length} rating{received.length === 1 ? '' : 's'}{' '}
                  received
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">People to rate</h2>
              <p className="card-description">
                Only completed trips can be rated, once per person.
              </p>
            </div>
            <CheckIcon width={20} height={20} />
          </div>
          {error ? (
            <div className="u-mt-4">
              <Alert variant="error">{error}</Alert>
            </div>
          ) : null}
          {isLoading ? (
            <div className="loading-row u-mt-4">
              <span className="spinner" aria-hidden="true" />
              Loading completed trips…
            </div>
          ) : targets.length === 0 ? (
            <p className="field-hint u-mt-4">
              Complete a ride to rate your driver or passengers.
            </p>
          ) : (
            <ul className="account-health-list u-mt-4">
              {targets.map((target) => {
                const draft = drafts[target.key] ?? defaultDraft
                const rated = ratedKeys.has(target.key)
                return (
                  <li key={target.key} className="health-row">
                    <div>
                      <span className="health-label">
                        {target.revieweeName}
                        {rated ? (
                          <span className="status-pill">Rated</span>
                        ) : null}
                      </span>
                      <p className="field-hint u-mt-1">{target.tripLabel}</p>
                      {!rated ? (
                        <div className="form-stack u-mt-2">
                          <div className="field">
                            <label
                              htmlFor={`rating-${target.key}`}
                              className="field-label"
                            >
                              Score
                            </label>
                            <select
                              id={`rating-${target.key}`}
                              className="field-input"
                              value={draft.rating}
                              onChange={(event) =>
                                setDraft(target.key, {
                                  rating: Number(event.target.value),
                                })
                              }
                            >
                              {[5, 4, 3, 2, 1].map((score) => (
                                <option key={score} value={score}>
                                  {score} star{score === 1 ? '' : 's'}
                                </option>
                              ))}
                            </select>
                          </div>
                          <TextField
                            id={`comment-${target.key}`}
                            label="Comment (optional)"
                            value={draft.comment}
                            onChange={(event) =>
                              setDraft(target.key, {
                                comment: event.target.value,
                              })
                            }
                            placeholder="Share what went well."
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => void submit(target)}
                            disabled={busyKey !== null}
                          >
                            {busyKey === target.key
                              ? 'Submitting…'
                              : 'Submit rating'}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

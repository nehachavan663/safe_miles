import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { Alert } from './Alert'
import {
  ArrowRightIcon,
  CalendarIcon,
  MapPinIcon,
  ShieldIcon,
  SparklesIcon,
} from './Icons'
import { getApiErrorMessage } from '../services/api'
import { createJoinRequest } from '../services/bookings'
import type { JoinRequestStatus, Ride, RideMatch } from '../types'
import { formatCurrency, formatDateTime } from '../utils/format'
import { formatVehicleDetails } from '../utils/vehicles'

export function JoinRequestDialog({
  match,
  onClose,
  onSubmitted,
}: {
  match: Ride | RideMatch
  onClose: () => void
  onSubmitted: (rideId: string, status: JoinRequestStatus) => void
}) {
  const [seats, setSeats] = useState('1')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSubmitting) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  const rideId = 'ride_id' in match ? match.ride_id : match.id
  const scoreDetails = 'compatibility_score' in match ? match : null
  const seatLimit = Math.min(8, Math.max(1, match.available_seats))
  const seatOptions = Array.from({ length: seatLimit }, (_, index) => index + 1)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return

    inFlight.current = true
    setIsSubmitting(true)
    setError('')

    try {
      const request = await createJoinRequest({
        ride_id: rideId,
        seats_requested: Number(seats),
      })
      onSubmitted(rideId, request.status)
    } catch (requestError) {
      setError(
        getApiErrorMessage(
          requestError,
          'We could not send your request. Please try again.',
        ),
      )
    } finally {
      inFlight.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-request-title"
    >
      <div className="modal-panel">
        <h2 className="modal-title" id="join-request-title">
          Request to join this ride
        </h2>

        <div className="modal-ride-summary">
          <p className="ride-route">
            <span>{match.origin_name}</span>
            <ArrowRightIcon width={16} height={16} />
            <span>{match.destination_name}</span>
          </p>
          <p className="ride-meta">
            <CalendarIcon width={14} height={14} />
            {formatDateTime(match.departure_time)}
          </p>
          <p className="ride-meta">
            <MapPinIcon width={14} height={14} />
            Offered by <strong>{match.driver.full_name}</strong> (@
            {match.driver.username})
          </p>
          {match.driver.rating_count != null ||
          match.driver.completed_trips != null ? (
            <p className="ride-meta">
              Driver:{' '}
              {match.driver.average_rating != null &&
              match.driver.rating_count != null &&
              match.driver.rating_count > 0
                ? `${match.driver.average_rating.toFixed(1)} from ${match.driver.rating_count} review${match.driver.rating_count === 1 ? '' : 's'}`
                : 'Not rated yet'}
              {match.driver.completed_trips != null
                ? ` · ${match.driver.completed_trips} completed trip${match.driver.completed_trips === 1 ? '' : 's'}`
                : ''}
            </p>
          ) : null}
          <p className="ride-meta">
            <ShieldIcon width={14} height={14} />
            {match.women_only ? 'Women-only ride' : 'Open ride'} ·{' '}
            {formatCurrency(match.price_per_seat)} per seat
          </p>
          <p className="ride-meta">
            {match.available_seats} seat
            {match.available_seats === 1 ? '' : 's'} available
          </p>
          <p className="ride-meta">
            <MapPinIcon width={14} height={14} />
            {formatVehicleDetails(match.vehicle_make, match.vehicle_type)}
            {match.vehicle_plate ? ` · ${match.vehicle_plate}` : ''}
          </p>
          {scoreDetails ? (
            <>
              <div className="ride-match-summary">
                <p className="ride-match-score">
                  <SparklesIcon width={14} height={14} />
                  {scoreDetails.match_rank
                    ? `#${scoreDetails.match_rank} · `
                    : ''}
                  {Math.round(scoreDetails.compatibility_score)}% compatibility
                </p>
                <ul>
                  {scoreDetails.explanations.slice(0, 3).map((explanation, index) => (
                    <li key={`${rideId}-${index}`}>{explanation}</li>
                  ))}
                </ul>
              </div>
              <p className="field-hint">
                Route {Math.round(scoreDetails.route_compatibility_score)} · Time{' '}
                {Math.round(scoreDetails.time_compatibility_score)} · Proximity{' '}
                {Math.round(scoreDetails.proximity_score)}
                {scoreDetails.seat_compatibility_score != null
                  ? ` · Seats ${Math.round(scoreDetails.seat_compatibility_score)}`
                  : ''}
                {scoreDetails.trust_score != null
                  ? ` · Trust ${Math.round(scoreDetails.trust_score)}`
                  : ''}
              </p>
            </>
          ) : null}
        </div>

        <form className="u-mt-4" onSubmit={(event) => void handleSubmit(event)}>
          <div className="field">
            <label className="field-label" htmlFor="join-request-seats">
              Seats to request
            </label>
            <select
              id="join-request-seats"
              className="field-input"
              value={seats}
              onChange={(event) => setSeats(event.target.value)}
              disabled={isSubmitting}
            >
              {seatOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <p className="field-hint">
              The driver reviews your request before it is confirmed.
            </p>
          </div>

          {error ? (
            <div className="u-mt-4">
              <Alert variant="error" title="Request not sent">
                {error}
              </Alert>
            </div>
          ) : null}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Sending…
                </>
              ) : (
                'Send request'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

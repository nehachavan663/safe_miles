import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { Alert } from '../components/Alert'
import { JoinRequestDialog } from '../components/JoinRequestDialog'
import { LocationAutocomplete } from '../components/LocationAutocomplete'
import { LocationMapPicker } from '../components/LocationMapPicker'
import {
  ArrowRightIcon,
  PlusCircleIcon,
  RouteIcon,
  SearchIcon,
} from '../components/Icons'
import { RideCard } from '../components/RideCard'
import { TripSummary } from '../components/TripSummary'
import { useAuth } from '../hooks/useAuth'
import { useMapLocationPicker } from '../hooks/useMapLocationPicker'
import type { MapSelectionTarget } from '../hooks/useMapLocationPicker'
import { useRoutePreview } from '../hooks/useRoutePreview'
import { getApiErrorMessage } from '../services/api'
import { fetchOutgoingRequests } from '../services/bookings'
import { fetchRideMatches, fetchRides } from '../services/rides'
import type {
  JoinRequest,
  JoinRequestStatus,
  Ride,
  RideFilters,
  RideMatch,
  RideMatchPayload,
  SelectedLocation,
} from '../types'
import { isValidCoordinate } from '../utils/geo'
import { toRideLocationName } from '../utils/location'
import { isWomenOnlyEligible } from '../utils/womenOnly'

interface SearchFormValues {
  pickup: SelectedLocation | null
  destination: SelectedLocation | null
  departureTime: string
  flexibilityMinutes: string
  seatsRequired: string
  womenOnly: boolean
}

type SearchFormErrors = Partial<Record<keyof SearchFormValues, string>>

function requestStatusesByRide(
  requests: JoinRequest[],
): Record<string, JoinRequestStatus> {
  const statuses: Record<string, JoinRequestStatus> = {}
  for (const item of requests) {
    if (!item.ride_id) continue
    const current = statuses[item.ride_id]
    if (!current || current === 'rejected' || current === 'cancelled') {
      statuses[item.ride_id] = item.status
    }
  }
  return statuses
}

function rideFiltersFromPayload(payload: RideMatchPayload): RideFilters {
  return {
    origin: payload.pickup_name,
    destination: payload.destination_name,
    departure_date: new Date(payload.desired_departure_time)
      .toISOString()
      .slice(0, 10),
    women_only: payload.women_only || undefined,
    min_available_seats: payload.seats_required,
    limit: 100,
  }
}

const FLEXIBILITY_OPTIONS = [0, 15, 30, 45, 60, 90, 120, 180]

const initialValues: SearchFormValues = {
  pickup: null,
  destination: null,
  departureTime: '',
  flexibilityMinutes: '30',
  seatsRequired: '1',
  womenOnly: true,
}

export default function FindRide() {
  const { user } = useAuth()
  const womenOnlyEligible = isWomenOnlyEligible(user)
  const [values, setValues] = useState<SearchFormValues>(initialValues)
  const [errors, setErrors] = useState<SearchFormErrors>({})
  const [availableRides, setAvailableRides] = useState<Ride[]>([])
  const [hasLoadedRides, setHasLoadedRides] = useState(false)
  const [isLoadingRides, setIsLoadingRides] = useState(true)
  const [matches, setMatches] = useState<RideMatch[]>([])
  const [totalMatches, setTotalMatches] = useState(0)
  const [candidatesEvaluated, setCandidatesEvaluated] = useState<number | null>(
    null,
  )
  const [searchNote, setSearchNote] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [formResetKey, setFormResetKey] = useState(0)
  const [requestStatuses, setRequestStatuses] = useState<
    Record<string, JoinRequestStatus>
  >({})
  const [selectedMatch, setSelectedMatch] = useState<
    Ride | RideMatch | null
  >(null)
  const [confirmation, setConfirmation] = useState('')
  const searchRequestId = useRef(0)
  const searchInFlight = useRef(false)
  const availableRequestId = useRef(0)

  async function loadAvailableRides() {
    const requestId = ++availableRequestId.current
    setIsLoadingRides(true)
    try {
      const data = await fetchRides({ min_available_seats: 1, limit: 100 })
      if (requestId !== availableRequestId.current) return
      setAvailableRides(data?.items ?? [])
      setHasLoadedRides(true)
    } catch (requestError) {
      if (requestId !== availableRequestId.current) return
      setAvailableRides([])
      setHasLoadedRides(true)
      setError(
        getApiErrorMessage(
          requestError,
          'We could not load available rides. Please try again.',
        ),
      )
    } finally {
      if (requestId === availableRequestId.current) setIsLoadingRides(false)
    }
  }

  async function refreshRequestStatuses() {
    try {
      const requests = await fetchOutgoingRequests()
      setRequestStatuses(requestStatusesByRide(requests))
    } catch {
      return
    }
  }

  useEffect(() => {
    let isActive = true

    fetchOutgoingRequests()
      .then((requests) => {
        if (!isActive) return
        setRequestStatuses(requestStatusesByRide(requests))
      })
      .catch(() => undefined)

    void loadAvailableRides()

    return () => {
      isActive = false
    }
  }, [])

  function clearResults() {
    searchRequestId.current += 1
    setMatches([])
    setTotalMatches(0)
    setCandidatesEvaluated(null)
    setSearchNote(null)
    setHasSearched(false)
    setError('')
    if (!searchInFlight.current) setIsLoading(false)
  }

  function setField<K extends keyof SearchFormValues>(
    field: K,
    value: SearchFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
    clearResults()
  }

  const {
    activeTarget,
    setActiveTarget,
    isResolving,
    selectOnMap,
    cancelMapSelection,
  } = useMapLocationPicker((target, location) => {
    setField(target, location)
  })

  function handleMapSelect(
    target: MapSelectionTarget,
    latitude: number,
    longitude: number,
  ) {
    void selectOnMap(target, latitude, longitude)
  }

  const {
    route,
    isLoading: isRouteLoading,
    error: routeError,
  } = useRoutePreview(values.pickup, values.destination)

  function validate(): {
    payload?: RideMatchPayload
    errors: SearchFormErrors
  } {
    const nextErrors: SearchFormErrors = {}

    if (!values.pickup) {
      nextErrors.pickup = 'Choose a pickup location.'
    } else if (!isValidCoordinate(values.pickup)) {
      nextErrors.pickup = 'Choose a valid pickup location.'
    }

    if (!values.destination) {
      nextErrors.destination = 'Choose a destination location.'
    } else if (!isValidCoordinate(values.destination)) {
      nextErrors.destination = 'Choose a valid destination location.'
    } else if (
      values.pickup &&
      values.pickup.latitude === values.destination.latitude &&
      values.pickup.longitude === values.destination.longitude
    ) {
      nextErrors.destination =
        'Pickup and destination must be different locations.'
    }

    if (!values.departureTime) {
      nextErrors.departureTime = 'Choose a departure date and time.'
    } else {
      const departure = new Date(values.departureTime)
      if (Number.isNaN(departure.getTime())) {
        nextErrors.departureTime = 'Enter a valid departure date and time.'
      } else if (departure.getTime() <= Date.now()) {
        nextErrors.departureTime = 'Departure must be in the future.'
      }
    }

    const flexibility = Number(values.flexibilityMinutes)
    if (
      !Number.isInteger(flexibility) ||
      flexibility < 0 ||
      flexibility > 180
    ) {
      nextErrors.flexibilityMinutes = 'Choose a flexibility of 0 to 180 minutes.'
    }

    const seats = Number(values.seatsRequired)
    if (!Number.isInteger(seats) || seats < 1 || seats > 8) {
      nextErrors.seatsRequired = 'Choose between 1 and 8 seats.'
    }

    if (
      Object.keys(nextErrors).length > 0 ||
      !values.pickup ||
      !values.destination
    ) {
      return { errors: nextErrors }
    }

    return {
      errors: nextErrors,
      payload: {
        pickup_name: toRideLocationName(values.pickup),
        pickup_latitude: values.pickup.latitude,
        pickup_longitude: values.pickup.longitude,
        destination_name: toRideLocationName(values.destination),
        destination_latitude: values.destination.latitude,
        destination_longitude: values.destination.longitude,
        desired_departure_time: new Date(values.departureTime).toISOString(),
        time_flexibility_minutes: flexibility,
        seats_required: seats,
        women_only: womenOnlyEligible && values.womenOnly,
      },
    }
  }

  async function searchRides() {
    if (isLoading || searchInFlight.current) return

    const result = validate()
    if (!result.payload) {
      setErrors(result.errors)
      return
    }

    setErrors({})
    setError('')
    searchInFlight.current = true
    setIsLoading(true)
    const requestId = ++searchRequestId.current

    try {
      const [ridesResult, matchesResult] = await Promise.allSettled([
        fetchRides(rideFiltersFromPayload(result.payload)),
        fetchRideMatches(result.payload),
      ])
      if (requestId !== searchRequestId.current) return
      const hasRideResults =
        ridesResult.status === 'fulfilled' && Boolean(ridesResult.value)

      if (ridesResult.status === 'fulfilled' && ridesResult.value) {
        setAvailableRides(ridesResult.value.items)
        setHasLoadedRides(true)
      }

      if (matchesResult.status === 'fulfilled') {
        const data = matchesResult.value
        setMatches(data.matches)
        setTotalMatches(data.total_matches)
        setCandidatesEvaluated(data.candidates_evaluated)
        setSearchNote(data.search.eligibility_note)
        if (!hasRideResults) {
          setError('')
        }
      } else {
        setMatches([])
        setTotalMatches(0)
        setCandidatesEvaluated(null)
        setSearchNote(
          hasRideResults
            ? 'Ranked matches are unavailable. Eligible rides are shown below.'
            : null,
        )
        if (!hasRideResults) {
          setHasSearched(false)
          setError(
            getApiErrorMessage(
              matchesResult.reason,
              'We could not find matching rides. Please try again.',
            ),
          )
        }
      }

      if (ridesResult.status === 'fulfilled' || matchesResult.status === 'fulfilled') {
        setError('')
        setHasSearched(true)
      }
    } finally {
      searchInFlight.current = false
      setIsLoading(false)
    }
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void searchRides()
  }

  function handleReset() {
    cancelMapSelection()
    setValues(initialValues)
    setErrors({})
    setFormResetKey((current) => current + 1)
    setActiveTarget('pickup')
    clearResults()
    setConfirmation('')
    setIsLoading(false)
    void loadAvailableRides()
  }

  function handleRequestSubmitted(rideId: string, status: JoinRequestStatus) {
    setRequestStatuses((current) => ({ ...current, [rideId]: status }))
    setSelectedMatch(null)
    setConfirmation(
      status === 'pending'
        ? 'Request sent. The driver will review it shortly.'
        : 'Your request was recorded.',
    )
  }

  function renderJoinAction(ride: Ride | RideMatch) {
    const rideId = 'ride_id' in ride ? ride.ride_id : ride.id
    const driverId = 'driver_id' in ride ? ride.driver_id : ride.driver.id
    const status = requestStatuses[rideId]

    if (driverId === user?.id) {
      return <span className="badge badge-primary">Your ride</span>
    }
    if (status === 'pending') {
      return <span className="badge badge-soon">Request pending</span>
    }
    if (status === 'approved') {
      return <span className="badge badge-live">Request approved</span>
    }

    return (
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => {
          setConfirmation('')
          setSelectedMatch(ride)
        }}
      >
        {status ? 'Request again' : 'Request to join'}
      </button>
    )
  }

  const matchedRideIds = new Set(matches.map((match) => match.ride_id))
  const otherAvailableRides = availableRides.filter(
    (ride) => !matchedRideIds.has(ride.id),
  )

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">
            <RouteIcon width={14} height={14} />
            Find a Ride
          </span>
          <h1 className="page-title">Browse upcoming rides</h1>
          <p className="page-description">
            Browse every eligible ride from other accounts, then search by
            pickup, destination and departure time for ranked matches.
          </p>
        </div>
        <Link to="/rides/offer" className="btn btn-primary">
          <PlusCircleIcon width={16} height={16} />
          Offer a ride
        </Link>
      </div>

      <form onSubmit={handleSearch} noValidate className="card filter-panel u-mt-6">
        <div className="coordinate-grid">
          <LocationAutocomplete
            key={`pickup-${formResetKey}`}
            id="search-pickup"
            label="Pickup location"
            value={values.pickup}
            onChange={(location) => {
              if (!location) cancelMapSelection('pickup')
              setField('pickup', location)
            }}
            placeholder="Indiranagar, Bengaluru"
            hint="Search for an area, landmark or address, or pin it on the map."
            error={errors.pickup}
            disabled={isLoading}
          />
          <LocationAutocomplete
            key={`destination-${formResetKey}`}
            id="search-destination"
            label="Destination location"
            value={values.destination}
            onChange={(location) => {
              if (!location) cancelMapSelection('destination')
              setField('destination', location)
            }}
            placeholder="Koramangala, Bengaluru"
            hint="Search for an area, landmark or address, or pin it on the map."
            error={errors.destination}
            disabled={isLoading}
          />
        </div>

        <LocationMapPicker
          pickup={values.pickup}
          destination={values.destination}
          activeTarget={activeTarget}
          onActiveTargetChange={setActiveTarget}
          onSelect={handleMapSelect}
          isResolving={isResolving}
          route={route}
          isRouteLoading={isRouteLoading}
          routeError={routeError}
          disabled={isLoading}
        />

        <TripSummary
          pickup={values.pickup}
          destination={values.destination}
          route={route}
          isRouteLoading={isRouteLoading}
          routeError={routeError}
        />

        <div className="filter-grid">
          <div className="field">
            <label className="field-label" htmlFor="search-departure-time">
              Departure date and time
            </label>
            <input
              id="search-departure-time"
              type="datetime-local"
              className={`field-input${errors.departureTime ? ' has-error' : ''}`.trim()}
              value={values.departureTime}
              onChange={(event) =>
                setField('departureTime', event.target.value)
              }
              disabled={isLoading}
            />
            {errors.departureTime ? (
              <p className="field-error">{errors.departureTime}</p>
            ) : null}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="search-flexibility">
              Time flexibility
            </label>
            <select
              id="search-flexibility"
              className={`field-input${errors.flexibilityMinutes ? ' has-error' : ''}`.trim()}
              value={values.flexibilityMinutes}
              onChange={(event) =>
                setField('flexibilityMinutes', event.target.value)
              }
              disabled={isLoading}
            >
              {FLEXIBILITY_OPTIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes === 0
                    ? 'Exact time'
                    : `± ${minutes} minute${minutes === 1 ? '' : 's'}`}
                </option>
              ))}
            </select>
            {errors.flexibilityMinutes ? (
              <p className="field-error">{errors.flexibilityMinutes}</p>
            ) : null}
          </div>

          <div className="field">
            <label className="field-label" htmlFor="search-seats">
              Seats required
            </label>
            <input
              id="search-seats"
              type="number"
              min={1}
              max={8}
              className={`field-input${errors.seatsRequired ? ' has-error' : ''}`.trim()}
              value={values.seatsRequired}
              onChange={(event) =>
                setField('seatsRequired', event.target.value)
              }
              disabled={isLoading}
            />
            {errors.seatsRequired ? (
              <p className="field-error">{errors.seatsRequired}</p>
            ) : null}
          </div>
        </div>

        <div className="filter-actions">
          <div>
            <label className="checkbox-field">
              <input
                type="checkbox"
                className="checkbox-input"
                checked={womenOnlyEligible && values.womenOnly}
                onChange={(event) =>
                  setField('womenOnly', event.target.checked)
                }
                disabled={isLoading || !womenOnlyEligible}
              />
              <span>Women-only rides only</span>
            </label>
            {!womenOnlyEligible ? (
              <p className="field-hint u-mt-2">
                Add “woman” to the gender field in{' '}
                <Link to="/profile">your profile</Link> to enable women-only
                rides. Open rides are searched instead.
              </p>
            ) : null}
          </div>

          <div className="u-flex u-gap-2">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleReset}
              disabled={isLoading}
            >
              Reset
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Searching…
                </>
              ) : (
                <>
                  <SearchIcon width={15} height={15} />
                  Search rides
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {error ? (
        <div className="u-mt-5">
          <Alert variant="error" title="Could not load rides">
            {error}
          </Alert>
          <button
            type="button"
            className="btn btn-secondary btn-sm u-mt-3"
            onClick={() => void searchRides()}
            disabled={isLoading}
          >
            Try again
          </button>
        </div>
      ) : null}

      {searchNote ? (
        <div className="u-mt-5">
          <Alert variant="info" title="Search note">
            {searchNote}
          </Alert>
        </div>
      ) : null}

      {confirmation ? (
        <div className="u-mt-5">
          <Alert variant="success" title="Request sent">
            {confirmation}
            <div className="quick-actions u-mt-2">
              <Link to="/rides/requests" className="quick-action">
                Review request status
                <ArrowRightIcon width={14} height={14} />
              </Link>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void refreshRequestStatuses()}
              >
                Refresh status
              </button>
            </div>
          </Alert>
        </div>
      ) : null}

      <div className="u-mt-6">
        {isLoading ? (
          <div className="card">
            <div className="loading-row">
              <span className="spinner" aria-hidden="true" />
              Finding compatible rides…
            </div>
          </div>
        ) : error ? null : !hasLoadedRides && isLoadingRides ? (
          <div className="card">
            <div className="loading-row">
              <span className="spinner" aria-hidden="true" />
              Loading available rides…
            </div>
          </div>
        ) : (
          <>
            {hasSearched && matches.length > 0 ? (
              <section>
                <p className="field-hint">
                  {totalMatches} match{totalMatches === 1 ? '' : 'es'} found
                  {candidatesEvaluated !== null
                    ? ` from ${candidatesEvaluated} candidate ride${candidatesEvaluated === 1 ? '' : 's'}`
                    : ''}
                  .
                </p>
                <h2 className="section-title u-mt-3">Recommended matches</h2>
                <div className="ride-grid u-mt-3">
                  {matches.map((match) => (
                    <RideCard
                      key={match.ride_id}
                      ride={match}
                      footer={renderJoinAction(match)}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            <section className={hasSearched ? 'u-mt-6' : ''}>
              <h2 className="section-title">
                {hasSearched ? 'Other eligible rides' : 'All available rides'}
              </h2>
              <p className="field-hint">
                Upcoming rides from all accounts with at least one seat free.
                Clear the filters to restore this full list.
              </p>
              <div className="ride-grid u-mt-3">
                {(hasSearched ? otherAvailableRides : availableRides).map(
                  (ride) => (
                    <RideCard
                      key={ride.id}
                      ride={ride}
                      footer={renderJoinAction(ride)}
                    />
                  ),
                )}
              </div>
              {((hasSearched && otherAvailableRides.length === 0) ||
                (!hasSearched && availableRides.length === 0)) && matches.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-state-icon">
                    <RouteIcon width={24} height={24} />
                  </span>
                  <h2 className="empty-state-title">No rides available yet</h2>
                  <p className="empty-state-description">
                    Try clearing your filters, widening your search, or offering
                    your own ride.
                  </p>
                  <Link to="/rides/offer" className="btn btn-primary">
                    Offer a ride
                  </Link>
                </div>
              ) : null}
            </section>

            {hasSearched ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm u-mt-4"
                onClick={handleReset}
                disabled={isLoading}
              >
                Clear filters
              </button>
            ) : null}
          </>
        )}
      </div>

      {selectedMatch ? (
        <JoinRequestDialog
          key={'ride_id' in selectedMatch ? selectedMatch.ride_id : selectedMatch.id}
          match={selectedMatch}
          onClose={() => setSelectedMatch(null)}
          onSubmitted={handleRequestSubmitted}
        />
      ) : null}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useBlocker } from 'react-router-dom'

import { Alert } from '../components/Alert'
import {
  ArrowRightIcon,
  CalendarIcon,
  PlusCircleIcon,
  RouteIcon,
  ShieldIcon,
} from '../components/Icons'
import { LocationAutocomplete } from '../components/LocationAutocomplete'
import { LocationMapPicker } from '../components/LocationMapPicker'
import { RideCard } from '../components/RideCard'
import { TripSummary } from '../components/TripSummary'
import { useAuth } from '../hooks/useAuth'
import { useMapLocationPicker } from '../hooks/useMapLocationPicker'
import type { MapSelectionTarget } from '../hooks/useMapLocationPicker'
import { useRoutePreview } from '../hooks/useRoutePreview'
import { useToast } from '../hooks/useToast'
import { getApiErrorMessage } from '../services/api'
import {
  cancelRide,
  createRide,
  deleteRide,
  fetchAllRides,
  fetchMyRides,
  hideRide,
  updateRide,
} from '../services/rides'
import type { CreateRidePayload, Ride, SelectedLocation } from '../types'
import { formatCurrency, formatDateTime } from '../utils/format'
import { isValidCoordinate } from '../utils/geo'
import { toRideLocationName } from '../utils/location'
import {
  calculatePricePerSeat,
  getRideTotalPrice,
} from '../utils/pricing'
import {
  VEHICLE_MAKE_OPTIONS,
  VEHICLE_TYPES,
  isValidVehicleType,
  normalizeVehicleMake,
} from '../utils/vehicles'

interface OfferFormValues {
  pickup: SelectedLocation | null
  destination: SelectedLocation | null
  departureTime: string
  availableSeats: string
  totalPrice: string
  vehicleMake: string
  vehicleType: string
  vehiclePlate: string
  womenOnly: boolean
}

type OfferFormErrors = Partial<Record<keyof OfferFormValues, string>>

function canDeleteRide(ride: Ride, userId: string): boolean {
  return ride.driver_id === userId && ride.status === 'scheduled'
}

function padTimePart(value: number): string {
  return String(value).padStart(2, '0')
}

function toDateTimeLocalValue(isoTimestamp: string): string {
  const date = new Date(isoTimestamp)
  if (Number.isNaN(date.getTime())) return ''

  return (
    `${date.getFullYear()}-${padTimePart(date.getMonth() + 1)}-` +
    `${padTimePart(date.getDate())}T` +
    `${padTimePart(date.getHours())}:${padTimePart(date.getMinutes())}`
  )
}

function rideToLocation(
  id: string,
  name: string,
  latitude: string,
  longitude: string,
): SelectedLocation {
  return {
    id,
    name,
    label: name,
    address: name,
    area: null,
    city: null,
    state: null,
    country: null,
    latitude: Number(latitude),
    longitude: Number(longitude),
    source: 'search',
    manuallyAdjusted: false,
  }
}

function rideToFormValues(ride: Ride): OfferFormValues {
  return {
    pickup: rideToLocation(
      `${ride.id}:origin`,
      ride.origin_name,
      ride.origin_latitude,
      ride.origin_longitude,
    ),
    destination: rideToLocation(
      `${ride.id}:destination`,
      ride.destination_name,
      ride.destination_latitude,
      ride.destination_longitude,
    ),
    departureTime: toDateTimeLocalValue(ride.departure_time),
    availableSeats: String(ride.capacity_seats ?? ride.available_seats),
    totalPrice: getRideTotalPrice(ride) ?? '0',
    vehicleMake: ride.vehicle_make ?? '',
    vehicleType: ride.vehicle_type ?? '',
    vehiclePlate: ride.vehicle_plate ?? '',
    womenOnly: ride.women_only,
  }
}

function sortOwnerRides(items: Ride[]): Ride[] {
  return [...items].sort((a, b) => {
    const aActive = a.status === 'scheduled'
    const bActive = b.status === 'scheduled'

    if (aActive !== bActive) {
      return aActive ? -1 : 1
    }

    return (
      new Date(b.departure_time).getTime() -
      new Date(a.departure_time).getTime()
    )
  })
}

const initialValues: OfferFormValues = {
  pickup: null,
  destination: null,
  departureTime: '',
  availableSeats: '3',
  totalPrice: '0',
  vehicleMake: '',
  vehicleType: '',
  vehiclePlate: '',
  womenOnly: true,
}

export default function OfferRide() {
  const { user } = useAuth()
  const { notify } = useToast()

  const [values, setValues] = useState<OfferFormValues>(initialValues)
  const [savedValues, setSavedValues] = useState<OfferFormValues>(initialValues)
  const [errors, setErrors] = useState<OfferFormErrors>({})
  const [serverError, setServerError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const publishInFlight = useRef(false)
  const [rides, setRides] = useState<Ride[]>([])
  const [allRides, setAllRides] = useState<Ride[]>([])
  const [isLoadingRides, setIsLoadingRides] = useState(true)
  const [isLoadingAllRides, setIsLoadingAllRides] = useState(true)
  const [ridesError, setRidesError] = useState('')
  const [allRidesError, setAllRidesError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [deleteTarget, setDeleteTarget] = useState<Ride | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const deleteInFlight = useRef(false)
  const [cancelTarget, setCancelTarget] = useState<Ride | null>(null)
  const [isCancelling, setIsCancelling] = useState(false)
  const cancelInFlight = useRef(false)
  const [hideTarget, setHideTarget] = useState<Ride | null>(null)
  const [isHiding, setIsHiding] = useState(false)
  const hideInFlight = useRef(false)
  const [formResetKey, setFormResetKey] = useState(0)
  const [editingRideId, setEditingRideId] = useState<string | null>(null)
  const formSectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      const [mineResult, allResult] = await Promise.allSettled([
        fetchMyRides(),
        fetchAllRides({ limit: 100 }),
      ])

      if (cancelled) return

      if (mineResult.status === 'fulfilled' && mineResult.value) {
        setRides(sortOwnerRides(mineResult.value.items))
      } else {
        setRidesError(
          getApiErrorMessage(
            mineResult.status === 'rejected' ? mineResult.reason : undefined,
            'We could not load your offered rides.',
          ),
        )
      }
      setIsLoadingRides(false)

      if (allResult.status === 'fulfilled' && allResult.value) {
        setAllRides(allResult.value.items)
      } else {
        setAllRidesError(
          getApiErrorMessage(
            allResult.status === 'rejected' ? allResult.reason : undefined,
            'We could not load all offered rides.',
          ),
        )
      }
      setIsLoadingAllRides(false)
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  function setField<K extends keyof OfferFormValues>(
    field: K,
    value: OfferFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
    setServerError('')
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

  const isDirty =
    !isSubmitting && JSON.stringify(values) !== JSON.stringify(savedValues)
  const blocker = useBlocker(isDirty)

  useEffect(() => {
    if (!isDirty) return

    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', warnBeforeUnload)
    return () => window.removeEventListener('beforeunload', warnBeforeUnload)
  }, [isDirty])

  if (!user) {
    return null
  }

  function validate(): {
    payload?: CreateRidePayload
    errors: OfferFormErrors
  } {
    const nextErrors: OfferFormErrors = {}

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

    const seats = Number(values.availableSeats)
    if (!Number.isInteger(seats) || seats < 1 || seats > 8) {
      nextErrors.availableSeats = 'Choose between 1 and 8 seats.'
    }

    const totalPriceText = values.totalPrice.trim()
    const totalPrice = Number(totalPriceText)
    if (!totalPriceText) {
      nextErrors.totalPrice = 'Enter the total ride price.'
    } else if (!Number.isFinite(totalPrice) || totalPrice < 0) {
      nextErrors.totalPrice = 'Enter a valid total ride price of 0 or more.'
    } else if (totalPrice > 100000) {
      nextErrors.totalPrice = 'Total ride price must be 100000 or less.'
    } else if (Math.abs(totalPrice * 100 - Math.round(totalPrice * 100)) > 1e-8) {
      nextErrors.totalPrice = 'Use up to 2 decimal places for the total price.'
    }

    const vehicleMake = normalizeVehicleMake(values.vehicleMake)
    if (vehicleMake.length < 2) {
      nextErrors.vehicleMake = 'Enter the vehicle make.'
    }
    if (!isValidVehicleType(values.vehicleType)) {
      nextErrors.vehicleType = 'Select a vehicle type.'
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
        origin_name: toRideLocationName(values.pickup),
        origin_latitude: values.pickup.latitude,
        origin_longitude: values.pickup.longitude,
        destination_name: toRideLocationName(values.destination),
        destination_latitude: values.destination.latitude,
        destination_longitude: values.destination.longitude,
        departure_time: new Date(values.departureTime).toISOString(),
        available_seats: seats,
        total_price: Math.round(totalPrice * 100) / 100,
        vehicle_make: vehicleMake,
        vehicle_type: values.vehicleType,
        vehicle_plate: values.vehiclePlate.trim() || null,
        women_only: values.womenOnly,
      },
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting || publishInFlight.current) return

    const result = validate()
    if (!result.payload) {
      setErrors(result.errors)
      return
    }

    publishInFlight.current = true
    setIsSubmitting(true)
    setServerError('')
    try {
      if (editingRideId) {
        await updateRide(editingRideId, result.payload)
        notify('Your ride was updated.', 'success')
        setEditingRideId(null)
        cancelMapSelection()
        setValues(initialValues)
        setSavedValues(initialValues)
        setErrors({})
        setFormResetKey((current) => current + 1)
      } else {
        await createRide(result.payload)
        notify(
          `Your ${result.payload.vehicle_make} (${result.payload.vehicle_type}) ride is now listed.`,
          'success',
        )
        cancelMapSelection()
        setValues(initialValues)
        setSavedValues(initialValues)
        setErrors({})
        setFormResetKey((current) => current + 1)
      }
      setIsLoadingRides(true)
      setReloadKey((current) => current + 1)
    } catch (error) {
      setServerError(
        getApiErrorMessage(
          error,
          editingRideId
            ? 'We could not save your changes. Please try again.'
            : 'We could not publish your ride. Please try again.',
        ),
      )
    } finally {
      publishInFlight.current = false
      setIsSubmitting(false)
    }
  }

  function startEdit(ride: Ride) {
    if (publishInFlight.current) return
    setEditingRideId(ride.id)
    setValues(rideToFormValues(ride))
    setSavedValues(rideToFormValues(ride))
    setErrors({})
    setServerError('')
    cancelMapSelection()
    setFormResetKey((current) => current + 1)
    formSectionRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'start',
    })
  }

  function cancelEdit() {
    if (publishInFlight.current) return
    setEditingRideId(null)
    setValues(initialValues)
    setSavedValues(initialValues)
    setErrors({})
    setServerError('')
    cancelMapSelection()
    setFormResetKey((current) => current + 1)
  }

  async function handleDelete() {
    if (!deleteTarget || deleteInFlight.current) return
    const rideId = deleteTarget.id
    deleteInFlight.current = true
    setIsDeleting(true)
    try {
      await deleteRide(rideId)
      setRides((current) => current.filter((ride) => ride.id !== rideId))
      notify('Ride deleted from active listings.', 'success')
      setDeleteTarget(null)
    } catch (error) {
      notify(
        getApiErrorMessage(error, 'We could not delete this ride.'),
        'error',
      )
    } finally {
      deleteInFlight.current = false
      setIsDeleting(false)
    }
  }

  async function handleCancel() {
    if (!cancelTarget || cancelInFlight.current) return
    const rideId = cancelTarget.id
    cancelInFlight.current = true
    setIsCancelling(true)
    try {
      const updated = await cancelRide(rideId)
      setRides((current) =>
        current.map((ride) => (ride.id === rideId ? updated : ride)),
      )
      notify('Ride cancelled. Participants were notified.', 'success')
      setCancelTarget(null)
    } catch (error) {
      notify(
        getApiErrorMessage(error, 'We could not cancel this ride.'),
        'error',
      )
    } finally {
      cancelInFlight.current = false
      setIsCancelling(false)
    }
  }

  async function handleHide() {
    if (!hideTarget || hideInFlight.current) return
    const rideId = hideTarget.id
    hideInFlight.current = true
    setIsHiding(true)
    try {
      await hideRide(rideId)
      setRides((current) => current.filter((ride) => ride.id !== rideId))
      notify('Ride removed from your history.', 'success')
      setHideTarget(null)
    } catch (error) {
      notify(
        getApiErrorMessage(
          error,
          'We could not remove this ride from your history.',
        ),
        'error',
      )
    } finally {
      hideInFlight.current = false
      setIsHiding(false)
    }
  }

  const calculatedPricePerSeat = calculatePricePerSeat(
    values.totalPrice,
    Number(values.availableSeats),
  )

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">
            <PlusCircleIcon width={14} height={14} />
            Offer a Ride
          </span>
          <h1 className="page-title">
            {editingRideId ? 'Edit your scheduled ride' : 'Publish a ride'}
          </h1>
          <p className="page-description">
            Share your route, vehicle make, vehicle type, departure time and
            available seats. Every listing is tied to your account.
          </p>
        </div>
        <Link to="/rides" className="btn btn-primary">
          Find a ride
          <ArrowRightIcon width={16} height={16} />
        </Link>
      </div>

      <div className="ride-page-grid u-mt-6">
        <section className="card" ref={formSectionRef}>
          <div className="card-header">
            <div>
              <h2 className="card-title">Ride details</h2>
              <p className="card-description">
                {editingRideId
                  ? 'Update any detail below. Saving keeps the same ride, driver and history.'
                  : 'Search for places or pin them on the map. Location names and coordinates are saved together.'}
              </p>
            </div>
            <ShieldIcon width={20} height={20} />
          </div>

          <form onSubmit={handleSubmit} noValidate className="form-stack u-mt-5">
            {serverError ? <Alert variant="error">{serverError}</Alert> : null}

            <div className="coordinate-grid">
              <LocationAutocomplete
                key={`pickup-${formResetKey}`}
                id="origin-location"
                label="Pickup location"
                value={values.pickup}
                onChange={(location) => {
                  if (!location) cancelMapSelection('pickup')
                  setField('pickup', location)
                }}
                placeholder="Indiranagar, Bengaluru"
                hint="Search for an area, landmark or address, or pin it on the map."
                error={errors.pickup}
                disabled={isSubmitting}
              />
              <LocationAutocomplete
                key={`destination-${formResetKey}`}
                id="destination-location"
                label="Destination location"
                value={values.destination}
                onChange={(location) => {
                  if (!location) cancelMapSelection('destination')
                  setField('destination', location)
                }}
                placeholder="Koramangala, Bengaluru"
                hint="Search for an area, landmark or address, or pin it on the map."
                error={errors.destination}
                disabled={isSubmitting}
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
              disabled={isSubmitting}
            />

            <TripSummary
              pickup={values.pickup}
              destination={values.destination}
              route={route}
              isRouteLoading={isRouteLoading}
              routeError={routeError}
            />

            <div className="coordinate-grid">
              <div className="field">
                <label className="field-label" htmlFor="departure-time">
                  Departure
                </label>
                <input
                  id="departure-time"
                  type="datetime-local"
                  className={`field-input${errors.departureTime ? ' has-error' : ''}`.trim()}
                  value={values.departureTime}
                  onChange={(event) =>
                    setField('departureTime', event.target.value)
                  }
                  disabled={isSubmitting}
                />
                {errors.departureTime ? (
                  <p className="field-error">{errors.departureTime}</p>
                ) : null}
              </div>
              <div className="field">
                <label className="field-label" htmlFor="available-seats">
                  Available seats
                </label>
                <input
                  id="available-seats"
                  type="number"
                  min={1}
                  max={8}
                  className={`field-input${errors.availableSeats ? ' has-error' : ''}`.trim()}
                  value={values.availableSeats}
                  onChange={(event) =>
                    setField('availableSeats', event.target.value)
                  }
                  disabled={isSubmitting}
                />
                {errors.availableSeats ? (
                  <p className="field-error">{errors.availableSeats}</p>
                ) : null}
              </div>
            </div>

            <div className="coordinate-grid">
              <div className="field">
                <label className="field-label" htmlFor="total-price">
                  Total Ride Price (INR)
                </label>
                <input
                  id="total-price"
                  type="number"
                  min={0}
                  max={100000}
                  step="0.01"
                  className={`field-input${errors.totalPrice ? ' has-error' : ''}`.trim()}
                  value={values.totalPrice}
                  onChange={(event) =>
                    setField('totalPrice', event.target.value)
                  }
                  aria-describedby="price-per-seat-preview"
                  disabled={isSubmitting}
                />
                <p className="field-hint" id="price-per-seat-preview">
                  Price per seat:{' '}
                  <strong>
                    {calculatedPricePerSeat != null
                      ? formatCurrency(calculatedPricePerSeat)
                      : '—'}
                  </strong>{' '}
                  (total price ÷ available seats)
                </p>
                {errors.totalPrice ? (
                  <p className="field-error">{errors.totalPrice}</p>
                ) : null}
              </div>
              <div className="field">
                <label className="field-label" htmlFor="vehicle-make">
                  Vehicle make
                </label>
                <input
                  id="vehicle-make"
                  list="vehicle-make-options"
                  autoComplete="off"
                  className={`field-input${errors.vehicleMake ? ' has-error' : ''}`.trim()}
                  value={values.vehicleMake}
                  onChange={(event) => setField('vehicleMake', event.target.value)}
                  placeholder="Honda"
                  disabled={isSubmitting}
                />
                <datalist id="vehicle-make-options">
                  {VEHICLE_MAKE_OPTIONS.map((make) => (
                    <option key={make} value={make} />
                  ))}
                </datalist>
                <p className="field-hint">
                  Choose a suggested make or enter your own.
                </p>
                {errors.vehicleMake ? (
                  <p className="field-error">{errors.vehicleMake}</p>
                ) : null}
              </div>
            </div>

            <div className="coordinate-grid">
              <div className="field">
                <label className="field-label" htmlFor="vehicle-type">
                  Vehicle type
                </label>
                <select
                  id="vehicle-type"
                  className={`field-input${errors.vehicleType ? ' has-error' : ''}`.trim()}
                  value={values.vehicleType}
                  onChange={(event) => setField('vehicleType', event.target.value)}
                  disabled={isSubmitting}
                >
                  <option value="">Select type</option>
                  {VEHICLE_TYPES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.vehicleType ? (
                  <p className="field-error">{errors.vehicleType}</p>
                ) : null}
              </div>
              <div className="field">
                <label className="field-label" htmlFor="vehicle-plate">
                  Vehicle plate
                </label>
                <input
                  id="vehicle-plate"
                  className="field-input"
                  value={values.vehiclePlate}
                  onChange={(event) =>
                    setField('vehiclePlate', event.target.value)
                  }
                  placeholder="KA01AB1234"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div>
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  className="checkbox-input"
                  checked={values.womenOnly}
                  onChange={(event) =>
                    setField('womenOnly', event.target.checked)
                  }
                  disabled={isSubmitting}
                />
                <span>Women-only preference ride</span>
              </label>
              <p className="field-hint u-mt-2">
                This label is a preference. Safe Miles does not verify any
                participant's gender in this release.
              </p>
            </div>

            <div className="profile-actions">
              <p className="profile-actions-note">
                {editingRideId
                  ? 'Discarding changes restores the original ride and clears the form.'
                  : 'You can remove a scheduled ride from active listings at any time.'}
              </p>
              {editingRideId ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={cancelEdit}
                  disabled={isSubmitting}
                >
                  Discard changes
                </button>
              ) : null}
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    {editingRideId ? 'Saving…' : 'Publishing…'}
                  </>
                ) : editingRideId ? (
                  'Save changes'
                ) : (
                  <>
                    <PlusCircleIcon width={16} height={16} />
                    Publish ride
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Your offered rides</h2>
              <p className="card-description">
                Upcoming and past rides published from this account.
              </p>
            </div>
            <PlusCircleIcon width={20} height={20} />
          </div>

          {ridesError ? (
            <div className="u-mt-4">
              <Alert variant="error">{ridesError}</Alert>
            </div>
          ) : null}

          {isLoadingRides ? (
            <div className="loading-row u-mt-4">
              <span className="spinner" aria-hidden="true" />
              Loading your rides…
            </div>
          ) : rides.length === 0 ? (
            <p className="field-hint u-mt-4">
              You have not published a ride yet.
            </p>
          ) : (
            <div className="ride-list u-mt-4">
              {rides.map((ride) => {
                const isOwner = ride.driver_id === user.id
                const showDelete = canDeleteRide(ride, user.id)
                const showHide =
                  isOwner && ride.status === 'cancelled'

                return (
                  <RideCard
                    key={ride.id}
                    ride={ride}
                    footer={
                      showDelete ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm btn-block"
                            aria-label={`Edit Ride: ${ride.origin_name} to ${ride.destination_name}`}
                            onClick={() => startEdit(ride)}
                            disabled={editingRideId === ride.id}
                          >
                            {editingRideId === ride.id
                              ? 'Editing…'
                              : 'Edit Ride'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm btn-block"
                            aria-label={`Cancel Ride: ${ride.origin_name} to ${ride.destination_name}`}
                            onClick={() => {
                              setDeleteTarget(null)
                              setHideTarget(null)
                              setCancelTarget(ride)
                            }}
                          >
                            Cancel Ride
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm btn-block"
                            aria-label={`Delete Ride: ${ride.origin_name} to ${ride.destination_name}`}
                            onClick={() => {
                              setCancelTarget(null)
                              setHideTarget(null)
                              setDeleteTarget(ride)
                            }}
                          >
                            Delete Ride
                          </button>
                        </>
                      ) : showHide ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm btn-block"
                          aria-label={`Remove from History: ${ride.origin_name} to ${ride.destination_name}`}
                          onClick={() => {
                            setCancelTarget(null)
                            setDeleteTarget(null)
                            setHideTarget(ride)
                          }}
                        >
                          Remove from History
                        </button>
                      ) : null
                    }
                  />
                )
              })}
            </div>
          )}
        </section>
      </div>

      <section className="card u-mt-6">
        <div className="card-header">
          <div>
            <h2 className="card-title">All offered rides</h2>
            <p className="card-description">
              Upcoming rides published by all Safe Miles accounts. Your own
              rides are marked below.
            </p>
          </div>
          <RouteIcon width={20} height={20} />
        </div>

        {allRidesError ? (
          <div className="u-mt-4">
            <Alert variant="error">{allRidesError}</Alert>
          </div>
        ) : null}

        {isLoadingAllRides ? (
          <div className="loading-row u-mt-4">
            <span className="spinner" aria-hidden="true" />
            Loading all offered rides…
          </div>
        ) : allRides.length === 0 ? (
          <p className="field-hint u-mt-4">
            No rides have been offered yet.
          </p>
        ) : (
          <div className="ride-list u-mt-4">
            {allRides.map((ride) => (
              <RideCard
                key={ride.id}
                ride={ride}
                footer={
                  <>
                    {ride.driver_id === user.id ? (
                      <span className="badge badge-primary">Your ride</span>
                    ) : null}
                    <Link
                      to="/rides"
                      className="btn btn-secondary btn-sm btn-block"
                    >
                      View in Find Ride
                    </Link>
                  </>
                }
              />
            ))}
          </div>
        )}
      </section>

      {deleteTarget ? (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-ride-title"
          aria-describedby="delete-ride-description"
        >
          <div className="modal-panel">
            <h2 className="modal-title" id="delete-ride-title">
              Delete this ride?
            </h2>
            <div className="modal-ride-summary">
              <p className="ride-route">
                <span>{deleteTarget.origin_name}</span>
                <ArrowRightIcon width={16} height={16} />
                <span>{deleteTarget.destination_name}</span>
              </p>
              <p className="ride-meta">
                <CalendarIcon width={14} height={14} />
                {formatDateTime(deleteTarget.departure_time)}
              </p>
            </div>
            <p className="modal-body" id="delete-ride-description">
              Are you sure you want to remove this ride from active listings?
              This action cannot be undone from your active rides.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
              >
                Keep Ride
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void handleDelete()}
                disabled={isDeleting}
              >
                {isDeleting ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    Deleting…
                  </>
                ) : (
                  'Delete Ride'
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {cancelTarget ? (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-ride-title"
          aria-describedby="cancel-ride-description"
        >
          <div className="modal-panel">
            <h2 className="modal-title" id="cancel-ride-title">
              Cancel this ride?
            </h2>
            <div className="modal-ride-summary">
              <p className="ride-route">
                <span>{cancelTarget.origin_name}</span>
                <ArrowRightIcon width={16} height={16} />
                <span>{cancelTarget.destination_name}</span>
              </p>
              <p className="ride-meta">
                <CalendarIcon width={14} height={14} />
                {formatDateTime(cancelTarget.departure_time)}
              </p>
            </div>
            <p className="modal-body" id="cancel-ride-description">
              Participants will be notified and the ride will close to new
              requests. Ride history is preserved.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCancelTarget(null)}
                disabled={isCancelling}
              >
                Keep Ride
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void handleCancel()}
                disabled={isCancelling}
              >
                {isCancelling ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    Cancelling…
                  </>
                ) : (
                  'Cancel Ride'
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {hideTarget ? (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hide-ride-title"
          aria-describedby="hide-ride-description"
        >
          <div className="modal-panel">
            <h2 className="modal-title" id="hide-ride-title">
              Remove this ride from history?
            </h2>
            <div className="modal-ride-summary">
              <p className="ride-route">
                <span>{hideTarget.origin_name}</span>
                <ArrowRightIcon width={16} height={16} />
                <span>{hideTarget.destination_name}</span>
              </p>
              <p className="ride-meta">
                <CalendarIcon width={14} height={14} />
                {formatDateTime(hideTarget.departure_time)}
              </p>
            </div>
            <p className="modal-body" id="hide-ride-description">
              This cancelled ride will be removed from your personal ride
              history. The ride record and all trip history are preserved.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setHideTarget(null)}
                disabled={isHiding}
              >
                Keep Ride
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void handleHide()}
                disabled={isHiding}
              >
                {isHiding ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    Removing…
                  </>
                ) : (
                  'Remove from History'
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {blocker.state === 'blocked' ? (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-offer-title"
          aria-describedby="leave-offer-description"
        >
          <div className="modal-panel">
            <h2 className="modal-title" id="leave-offer-title">
              Leave without saving?
            </h2>
            <p className="modal-body" id="leave-offer-description">
              This ride form has unsaved changes. Stay to keep editing, or leave
              to discard them. Nothing has been published.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => blocker.reset?.()}
              >
                Keep editing
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => blocker.proceed?.()}
              >
                Discard and leave
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

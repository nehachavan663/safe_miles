import { useCallback, useEffect, useRef, useState } from 'react'

import { getApiErrorMessage } from '../services/api'
import { fetchIncomingRequests, fetchMyBookings } from '../services/bookings'
import { fetchNotifications } from '../services/notifications'
import { fetchMyRides } from '../services/rides'
import { fetchTrips } from '../services/trips'
import type {
  AppNotification,
  Booking,
  JoinRequest,
  Ride,
  Trip,
} from '../types'

export interface DashboardResource<T> {
  data: T | null
  isLoading: boolean
  error: string
}

export interface DashboardData {
  trips: DashboardResource<Trip[]>
  bookings: DashboardResource<Booking[]>
  incomingRequests: DashboardResource<JoinRequest[]>
  offeredRides: DashboardResource<Ride[]>
  notifications: DashboardResource<AppNotification[]>
}

function loadingResource<T>(): DashboardResource<T> {
  return { data: null, isLoading: true, error: '' }
}

function initialData(): DashboardData {
  return {
    trips: loadingResource(),
    bookings: loadingResource(),
    incomingRequests: loadingResource(),
    offeredRides: loadingResource(),
    notifications: loadingResource(),
  }
}

function toResource<T>(
  result: PromiseSettledResult<T>,
  fallbackMessage: string,
): DashboardResource<T> {
  if (result.status === 'fulfilled') {
    return { data: result.value, isLoading: false, error: '' }
  }

  return {
    data: null,
    isLoading: false,
    error: getApiErrorMessage(result.reason, fallbackMessage),
  }
}

export function useDashboardData(userId: string | undefined) {
  const [data, setData] = useState<DashboardData>(initialData)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const requestIdRef = useRef(0)
  const loadedUserIdRef = useRef<string | undefined>(undefined)

  const reload = useCallback(async () => {
    if (!userId) return

    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId
    const shouldReset = loadedUserIdRef.current !== userId
    loadedUserIdRef.current = userId
    setIsRefreshing(true)
    setData((current) =>
      shouldReset
        ? initialData()
        : {
            trips: {
              ...current.trips,
              isLoading: current.trips.data === null,
              error: '',
            },
            bookings: {
              ...current.bookings,
              isLoading: current.bookings.data === null,
              error: '',
            },
            incomingRequests: {
              ...current.incomingRequests,
              isLoading: current.incomingRequests.data === null,
              error: '',
            },
            offeredRides: {
              ...current.offeredRides,
              isLoading: current.offeredRides.data === null,
              error: '',
            },
            notifications: {
              ...current.notifications,
              isLoading: current.notifications.data === null,
              error: '',
            },
          },
    )

    const [
      tripsResult,
      bookingsResult,
      incomingResult,
      offeredResult,
      notificationsResult,
    ] = await Promise.allSettled([
      fetchTrips(),
      fetchMyBookings(),
      fetchIncomingRequests(),
      fetchMyRides().then((rides) => rides.items),
      fetchNotifications(),
    ])

    if (requestId !== requestIdRef.current) return

    setData({
      trips: toResource(tripsResult, 'Could not load your trips.'),
      bookings: toResource(bookingsResult, 'Could not load your bookings.'),
      incomingRequests: toResource(
        incomingResult,
        'Could not load incoming requests.',
      ),
      offeredRides: toResource(
        offeredResult,
        'Could not load your offered rides.',
      ),
      notifications: toResource(
        notificationsResult,
        'Could not load notifications.',
      ),
    })
    setIsRefreshing(false)
  }, [userId])

  useEffect(() => {
    if (!userId) {
      requestIdRef.current += 1
      loadedUserIdRef.current = undefined
      return
    }

    let active = true
    void Promise.resolve().then(() => {
      if (active) void reload()
    })

    return () => {
      active = false
      requestIdRef.current += 1
    }
  }, [reload, userId])

  return { data, isRefreshing, reload }
}

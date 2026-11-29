import { useEffect, useState } from 'react'

import { fetchRoadRoute } from '../services/routing'
import type { RoadRoute, SelectedLocation } from '../types'

export interface RoutePreviewState {
  route: RoadRoute | null
  isLoading: boolean
  error: string | null
}

interface RouteState {
  key: string
  route: RoadRoute | null
  error: string | null
}

export function useRoutePreview(
  pickup: SelectedLocation | null,
  destination: SelectedLocation | null,
): RoutePreviewState {
  const [state, setState] = useState<RouteState>({
    key: '',
    route: null,
    error: null,
  })

  const pickupLatitude = pickup?.latitude
  const pickupLongitude = pickup?.longitude
  const destinationLatitude = destination?.latitude
  const destinationLongitude = destination?.longitude
  const routeKey =
    pickupLatitude !== undefined &&
    pickupLongitude !== undefined &&
    destinationLatitude !== undefined &&
    destinationLongitude !== undefined
      ? `${pickupLatitude},${pickupLongitude};${destinationLatitude},${destinationLongitude}`
      : ''

  useEffect(() => {
    if (
      !routeKey ||
      pickupLatitude === undefined ||
      pickupLongitude === undefined ||
      destinationLatitude === undefined ||
      destinationLongitude === undefined
    ) {
      return
    }

    const controller = new AbortController()
    let active = true

    fetchRoadRoute(
      { latitude: pickupLatitude, longitude: pickupLongitude },
      { latitude: destinationLatitude, longitude: destinationLongitude },
      controller.signal,
    )
      .then((route) => {
        if (active) {
          setState({ key: routeKey, route, error: null })
        }
      })
      .catch((requestError: unknown) => {
        if (!active || controller.signal.aborted) return
        setState({
          key: routeKey,
          route: null,
          error:
            requestError instanceof Error
              ? requestError.message
              : 'Road route is temporarily unavailable.',
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [
    routeKey,
    pickupLatitude,
    pickupLongitude,
    destinationLatitude,
    destinationLongitude,
  ])

  const isCurrent = Boolean(routeKey) && state.key === routeKey

  return {
    route: isCurrent ? state.route : null,
    isLoading: Boolean(routeKey) && !isCurrent,
    error: isCurrent ? state.error : null,
  }
}

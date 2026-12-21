import { normalizeCoordinate } from '../utils/geo'
import { api } from './api'
import type {
  CreateRidePayload,
  Ride,
  RideFilters,
  RideList,
  RideMatchesResponse,
  RideMatchPayload,
  UpdateRidePayload,
} from '../types'

function normalizeOptionalCoordinate(value: number | undefined) {
  return value == null ? value : normalizeCoordinate(value)
}

function normalizeRidePayload(payload: CreateRidePayload): CreateRidePayload {
  return {
    ...payload,
    origin_latitude: normalizeCoordinate(payload.origin_latitude),
    origin_longitude: normalizeCoordinate(payload.origin_longitude),
    destination_latitude: normalizeCoordinate(payload.destination_latitude),
    destination_longitude: normalizeCoordinate(payload.destination_longitude),
  }
}

function normalizeRideUpdatePayload(payload: UpdateRidePayload): UpdateRidePayload {
  return {
    ...payload,
    origin_latitude: normalizeOptionalCoordinate(payload.origin_latitude),
    origin_longitude: normalizeOptionalCoordinate(payload.origin_longitude),
    destination_latitude: normalizeOptionalCoordinate(payload.destination_latitude),
    destination_longitude: normalizeOptionalCoordinate(payload.destination_longitude),
  }
}

function normalizeMatchPayload(payload: RideMatchPayload): RideMatchPayload {
  return {
    ...payload,
    pickup_latitude: normalizeCoordinate(payload.pickup_latitude),
    pickup_longitude: normalizeCoordinate(payload.pickup_longitude),
    destination_latitude: normalizeCoordinate(payload.destination_latitude),
    destination_longitude: normalizeCoordinate(payload.destination_longitude),
  }
}

export async function createRide(payload: CreateRidePayload): Promise<Ride> {
  const response = await api.post<Ride>('/rides', normalizeRidePayload(payload))
  return response.data
}

export async function updateRide(
  rideId: string,
  payload: UpdateRidePayload,
): Promise<Ride> {
  const response = await api.patch<Ride>(
    `/rides/${rideId}`,
    normalizeRideUpdatePayload(payload),
  )
  return response.data
}

function normalizeRideFilters(filters: RideFilters): RideFilters {
  return {
    ...filters,
    pickup_latitude: normalizeOptionalCoordinate(filters.pickup_latitude),
    pickup_longitude: normalizeOptionalCoordinate(filters.pickup_longitude),
    destination_latitude: normalizeOptionalCoordinate(filters.destination_latitude),
    destination_longitude: normalizeOptionalCoordinate(filters.destination_longitude),
  }
}

export async function fetchRides(filters: RideFilters = {}): Promise<RideList> {
  const response = await api.get<RideList>('/rides', {
    params: normalizeRideFilters(filters),
  })
  return response.data
}

export async function fetchAllRides(
  filters: RideFilters = {},
): Promise<RideList> {
  const response = await api.get<RideList>('/rides/all', {
    params: normalizeRideFilters(filters),
  })
  return response.data
}

export async function fetchRideMatches(
  payload: RideMatchPayload,
): Promise<RideMatchesResponse> {
  const response = await api.post<RideMatchesResponse>(
    '/rides/matches',
    normalizeMatchPayload(payload),
  )
  return response.data
}

export async function fetchMyRides(): Promise<RideList> {
  const response = await api.get<RideList>('/rides/mine')
  return response.data
}

export async function fetchRide(rideId: string): Promise<Ride> {
  const response = await api.get<Ride>(`/rides/${rideId}`)
  return response.data
}

export async function cancelRide(rideId: string): Promise<Ride> {
  const response = await api.post<Ride>(`/rides/${rideId}/cancel`)
  return response.data
}

export async function deleteRide(rideId: string): Promise<Ride> {
  const response = await api.delete<Ride>(`/rides/${rideId}`)
  return response.data
}

export async function hideRide(rideId: string): Promise<Ride> {
  const response = await api.post<Ride>(`/rides/${rideId}/hide`)
  return response.data
}

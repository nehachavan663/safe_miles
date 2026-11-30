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

export async function createRide(payload: CreateRidePayload): Promise<Ride> {
  const response = await api.post<Ride>('/rides', payload)
  return response.data
}

export async function updateRide(
  rideId: string,
  payload: UpdateRidePayload,
): Promise<Ride> {
  const response = await api.patch<Ride>(`/rides/${rideId}`, payload)
  return response.data
}

export async function fetchRides(filters: RideFilters = {}): Promise<RideList> {
  const response = await api.get<RideList>('/rides', { params: filters })
  return response.data
}

export async function fetchAllRides(
  filters: RideFilters = {},
): Promise<RideList> {
  const response = await api.get<RideList>('/rides/all', { params: filters })
  return response.data
}

export async function fetchRideMatches(
  payload: RideMatchPayload,
): Promise<RideMatchesResponse> {
  const response = await api.post<RideMatchesResponse>('/rides/matches', payload)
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

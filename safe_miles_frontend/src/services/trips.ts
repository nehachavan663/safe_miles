import { api } from './api'
import type { Trip } from '../types'

export async function fetchTrips(): Promise<Trip[]> {
  const response = await api.get<Trip[]>('/trips')
  return response.data
}

export async function fetchTrip(rideId: string): Promise<Trip> {
  const response = await api.get<Trip>(`/trips/${rideId}`)
  return response.data
}

export async function startTrip(rideId: string): Promise<Trip> {
  const response = await api.post<Trip>(`/trips/${rideId}/start`)
  return response.data
}

export async function completeTrip(rideId: string): Promise<Trip> {
  const response = await api.post<Trip>(`/trips/${rideId}/complete`)
  return response.data
}

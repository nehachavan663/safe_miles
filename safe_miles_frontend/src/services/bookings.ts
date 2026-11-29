import { api } from './api'
import type {
  Booking,
  JoinRequest,
  JoinRequestPayload,
} from '../types'

export async function createJoinRequest(
  payload: JoinRequestPayload,
): Promise<JoinRequest> {
  const response = await api.post<JoinRequest>('/rides/join-requests', payload)
  return response.data
}

export async function fetchIncomingRequests(): Promise<JoinRequest[]> {
  const response = await api.get<JoinRequest[]>('/rides/join-requests/incoming')
  return response.data
}

export async function fetchOutgoingRequests(): Promise<JoinRequest[]> {
  const response = await api.get<JoinRequest[]>('/rides/join-requests/outgoing')
  return response.data
}

export async function fetchMyBookings(): Promise<Booking[]> {
  const response = await api.get<Booking[]>('/rides/bookings/mine')
  return response.data
}

export async function approveJoinRequest(
  requestId: string,
): Promise<JoinRequest> {
  const response = await api.post<JoinRequest>(
    `/rides/join-requests/${requestId}/approve`,
  )
  return response.data
}

export async function rejectJoinRequest(
  requestId: string,
): Promise<JoinRequest> {
  const response = await api.post<JoinRequest>(
    `/rides/join-requests/${requestId}/reject`,
  )
  return response.data
}

export async function cancelJoinRequest(
  requestId: string,
): Promise<JoinRequest> {
  const response = await api.post<JoinRequest>(
    `/rides/join-requests/${requestId}/cancel`,
  )
  return response.data
}

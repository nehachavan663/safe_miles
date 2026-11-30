import { api } from './api'
import type {
  EmergencyAlert,
  EmergencyAlertPayload,
  EmergencyAlertResponse,
  EmergencyAlertStatus,
  LatestTripLocations,
  SafetyReport,
  SafetyReportPayload,
  SafetyReportReviewStatus,
  TripLocation,
  TrustedContact,
  TrustedContactPayload,
  TrustedContactUpdate,
} from '../types'

export async function fetchTrustedContacts(): Promise<TrustedContact[]> {
  const response = await api.get<TrustedContact[]>('/trusted-contacts')
  return response.data
}

export async function createTrustedContact(
  payload: TrustedContactPayload,
): Promise<TrustedContact> {
  const response = await api.post<TrustedContact>('/trusted-contacts', payload)
  return response.data
}

export async function updateTrustedContact(
  contactId: string,
  payload: TrustedContactUpdate,
): Promise<TrustedContact> {
  const response = await api.put<TrustedContact>(
    `/trusted-contacts/${contactId}`,
    payload,
  )
  return response.data
}

export async function deleteTrustedContact(contactId: string): Promise<void> {
  await api.delete(`/trusted-contacts/${contactId}`)
}

export async function fetchTripLocations(rideId: string): Promise<TripLocation[]> {
  const response = await api.get<TripLocation[]>(`/trips/${rideId}/locations`)
  return response.data
}

export async function fetchLatestTripLocations(
  rideId: string,
): Promise<LatestTripLocations> {
  const response = await api.get<LatestTripLocations>(
    `/trips/${rideId}/locations/latest`,
  )
  return response.data
}

export async function shareTripLocation(
  rideId: string,
  latitude: number,
  longitude: number,
  accuracy?: number | null,
): Promise<TripLocation> {
  const response = await api.post<TripLocation>(`/trips/${rideId}/locations`, {
    latitude,
    longitude,
    ...(accuracy != null ? { accuracy } : {}),
  })
  return response.data
}

export async function createEmergencyAlert(
  payload: EmergencyAlertPayload,
): Promise<EmergencyAlertResponse> {
  const response = await api.post<EmergencyAlertResponse>(
    '/emergency-alerts',
    payload,
  )
  return response.data
}

export async function fetchMyEmergencyAlerts(): Promise<EmergencyAlert[]> {
  const response = await api.get<EmergencyAlert[]>('/emergency-alerts/me')
  return response.data
}

export async function resolveEmergencyAlert(
  alertId: string,
  status: EmergencyAlertStatus,
): Promise<EmergencyAlert> {
  const response = await api.post<EmergencyAlert>(
    `/emergency-alerts/${alertId}/resolve`,
    { status },
  )
  return response.data
}

export async function createSafetyReport(
  payload: SafetyReportPayload,
): Promise<SafetyReport> {
  const response = await api.post<SafetyReport>('/safety-reports', payload)
  return response.data
}

export async function fetchMySafetyReports(): Promise<SafetyReport[]> {
  const response = await api.get<SafetyReport[]>('/safety-reports/me')
  return response.data
}

export async function fetchAdminSafetyReports(): Promise<SafetyReport[]> {
  const response = await api.get<SafetyReport[]>('/admin/safety-reports')
  return response.data
}

export async function reviewSafetyReport(
  reportId: string,
  status: SafetyReportReviewStatus,
): Promise<SafetyReport> {
  const response = await api.post<SafetyReport>(
    `/admin/safety-reports/${reportId}/review`,
    { status },
  )
  return response.data
}

export async function fetchAdminEmergencyAlerts(): Promise<EmergencyAlert[]> {
  const response = await api.get<EmergencyAlert[]>('/admin/emergency-alerts')
  return response.data
}

export async function resolveAdminEmergencyAlert(
  alertId: string,
  status: EmergencyAlertStatus,
): Promise<EmergencyAlert> {
  const response = await api.post<EmergencyAlert>(
    `/admin/emergency-alerts/${alertId}/resolve`,
    { status },
  )
  return response.data
}

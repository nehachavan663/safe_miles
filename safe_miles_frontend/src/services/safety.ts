import {
  normalizeAccuracy,
  normalizeCoordinate,
} from '../utils/geo'
import { api } from './api'
import type {
  AdminEmergencyAlertRead,
  AdminRetryResult,
  EmergencyAccessInfo,
  EmergencyAlert,
  EmergencyAlertDetail,
  EmergencyAlertPayload,
  EmergencyAlertResponse,
  EmergencyAlertStatus,
  LatestTripLocations,
  SosDeliveryConfig,
  SosDeliveryRecord,
  SosLocationInfo,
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

function normalizeOptionalAccuracy(accuracy: number | null | undefined) {
  return accuracy != null && Number.isFinite(accuracy)
    ? normalizeAccuracy(accuracy)
    : accuracy
}

export async function shareTripLocation(
  rideId: string,
  latitude: number,
  longitude: number,
  accuracy?: number | null,
): Promise<TripLocation> {
  const response = await api.post<TripLocation>(`/trips/${rideId}/locations`, {
    latitude: normalizeCoordinate(latitude),
    longitude: normalizeCoordinate(longitude),
    ...(accuracy != null
      ? { accuracy: normalizeOptionalAccuracy(accuracy) }
      : {}),
  })
  return response.data
}

export async function createEmergencyAlert(
  payload: EmergencyAlertPayload,
): Promise<EmergencyAlertResponse> {
  const response = await api.post<EmergencyAlertResponse>('/emergency-alerts', {
    ...payload,
    latitude:
      payload.latitude == null ? payload.latitude : normalizeCoordinate(payload.latitude),
    longitude:
      payload.longitude == null
        ? payload.longitude
        : normalizeCoordinate(payload.longitude),
    accuracy: normalizeOptionalAccuracy(payload.accuracy),
  })
  return response.data
}

export async function fetchEmergencyDeliveryConfig(): Promise<SosDeliveryConfig> {
  const response = await api.get<SosDeliveryConfig>('/emergency-alerts/config')
  return response.data
}

export async function fetchMyEmergencyAlerts(): Promise<EmergencyAlert[]> {
  const response = await api.get<EmergencyAlert[]>('/emergency-alerts/me')
  return response.data
}

export async function fetchActiveEmergencyAlert(): Promise<EmergencyAlertDetail | null> {
  const response = await api.get<EmergencyAlertDetail | null>(
    '/emergency-alerts/active',
  )
  return response.data
}

export async function fetchEmergencyAlertDetail(
  alertId: string,
): Promise<EmergencyAlertDetail> {
  const response = await api.get<EmergencyAlertDetail>(
    `/emergency-alerts/${alertId}`,
  )
  return response.data
}

export async function fetchEmergencyAlertDeliveries(
  alertId: string,
): Promise<SosDeliveryRecord[]> {
  const response = await api.get<SosDeliveryRecord[]>(
    `/emergency-alerts/${alertId}/deliveries`,
  )
  return response.data
}

export async function fetchEmergencyAlertLocation(
  alertId: string,
): Promise<SosLocationInfo> {
  const response = await api.get<SosLocationInfo>(
    `/emergency-alerts/${alertId}/location`,
  )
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

export async function fetchEmergencyAccess(
  token: string,
): Promise<EmergencyAccessInfo> {
  const response = await api.get<EmergencyAccessInfo>(
    `/emergency-access/${encodeURIComponent(token)}`,
  )
  return response.data
}

export async function fetchAdminEmergencyAlerts(): Promise<EmergencyAlert[]> {
  const response = await api.get<EmergencyAlert[]>('/admin/emergency-alerts')
  return response.data
}

export async function fetchAdminEmergencyMonitoring(): Promise<
  AdminEmergencyAlertRead[]
> {
  const response = await api.get<AdminEmergencyAlertRead[]>(
    '/admin/emergency-alerts/monitoring',
  )
  return response.data
}

export async function retryAdminEmergencyDeliveries(
  alertId: string,
): Promise<AdminRetryResult> {
  const response = await api.post<AdminRetryResult>(
    `/admin/emergency-alerts/${alertId}/retry`,
  )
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

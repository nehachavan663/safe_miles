export interface ApiInfo {
  name: string
  version: string
  status: string
  docs: string
  health: string
  api?: string
}

export interface HealthStatus {
  status: string
  database?: string
}

export interface NavItem {
  label: string
  to: string
  end?: boolean
}

export type UserRole = 'passenger' | 'driver' | 'admin'

export interface User {
  id: string
  full_name: string
  username: string
  email: string
  phone?: string | null
  date_of_birth?: string | null
  role: UserRole
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface RegisterPayload {
  full_name: string
  username: string
  email: string
  password: string
  confirm_password: string
  accept_terms: boolean
}

export interface LoginPayload {
  email: string
  password: string
}

export interface UpdateProfilePayload {
  full_name?: string
  username?: string
  phone?: string | null
  date_of_birth?: string | null
}

export interface UserPreferences {
  booking_notifications: boolean
  ride_notifications: boolean
  trip_notifications: boolean
  allow_trip_location_sharing: boolean
}

export type UserPreferencesUpdate = Partial<UserPreferences>

export interface EmailChangePayload {
  new_email: string
  current_password: string
}

export interface PasswordChangePayload {
  current_password: string
  new_password: string
  confirm_password: string
}

export interface CsrfResponse {
  csrf_token: string
}

export interface MessageResponse {
  message: string
}

export interface RideDriver {
  id: string
  full_name: string
  username: string
  is_verified?: boolean
  verification_status?: string
  average_rating?: number | null
  rating_count?: number | null
  completed_trips?: number | null
}

export interface Ride {
  id: string
  driver_id: string
  origin_name: string
  origin_latitude: string
  origin_longitude: string
  destination_name: string
  destination_latitude: string
  destination_longitude: string
  departure_time: string
  available_seats: number
  capacity_seats?: number
  price_per_seat: string
  total_price?: string | null
  vehicle_make: string | null
  vehicle_type: string | null
  vehicle_plate: string | null
  women_only: boolean
  status: string
  created_at: string
  driver: RideDriver
  pickup_distance_km?: number | null
  destination_distance_km?: number | null
}

export interface RideList {
  items: Ride[]
  total: number
}

export interface CreateRidePayload {
  origin_name: string
  origin_latitude: number
  origin_longitude: number
  destination_name: string
  destination_latitude: number
  destination_longitude: number
  departure_time: string
  available_seats: number
  total_price?: number
  price_per_seat?: number
  vehicle_make: string
  vehicle_type: string
  vehicle_plate?: string | null
  women_only: boolean
}

export type UpdateRidePayload = Partial<CreateRidePayload>

export interface RideFilters {
  origin?: string
  destination?: string
  departure_date?: string
  departure_after?: string
  departure_before?: string
  women_only?: boolean
  min_available_seats?: number
  pickup_latitude?: number
  pickup_longitude?: number
  destination_latitude?: number
  destination_longitude?: number
  pickup_radius_km?: number
  destination_radius_km?: number
  limit?: number
  offset?: number
}

export type LocationSource = 'search' | 'map'

export interface LocationSuggestion {
  id: string
  name: string
  label: string
  address: string
  area: string | null
  city: string | null
  state: string | null
  country: string | null
  latitude: number
  longitude: number
}

export interface SelectedLocation extends LocationSuggestion {
  source: LocationSource
  manuallyAdjusted?: boolean
  addressLookupFailed?: boolean
}

export interface RideMatchPayload {
  pickup_name: string
  pickup_latitude: number
  pickup_longitude: number
  destination_name: string
  destination_latitude: number
  destination_longitude: number
  desired_departure_time: string
  time_flexibility_minutes: number
  seats_required: number
  women_only: boolean
}

export interface RideMatchSearch {
  pickup_name: string
  pickup_latitude: string
  pickup_longitude: string
  destination_name: string
  destination_latitude: string
  destination_longitude: string
  desired_departure_time: string
  time_flexibility_minutes: number
  seats_required: number
  women_only: boolean
  women_only_eligible: boolean
  eligibility_note: string | null
}

export interface RideMatch {
  ride_id: string
  driver: RideDriver
  origin_name: string
  origin_latitude: string
  origin_longitude: string
  destination_name: string
  destination_latitude: string
  destination_longitude: string
  departure_time: string
  available_seats: number
  price_per_seat: string
  total_price?: string | null
  vehicle_make: string | null
  vehicle_type: string | null
  vehicle_plate: string | null
  women_only: boolean
  status: string
  match_rank?: number
  compatibility_score: number
  route_compatibility_score: number
  time_compatibility_score: number
  proximity_score: number
  seat_compatibility_score?: number
  trust_score?: number
  preference_score: number
  pickup_distance_km: number
  destination_distance_km: number
  departure_time_difference_minutes: number
  direction_difference_degrees: number
  explanations: string[]
  route_estimation_note: string
}

export interface RideMatchesResponse {
  matches: RideMatch[]
  total_matches: number
  candidates_evaluated: number
  search: RideMatchSearch
}

export interface RoadRoute {
  coordinates: Array<[number, number]>
  distanceKm: number
  durationMinutes: number
}

export type JoinRequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'

export type BookingStatus = 'confirmed' | 'cancelled' | 'completed'

export interface BookingRide {
  id: string
  origin_name: string
  destination_name: string
  departure_time: string
  available_seats: number
  capacity_seats?: number
  price_per_seat: string
  total_price?: string | null
  vehicle_make?: string | null
  vehicle_type?: string | null
  vehicle_plate?: string | null
  women_only: boolean
  status: string
  driver: RideDriver
}

export interface RequestPerson {
  id: string
  full_name: string
  username: string
}

export interface JoinRequestPayload {
  ride_id: string
  seats_requested: number
}

export interface JoinRequest {
  id: string
  ride_id: string | null
  ride: BookingRide | null
  passenger: RequestPerson
  pickup_name: string
  dropoff_name: string
  desired_departure_time: string
  seats_requested: number
  status: JoinRequestStatus
  created_at: string
}

export interface Booking {
  id: string
  ride_id: string
  ride: BookingRide
  passenger: RequestPerson
  seats_booked: number
  total_price: string
  status: BookingStatus
  created_at: string
}

export type TripStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled'

export interface TripBooking {
  id: string
  passenger: RequestPerson
  seats_booked: number
  total_price: string
  status: BookingStatus
  created_at: string
}

export interface Trip {
  id: string
  status: TripStatus
  origin_name: string
  origin_latitude: string
  origin_longitude: string
  destination_name: string
  destination_latitude: string
  destination_longitude: string
  departure_time: string
  started_at: string | null
  completed_at: string | null
  available_seats: number
  capacity_seats?: number
  price_per_seat: string
  total_price?: string | null
  vehicle_make: string | null
  vehicle_type: string | null
  vehicle_plate: string | null
  women_only: boolean
  driver: RideDriver
  bookings: TripBooking[]
  viewer_role: 'driver' | 'passenger'
  your_booking: TripBooking | null
}

export interface AppNotification {
  id: string
  type: string
  title: string
  message: string
  reference_id: string | null
  is_read: boolean
  created_at: string
}

export interface TrustedContact {
  id: string
  name: string
  phone: string
  email: string | null
  relationship: string | null
  is_primary: boolean
  created_at: string
  updated_at: string
}

export interface TrustedContactPayload {
  name: string
  phone: string
  email?: string | null
  relationship?: string | null
  is_primary?: boolean
}

export type TrustedContactUpdate = Partial<TrustedContactPayload>

export interface TripLocation {
  id: string
  ride_id: string
  user_id: string | null
  latitude: string
  longitude: string
  accuracy: string | null
  recorded_at: string
}

export interface LatestTripLocations {
  locations: TripLocation[]
  /** UUIDs of participants who have not yet shared a location */
  pending_user_ids: string[]
}

export interface TripLocationPayload {
  latitude: number
  longitude: number
  accuracy?: number | null
}

export type EmergencyAlertStatusValue = 'active' | 'resolved' | 'false_alarm'
export type ExternalDeliveryState =
  | 'none'
  | 'unavailable'
  | 'queued'
  | 'accepted'
  | 'partial'
  | 'delivered'
  | 'failed'
export type SosDeliveryMode = 'disabled' | 'mock' | 'sandbox' | 'live'
export type SosDeliveryChannel = 'sms' | 'email'
export type SosDeliveryStatus =
  | 'pending'
  | 'queued'
  | 'sending'
  | 'accepted'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'retrying'
  | 'undeliverable'
  | 'cancelled'

export interface EmergencyAlert {
  id: string
  user_id: string
  ride_id: string | null
  latitude: string | null
  longitude: string | null
  location_recorded_at: string | null
  location_accuracy: string | null
  message: string | null
  status: EmergencyAlertStatusValue
  triggered_at: string
  resolved_at: string | null
}

export interface EmergencyAlertPayload {
  ride_id?: string | null
  latitude?: number | null
  longitude?: number | null
  accuracy?: number | null
  message?: string | null
}

export interface SosDeliveryConfig {
  delivery_mode: SosDeliveryMode
  email_provider: string
  email_enabled: boolean
  email_credentials_configured: boolean
  email_delivery_ready: boolean
  sms_enabled: boolean
  sms_credentials_configured: boolean
  sms_delivery_ready: boolean
}

export interface SosDeliveryRecord {
  id: string
  emergency_alert_id: string
  trusted_contact_id: string | null
  contact_name: string | null
  channel: SosDeliveryChannel
  recipient: string
  provider: string
  status: SosDeliveryStatus
  attempt_count: number
  last_attempt_at: string | null
  next_retry_at: string | null
  delivered_at: string | null
  failed_at: string | null
  failure_code: string | null
  failure_reason: string | null
  created_at: string
  updated_at: string
}

export interface SosLocationInfo {
  available: boolean
  latitude: string | null
  longitude: string | null
  accuracy: string | null
  recorded_at: string | null
  is_stale: boolean
  note: string | null
}

export interface SosAccessSummary {
  issued: number
  active: number
  revoked: number
  expired: number
}

export interface SosDeliveryState {
  external_delivery: ExternalDeliveryState
  delivery_mode: SosDeliveryMode
  deliveries: SosDeliveryRecord[]
}

export interface EmergencyAlertResponse extends SosDeliveryState {
  alert: EmergencyAlert
  in_app_notifications_created: number
  location_available: boolean
  location_note: string | null
  is_stale: boolean
}

export interface EmergencyAlertDetail extends SosDeliveryState {
  alert: EmergencyAlert
  location: SosLocationInfo
  access: SosAccessSummary
}

export type EmergencyAlertStatus = 'resolved' | 'false_alarm'

export interface EmergencyAccessInfo {
  alert_id: string
  alert_status: EmergencyAlertStatusValue
  display_name: string
  latitude: string | null
  longitude: string | null
  location_recorded_at: string | null
  location_accuracy: string | null
  is_stale: boolean
  location_note: string | null
  expires_at: string
}

export interface AdminDeliveryCounts {
  sms: number
  email: number
  pending: number
  accepted: number
  confirmed: number
  failed: number
  retrying: number
}

export interface AdminEmergencyAlertRead {
  alert: EmergencyAlert
  display_name: string
  location_available: boolean
  resolution_status: EmergencyAlertStatusValue
  counts: AdminDeliveryCounts
  active_tokens: number
}

export interface AdminRetryResult {
  requeued: number
  skipped: number
}

export interface Rating {
  id: string
  ride_id: string
  reviewer_id: string
  reviewee_id: string
  rating: number
  comment: string | null
  created_at: string
}

export interface RatingPayload {
  ride_id: string
  reviewee_id: string
  rating: number
  comment?: string | null
}

export type SafetyReportStatus = 'open' | 'under_review' | 'resolved' | 'dismissed'

export interface SafetyReport {
  id: string
  reporter_id: string
  reported_user_id: string | null
  ride_id: string | null
  category: string
  description: string
  status: SafetyReportStatus
  created_at: string
  updated_at: string
}

export interface SafetyReportPayload {
  reported_user_id?: string | null
  ride_id?: string | null
  category: string
  description: string
}

export type SafetyReportReviewStatus = 'under_review' | 'resolved' | 'dismissed'

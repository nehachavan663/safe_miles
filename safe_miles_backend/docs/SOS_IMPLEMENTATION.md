# SOS Emergency Implementation

Safe Miles SOS is a server-authoritative emergency workflow. A client creates an
alert, the backend records it, creates in-app notifications for authorised
participants and administrators, issues short-lived trusted-contact access
tokens, and optionally dispatches SMS/email deliveries through a provider
abstraction.

## Data model

| Table | Purpose |
| --- | --- |
| `emergency_alerts` | Alert owner, optional trip, captured location, message, status, timestamps and idempotency key |
| `emergency_alert_deliveries` | One row per contact/channel attempt with provider, status, retry and failure metadata |
| `emergency_access_tokens` | Hashed, expiring trusted-contact links tied to an alert |
| `emergency_webhook_events` | Idempotent provider webhook event records |
| `trusted_contacts` | Owner-scoped emergency recipients with optional primary contact |

## Alert lifecycle

1. The authenticated owner calls `POST /api/v1/emergency-alerts`.
2. The service checks ownership, rate limits, idempotency and duplicate active
   alerts.
3. The alert row is committed before external delivery is attempted.
4. In-app notifications are created for the owner, trip participants and all
   active administrators.
5. Trusted-contact access tokens are issued. Only hashes are stored.
6. Delivery records are created for enabled channels and dispatched.
7. Delivery failures never delete the alert. They are recorded and may be
   retried.
8. The owner resolves the alert as `resolved` or `false_alarm`. Access tokens are
   revoked and the alert is hidden from the active-alert endpoint.

## API

| Method | Endpoint | Notes |
| --- | --- | --- |
| POST | `/api/v1/emergency-alerts` | Create an alert. Requires CSRF and authentication. Supports `Idempotency-Key`. |
| GET | `/api/v1/emergency-alerts/me` | Owner history, newest first |
| GET | `/api/v1/emergency-alerts/active` | Current active alert with deliveries, location and token counts |
| GET | `/api/v1/emergency-alerts/{id}` | Owner-only alert detail |
| GET | `/api/v1/emergency-alerts/{id}/deliveries` | Owner-only delivery records with masked recipients |
| GET | `/api/v1/emergency-alerts/{id}/location` | Owner-only location freshness information |
| POST | `/api/v1/emergency-alerts/{id}/resolve` | Owner-only resolve or false alarm |
| GET | `/api/v1/emergency-access/{token}` | Public, token-limited trusted-contact view |
| POST | `/api/v1/emergency-delivery/webhooks/resend` | Signed Resend delivery-status webhook |
| GET | `/api/v1/admin/emergency-alerts/monitoring` | Administrator delivery monitoring |
| POST | `/api/v1/admin/emergency-alerts/{id}/retry` | Administrator retry of failed/retrying deliveries |

Trusted-contact links expire after `EMERGENCY_TOKEN_EXPIRE_HOURS` and are
revoked immediately when the alert is resolved. The raw token is returned only
to the delivery provider path; the database stores a SHA-256 hash.

## Delivery modes

| Mode | Behaviour |
| --- | --- |
| `disabled` | Alert and in-app notifications only. No delivery rows. |
| `mock` | Simulated provider calls. Deliveries are recorded but never sent. |
| `sandbox` | Provider sandbox behaviour where supported. |
| `live` | Real MSG91 SMS and/or Resend email delivery. |

The mode is server-controlled. The frontend displays the mode but cannot change
it. In `live` mode, missing provider credentials produce a safe `failed`
delivery with `missing_credentials`; alerts are still saved.

## Delivery statuses

`pending`, `queued`, `sending`, `accepted`, `sent`, `delivered`, `failed`,
`retrying`, `undeliverable`, `cancelled`.

Channels fail independently. The external summary can be `none`, `unavailable`,
`queued`, `accepted`, `partial`, `delivered` or `failed`.

## Retries and idempotency

- `SOS_DELIVERY_MAX_ATTEMPTS` controls the retry ceiling.
- Exponential backoff uses `SOS_DELIVERY_RETRY_BASE_SECONDS` and
  `SOS_DELIVERY_RETRY_MAX_SECONDS`.
- The optional background retry loop runs only when
  `SOS_DELIVERY_RETRY_ENABLED=true` and the mode is `sandbox` or `live`.
- Administrators can requeue failed deliveries manually.
- A repeated create request with the same `Idempotency-Key` returns the
  original alert and does not duplicate deliveries.
- A second active alert for the same account is rejected with `409`.
- Provider webhooks are idempotent and update delivery state only when the
  provider message can be matched.

## Privacy and security

- Alerts, deliveries and locations are owner-scoped.
- Delivery recipients are masked in API responses.
- Public access requires an unexpired, unrevoked token hash match.
- Only trip participants may create trip-location records.
- Trusted-contact access links do not require a Safe Miles login.
- SOS alerts cannot be disabled by user preferences.
- Location is optional for SOS, but the UI recommends capturing it.
- The frontend never receives provider credentials or raw delivery tokens.

## Frontend

The SOS page at `/safety/sos` loads trusted contacts, active trip choices,
current alert status and saved SOS history. It supports:

- Browser GPS capture with accuracy display and graceful denial handling.
- Optional trip association and a short message.
- Confirmation before sending.
- Active-alert delivery status and refresh.
- Resolve / false-alarm confirmation.
- Quick-add trusted contact without leaving the page.
- Saved alert history.

## Test coverage

Backend coverage lives in `tests/test_sos.py`, `tests/test_sos_delivery_ops.py`
and `tests/test_settings.py`. It covers authentication, ownership, duplicate
alerts, validation, mock delivery, partial failure, idempotency, rate limiting,
token expiry/revocation, dispatch failure survival, live mode without
credentials, admin retries, webhook signatures, notification preferences and
location-sharing enforcement.

Frontend coverage lives in `src/__tests__/sos.test.tsx`.

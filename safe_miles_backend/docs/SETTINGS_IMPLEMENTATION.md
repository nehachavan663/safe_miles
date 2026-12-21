# Settings Implementation

The Settings page at `/settings` is fully connected to backend APIs. It is not a
placeholder and does not contain decorative toggles: each saved preference is
enforced by the server.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/settings/preferences` | Return the caller's preferences, creating defaults if needed |
| PUT | `/api/v1/settings/preferences` | Update one or more preferences |
| PUT | `/api/v1/users/me/email` | Change the account email after verifying the current password |
| PUT | `/api/v1/users/me/password` | Change the password after verifying the current password |

All endpoints require an authenticated session and CSRF protection on mutations.
Users can only read or modify their own settings.

## Preferences model

`user_preferences` is one row per user:

| Column | Default | Behaviour |
| --- | --- | --- |
| `booking_notifications` | `true` | Controls notifications whose type starts with `booking_` or `join_request_` |
| `ride_notifications` | `true` | Controls `ride_cancelled` notifications |
| `trip_notifications` | `true` | Controls notifications whose type starts with `trip_` |
| `allow_trip_location_sharing` | `true` | Controls whether the user can publish and be shown in trip-location tracking |

If a user has no row yet, the service treats all preferences as enabled and
creates the row on first read or update.

## Enforcement

Notification enforcement lives in `notification_service.py`, not in the
frontend. Disabled categories are skipped for both single and bulk notification
creation. Safety and emergency notification types are always allowed, so users
cannot silence SOS, trusted-contact, safety-report or emergency delivery
notifications.

Trip-location enforcement lives in `trip_location_service.py`:

- When sharing is disabled, creating a trip location returns `409`.
- Existing locations owned by users who disabled sharing are filtered out of
  both location history and latest-location responses.
- Other participants are excluded from the pending-location list.
- Re-enabling sharing makes future posts and existing records visible again.

Frontend toggles only reflect server state; the server remains authoritative if
the UI is bypassed.

## Account security

Email changes require:

- The current password.
- A valid, normalised email address.
- Case-insensitive uniqueness across accounts.
- A different email from the current one.

Password changes require:

- The current password.
- A new password that satisfies the shared strength policy.
- A matching confirmation value.
- A new password different from the current password.
- Argon2 hashing via the existing password helper.

Existing JWT sessions are not revoked after an email or password change. This is
a known limitation; a future session-version scheme can invalidate old tokens.

## Frontend

`safe_miles_frontend/src/pages/Settings.tsx` includes:

- Notification preference toggles with one save action.
- A privacy toggle for live trip location sharing, enforced by the API.
- Read-only trusted-contact summary with a link to management.
- Email and password forms with inline validation.
- Appearance selection persisted to `localStorage` under `safe-miles-theme`.
- An explicit "Account deletion is unavailable" panel.

The SOS and safety notification rows are shown as always enabled and are not
editable.

## Tests

Backend: `safe_miles_backend/tests/test_settings.py`

- Defaults are returned and persisted.
- Preference updates are partial and user-scoped.
- Disabled booking/trip notifications are suppressed.
- Safety and emergency notifications remain deliverable.
- Location sharing disable blocks posts and filters existing records.
- Email change validates the current password and uniqueness.
- Password change validates the current password, policy and mismatch.

Frontend: `safe_miles_frontend/src/__tests__/settings.test.tsx`

- Loads preferences and trusted contacts.
- Saves notification and privacy changes.
- Changes email with the current password.
- Rejects mismatched password confirmation and completes a valid change.
- Persists the selected theme.

## Migration

`safe_miles_backend/alembic/versions/d4e6f8a1c203_user_preferences.py` creates the
`user_preferences` table with a unique `user_id`, timestamp columns and
`ON DELETE CASCADE` behaviour. Migration head after this change is
`d4e6f8a1c203`.

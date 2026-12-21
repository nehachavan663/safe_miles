# SOS Configuration Guide

SOS delivery is controlled by backend environment variables. The frontend only
displays the resulting mode and delivery status.

## Recommended local setup

```dotenv
SOS_DELIVERY_MODE=mock
SOS_SMS_ENABLED=true
SOS_EMAIL_ENABLED=true
SOS_DELIVERY_RETRY_ENABLED=false
```

Mock mode records delivery records and provider message IDs locally. It never
sends real SMS or email. Use it for demos and tests.

For a no-external-delivery deployment:

```dotenv
SOS_DELIVERY_MODE=disabled
```

The alert is still saved and in-app notifications are still created.

## Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `SOS_DELIVERY_MODE` | `disabled` | `disabled`, `mock`, `sandbox` or `live` |
| `SOS_SMS_PROVIDER` | `msg91` | SMS provider key |
| `SOS_EMAIL_PROVIDER` | `resend` | Email provider key |
| `SOS_SMS_ENABLED` | `false` | Enable SMS channel in live mode |
| `SOS_EMAIL_ENABLED` | `false` | Enable email channel in live mode |
| `SOS_HTTP_TIMEOUT_SECONDS` | `5` | Provider HTTP timeout |
| `SOS_RATE_LIMIT_PER_MINUTE` | `30` | Per-user/IP SOS creation limit |
| `SOS_LOCATION_STALE_MINUTES` | `10` | Age before a location is marked stale |
| `MSG91_AUTH_KEY` | unset | MSG91 auth key |
| `MSG91_SENDER_ID` | unset | MSG91 sender ID |
| `MSG91_TEMPLATE_ID` | unset | MSG91 template ID |
| `RESEND_API_KEY` | unset | Resend API key |
| `RESEND_FROM_EMAIL` | unset | Verified Resend sender |
| `RESEND_WEBHOOK_SECRET` | unset | Resend/Svix webhook secret |
| `EMERGENCY_PORTAL_BASE_URL` | `http://localhost:5173` | Frontend origin for emergency links |
| `EMERGENCY_TOKEN_EXPIRE_HOURS` | `1` | Trusted-contact link lifetime |
| `SOS_WEBHOOK_SECRET` | unset | Optional shared webhook secret |
| `SOS_DELIVERY_MAX_ATTEMPTS` | `3` | Maximum delivery attempts |
| `SOS_DELIVERY_RETRY_BASE_SECONDS` | `30` | Initial retry delay |
| `SOS_DELIVERY_RETRY_MAX_SECONDS` | `600` | Maximum retry delay |
| `SOS_DELIVERY_RETRY_INTERVAL_SECONDS` | `30` | Background sweep interval |
| `SOS_DELIVERY_RETRY_ENABLED` | `false` | Enable the background retry loop |

## Mock mode verification

1. Set `SOS_DELIVERY_MODE=mock`.
2. Add a trusted contact with a phone number and optional email.
3. Create an SOS alert from `/safety/sos`.
4. Confirm the response reports `delivery_mode: "mock"` and
   `external_delivery: "accepted"`.
5. Confirm delivery rows are recorded with provider names such as
   `mock-sms`/`mock-email`.
6. Confirm no real message is sent.

The UI states that mock delivery is simulation only. Never describe a mock
delivery as a real-world delivery.

## Live mode with MSG91 and Resend

```dotenv
SOS_DELIVERY_MODE=live
SOS_SMS_ENABLED=true
SOS_EMAIL_ENABLED=true

MSG91_AUTH_KEY=...
MSG91_SENDER_ID=...
MSG91_TEMPLATE_ID=...

RESEND_API_KEY=...
RESEND_FROM_EMAIL=safety@example.com
RESEND_WEBHOOK_SECRET=...

EMERGENCY_PORTAL_BASE_URL=https://app.example.com
SOS_DELIVERY_RETRY_ENABLED=true
```

Checklist before enabling live mode:

- Provider credentials are set in the server environment only.
- `EMERGENCY_PORTAL_BASE_URL` points to the public HTTPS frontend.
- `RESEND_WEBHOOK_SECRET` is configured and the Resend webhook points to
  `/api/v1/emergency-delivery/webhooks/resend`.
- Provider sender/template IDs are approved for emergency messaging.
- The trusted-contact phone numbers are in the provider's expected format.
- Rate limits, retry limits and token expiry are reviewed.
- A real end-to-end delivery test has been performed with a consenting test
  contact.

## Retry loop

The background retry loop is intentionally opt-in. It runs only when:

```dotenv
SOS_DELIVERY_RETRY_ENABLED=true
SOS_DELIVERY_MODE=live
```

or `SOS_DELIVERY_MODE=sandbox`. In `mock` mode, retries can still be triggered
manually by an administrator.

## Webhooks

Resend webhooks must be signed with the configured Svix secret. The endpoint
verifies the signature, maps the provider message ID to a delivery row, applies
only valid status transitions, and records the event ID so duplicate webhooks
are ignored.

## Operational safety

- Keep `SOS_DELIVERY_MODE=disabled` or `mock` in development and automated
  tests.
- Never commit real `.env` files or provider credentials.
- Never claim queued, accepted or mock delivery is delivered to a human.
- Use the admin monitoring endpoint to inspect failed or retrying deliveries.
- Resolve test alerts promptly so access links expire or are revoked.

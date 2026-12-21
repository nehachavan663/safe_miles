# Safe Miles — Women's Travel Safety & Smart Ride Matching

A full-stack women-first travel safety and smart ride matching platform.
Implemented today: secure registration and login, private profile management,
ride discovery where authenticated members can publish, browse, filter, update,
cancel and delete scheduled women-only rides, and smart matching that ranks
compatible rides using coordinates, direction, departure-time flexibility, seats
and women-only eligibility. Passengers can request seats on a ride, drivers can
approve or reject incoming requests, and the resulting bookings keep available
seat counts consistent. Both sides can review requests and bookings, with
persistent notifications for booking and trip events. Drivers can start and
complete trips; participants can manage and track active, upcoming and completed
journeys in Ride Requests and the Safety Center. The frontend includes OSM
location search with independent pickup/destination map pins, a vehicle
make/model selector, a Leaflet map picker and ranked match results. In-app SOS
alerts, trusted emergency contacts, trip location sharing, safety reports, user
notification/privacy preferences and account email/password settings are
supported. SOS delivery supports disabled, mock, sandbox and live provider
modes; mock mode simulates SMS/email without sending anything.

## Stack

| Layer    | Technologies                                                                 |
| -------- | ---------------------------------------------------------------------------- |
| Frontend | React 19, Vite 8, TypeScript, React Router, Axios, Tailwind CSS 4, Leaflet     |
| Backend  | Python 3.13, FastAPI, Uvicorn, SQLAlchemy 2, Alembic, Pydantic v2             |
| Database | PostgreSQL 16 with psycopg 3                                                  |
| Security | Argon2 password hashing, JWT (python-jose), environment-based configuration  |

## Project structure

```
Safe_Miles/
├── docker-compose.yml
├── .env.example
├── .gitignore
├── README.md
├── safe_miles_frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
└── safe_miles_backend/
    ├── alembic/
    │   └── versions/
    ├── app/
    │   ├── algorithms/
    │   ├── core/
    │   │   ├── config.py
    │   │   └── security.py
    │   ├── database/
    │   │   ├── base.py
    │   │   └── connection.py
    │   ├── models/
    │   ├── routers/
    │   ├── schemas/
    │   ├── services/
    │   ├── utils/
    │   ├── main.py
    │   └── __init__.py
    ├── tests/
    ├── .env.example
    ├── alembic.ini
    └── requirements.txt
```

## Prerequisites

- Node.js 20+ and npm
- Python 3.12+ (3.13 tested)
- PostgreSQL 16 **or** Docker with Compose

## 1. Database setup

The database name is `safe_miles_db`. Never hardcode the password in source
files — use environment variables.

### Option A — Docker Compose (recommended when Docker is available)

```bash
cp .env.example .env
# Edit .env and set a strong POSTGRES_PASSWORD
docker compose up -d
```

### Option B — Local PostgreSQL (Homebrew, macOS)

```bash
brew install postgresql@16
brew services start postgresql@16

export PATH="/opt/homebrew/opt/postgresql@16/bin:$PATH"
psql -d postgres -c "CREATE ROLE safe_miles WITH LOGIN PASSWORD '<strong-password>';"
psql -d postgres -c "CREATE DATABASE safe_miles_db OWNER safe_miles;"
```

On Linux, use your distribution packages and `sudo -u postgres psql` for the
two SQL statements above.

## 2. Backend setup

```bash
cd safe_miles_backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# Edit .env:
#   DATABASE_URL=postgresql+psycopg://safe_miles:<password>@127.0.0.1:5432/safe_miles_db
#   SECRET_KEY=<output of: openssl rand -hex 32>

alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Backend endpoints:

| Method | Path               | Description                          |
| ------ | ------------------ | ------------------------------------ |
| GET    | `/`                | Service metadata                     |
| GET    | `/health`          | API liveness probe                   |
| GET    | `/health/database` | PostgreSQL connectivity check        |
| GET    | `/docs`            | Interactive OpenAPI documentation    |
| GET    | `/api/v1/auth/csrf` | Issue a CSRF token                  |
| POST   | `/api/v1/auth/register` | Create an account              |
| POST   | `/api/v1/auth/login` | Start an HttpOnly-cookie session   |
| POST   | `/api/v1/auth/logout` | End the session                   |
| GET    | `/api/v1/users/me` | Read the current profile             |
| PUT    | `/api/v1/users/me` | Update profile and optional safety details |
| PUT    | `/api/v1/users/me/email` | Change email after verifying the current password |
| PUT    | `/api/v1/users/me/password` | Change password after verifying the current password |
| GET    | `/api/v1/settings/preferences` | Read notification and privacy preferences |
| PUT    | `/api/v1/settings/preferences` | Update notification and privacy preferences |
| POST   | `/api/v1/rides` | Publish a ride |
| GET    | `/api/v1/rides` | Search upcoming scheduled rides |
| POST   | `/api/v1/rides/matches` | Rank compatible rides for the authenticated passenger |
| GET    | `/api/v1/rides/mine` | List rides offered by the caller |
| GET    | `/api/v1/rides/{id}` | Read a ride |
| PATCH  | `/api/v1/rides/{id}` | Update a scheduled ride (driver only) |
| POST   | `/api/v1/rides/{id}/cancel` | Cancel a scheduled ride (driver only) |
| DELETE | `/api/v1/rides/{id}` | Remove a scheduled ride from active listings (driver only) |
| POST | `/api/v1/rides/join-requests` | Request seats on a ride (passenger) |
| GET | `/api/v1/rides/join-requests/incoming` | Requests for rides the caller published |
| GET | `/api/v1/rides/join-requests/outgoing` | Requests submitted by the caller |
| POST | `/api/v1/rides/join-requests/{id}/approve` | Approve a request and create a booking (driver) |
| POST | `/api/v1/rides/join-requests/{id}/reject` | Reject a request (driver) |
| POST | `/api/v1/rides/join-requests/{id}/cancel` | Withdraw a request (passenger) |
| GET | `/api/v1/rides/bookings/mine` | Bookings involving the caller |
| GET | `/api/v1/notifications` | Persistent notifications for the caller |
| POST | `/api/v1/notifications/{id}/read` | Mark a notification as read |
| GET | `/api/v1/trips` | List trips involving the caller |
| GET | `/api/v1/trips/{ride_id}` | Read trip details (participants only) |
| POST | `/api/v1/trips/{ride_id}/start` | Start a trip (driver only) |
| POST | `/api/v1/trips/{ride_id}/complete` | Complete a started trip (driver only) |
| GET | `/api/v1/trips/{ride_id}/locations` | Trip location history for participants |
| GET | `/api/v1/trips/{ride_id}/locations/latest` | Latest location per participant |
| POST | `/api/v1/trips/{ride_id}/locations` | Share a trip location (respects privacy preference) |
| GET | `/api/v1/trusted-contacts` | List the caller's trusted contacts |
| POST | `/api/v1/trusted-contacts` | Add a trusted contact |
| PUT | `/api/v1/trusted-contacts/{id}` | Update a trusted contact |
| DELETE | `/api/v1/trusted-contacts/{id}` | Delete a trusted contact |
| POST | `/api/v1/safety-reports` | File a safety report |
| GET | `/api/v1/safety-reports/me` | List the caller's safety reports |
| POST | `/api/v1/emergency-alerts` | Create an SOS alert and dispatch configured deliveries |
| GET | `/api/v1/emergency-alerts/me` | List the caller's SOS alert history |
| GET | `/api/v1/emergency-alerts/active` | Read the active SOS alert |
| GET | `/api/v1/emergency-alerts/{id}` | Read SOS alert detail |
| GET | `/api/v1/emergency-alerts/{id}/deliveries` | Read masked delivery records |
| POST | `/api/v1/emergency-alerts/{id}/resolve` | Resolve or dismiss an SOS alert |
| GET | `/api/v1/emergency-access/{token}` | Trusted-contact emergency view |
| POST | `/api/v1/emergency-delivery/webhooks/resend` | Signed Resend delivery webhook |
| GET | `/api/v1/admin/emergency-alerts/monitoring` | Admin SOS delivery monitoring |
| POST | `/api/v1/admin/emergency-alerts/{id}/retry` | Admin retry of failed deliveries |

## 3. Frontend setup

```bash
cd safe_miles_frontend
npm install

cp .env.example .env
# VITE_API_BASE_URL=/api/v1
# VITE_GEOCODING_BASE_URL=https://photon.komoot.io
# VITE_ROUTING_BASE_URL=https://router.project-osrm.org

npm run dev
```

Open http://localhost:5173. Pages: welcome, login, registration, dashboard,
profile, find a ride, offer a ride, ride requests (incoming, outgoing and
bookings), My Trips, trip details, trusted contacts, notifications, Safety
Center, SOS Emergency, ratings, administrator tools, settings, and a 404
fallback.

## Environment variables

### Backend (`safe_miles_backend/.env`)

| Variable                     | Purpose                                    |
| ---------------------------- | ------------------------------------------ |
| `DATABASE_URL`               | SQLAlchemy PostgreSQL URL (psycopg driver) |
| `SECRET_KEY`                 | JWT signing secret                         |
| `ALGORITHM`                  | JWT algorithm (default `HS256`)            |
| `ACCESS_TOKEN_EXPIRE_MINUTES`| Access token lifetime                      |
| `BACKEND_CORS_ORIGINS`       | Comma-separated allowed frontend origins   |
| `AUTH_COOKIE_NAME`, `CSRF_COOKIE_NAME`, `CSRF_HEADER_NAME` | Session and CSRF cookie/header names |
| `COOKIE_SECURE`, `COOKIE_SAMESITE` | Cookie hardening flags               |
| `PROJECT_NAME`, `DEBUG`      | Service metadata and debug mode            |
| `TRIP_START_WINDOW_MINUTES`  | How early a driver may start a trip (default 30) |
| `SOS_DELIVERY_MODE`          | `disabled`, `mock`, `sandbox` or `live` |
| `SOS_SMS_ENABLED`, `SOS_EMAIL_ENABLED` | Enable delivery channels for live SMS/email |
| `SOS_*`, `MSG91_*`, `RESEND_*`, `EMERGENCY_*` | Delivery credentials, retries, webhooks and trusted-contact link settings. See `safe_miles_backend/docs/SOS_CONFIGURATION_GUIDE.md` |

### Frontend (`safe_miles_frontend/.env`)

| Variable             | Purpose              |
| -------------------- | -------------------- |
| `VITE_API_BASE_URL`  | Backend API base URL |
| `VITE_GEOCODING_BASE_URL` | Photon geocoder base URL (defaults to `https://photon.komoot.io`) |
| `VITE_ROUTING_BASE_URL` | OSRM-compatible routing base URL (defaults to the public OSRM demo server) |

## Database schema

Migrations create these tables (no seed data is inserted):

1. `users` (includes phone, gender, date of birth and role)
2. `rides`
3. `ride_requests`
4. `bookings`
5. `trusted_contacts`
6. `trip_locations`
7. `safety_reports`
8. `emergency_alerts`
9. `ratings_reviews`
10. `verification_submissions` (retained legacy table; no longer used by the app)
11. `notifications`
12. `user_preferences`
13. `emergency_alert_deliveries`
14. `emergency_access_tokens`
15. `emergency_webhook_events`
16. `admin_audit_log`

Alembic commands:

```bash
cd safe_miles_backend
source .venv/bin/activate
alembic upgrade head
alembic current
alembic revision --autogenerate -m "describe change"
```

## Testing

```bash
# Backend tests (includes a live database check)
cd safe_miles_backend
source .venv/bin/activate
python -m pytest -q

# Frontend type-check + production build + lint + tests
cd safe_miles_frontend
npm run build
npm run lint
npm test
```

To create the first administrator after registering normally:

```bash
cd safe_miles_backend
source .venv/bin/activate
python -m scripts.create_admin --email you@example.com
```

## Notes

- Authentication is fully connected to PostgreSQL; passwords use Argon2 and
  sessions use HttpOnly cookies with CSRF protection on mutations.
- Identity document upload and administrator approval have been removed. The
  legacy `verification_submissions` table and existing user verification columns
  are retained to preserve historical data; no current API reads or writes them.
- Ride publishing and discovery are available to authenticated members without
  identity approval; search hides the caller's own rides and only returns future
  scheduled rides.
- The backend smart-matching endpoint is connected to the Find a Ride page.
  Matching uses a straight-line geographic approximation because road-route
  geometry is not stored. See `safe_miles_backend/docs/matching.md`.
- Women-only is a ride-level preference filter available to any authenticated
  member. It is independent of the account profile and is not used to verify or
  restrict access by gender. Existing `users.gender` values and legacy API
  fields are retained for compatibility, but gender is no longer collected or
  displayed in registration or profile screens and is not enforced anywhere.
- Location autocomplete and reverse geocoding use Photon; maps use OpenStreetMap
  tiles through Leaflet. No geocoding API key is required.
- The blue route preview uses an OSRM-compatible service. The default public
  demo server is suitable for development only; configure `VITE_ROUTING_BASE_URL`
  with a self-hosted or managed endpoint for production traffic.
- Drivers can delete their own scheduled rides from active listings. The ride is
  soft-cancelled and retained for history; rides with confirmed bookings or
  approved requests are protected from deletion.
- Available seats represent remaining capacity: approval locks the ride row,
  creates or updates a booking inside the transaction and decrements seats;
  cancelling an approved request restores them. A database check constraint
  prevents negative capacity, and a partial unique index prevents duplicate
  active requests.
- Trip state uses the existing `scheduled → in_progress → completed` values;
  `cancelled` remains a separate terminal state. `started_at` and `completed_at`
  are stored on the ride, and confirmed bookings become completed with the trip.
- A driver may start a trip only within `TRIP_START_WINDOW_MINUTES` (30 by
  default) of departure. Only the owning driver can start or complete; all
  transitions are locked and revalidated server-side.
- Trusted contacts, persistent notifications, safety reports, SOS alerts, trip
  location sharing and settings are implemented. SOS records alerts even when
  external delivery is disabled; mock mode simulates delivery without sending
  SMS/email. See `safe_miles_backend/docs/SOS_IMPLEMENTATION.md` and
  `safe_miles_backend/docs/SOS_CONFIGURATION_GUIDE.md`.
- Notification preferences and live-location sharing are enforced server-side.
  Safety and emergency notifications are always allowed and cannot be disabled.
  Email and password changes require the current password; existing sessions are
  not revoked. See `safe_miles_backend/docs/SETTINGS_IMPLEMENTATION.md`.
- `.env` files are gitignored. Commit only `.env.example` files with
  placeholders.
- The frontend and backend are independently installable and runnable.

# Smart Ride Matching — Backend Developer Notes

## Endpoint

```http
POST /api/v1/rides/matches
```

Authentication is required. The passenger is always resolved from the
authenticated session, never from a client-supplied user ID.

Example request:

```json
{
  "pickup_name": "Rajajinagar, Bengaluru",
  "pickup_latitude": 12.9898,
  "pickup_longitude": 77.5527,
  "destination_name": "Electronic City, Bengaluru",
  "destination_latitude": 12.8452,
  "destination_longitude": 77.6602,
  "desired_departure_time": "2030-01-01T08:00:00+05:30",
  "time_flexibility_minutes": 30,
  "seats_required": 1,
  "women_only": true
}
```

Validation rules:

- Latitude must be between `-90` and `90`.
- Longitude must be between `-180` and `180`.
- `desired_departure_time` must include timezone information.
- `time_flexibility_minutes` is `0` to `MATCHING_MAX_TIME_FLEXIBILITY_MINUTES`.
- `seats_required` is `1` to `8`.
- Pickup and destination cannot be identical.

## Response

The response contains only hard-eligible rides, ranked by compatibility score
descending, then departure time ascending.

```json
{
  "matches": [
    {
      "ride_id": "2a7c8d9e-0000-0000-0000-000000000000",
      "driver": {
        "id": "b7a4c2e1-0000-0000-0000-000000000000",
        "full_name": "Meera Nair",
        "username": "meera.nair"
      },
      "origin_name": "Rajajinagar, Bengaluru",
      "origin_latitude": "12.989800",
      "origin_longitude": "77.552700",
      "destination_name": "Electronic City, Bengaluru",
      "destination_latitude": "12.845200",
      "destination_longitude": "77.660200",
      "departure_time": "2030-01-01T08:10:00+05:30",
      "available_seats": 2,
      "price_per_seat": "250.00",
      "vehicle_model": "Honda City",
      "vehicle_plate": "KA01AB1234",
      "women_only": true,
      "status": "scheduled",
      "compatibility_score": 94.82,
      "route_compatibility_score": 99.91,
      "time_compatibility_score": 66.67,
      "proximity_score": 98.12,
      "preference_score": 100.0,
      "pickup_distance_km": 0.412,
      "destination_distance_km": 0.731,
      "departure_time_difference_minutes": 10.0,
      "direction_difference_degrees": 1.2,
      "explanations": [
        "Pickup is approximately 0.4 km from your request.",
        "Destination is approximately 0.7 km from your request.",
        "Departure is 10 minutes after your preferred time.",
        "2 seats are available, and you requested 1.",
        "Travel direction differs by approximately 1 degree from your requested direction.",
        "This is a women-only ride matching your stated preference.",
        "Route compatibility is estimated from endpoint coordinates; actual road-route overlap, road distance and travel time have not been verified."
      ],
      "route_estimation_note": "Route compatibility is estimated from endpoint coordinates; actual road-route overlap, road distance and travel time have not been verified."
    }
  ],
  "total_matches": 1,
  "candidates_evaluated": 4,
  "search": {
    "pickup_name": "Rajajinagar, Bengaluru",
    "pickup_latitude": "12.989800",
    "pickup_longitude": "77.552700",
    "destination_name": "Electronic City, Bengaluru",
    "destination_latitude": "12.845200",
    "destination_longitude": "77.660200",
    "desired_departure_time": "2030-01-01T08:00:00+05:30",
    "time_flexibility_minutes": 30,
    "seats_required": 1,
    "women_only": true,
    "women_only_eligible": true,
    "eligibility_note": null
  }
}
```

Driver email, phone, password hashes and authentication tokens are never
included.

## Haversine distance

`app/algorithms/geo.py` implements the Haversine great-circle distance with an
Earth radius of `6371.0` km. It is used for:

- Passenger pickup to ride origin.
- Passenger destination to ride destination.

Identical coordinates return `0.0`. Invalid, non-finite or out-of-range
coordinates raise `InvalidCoordinateError`.

Default eligibility thresholds are `5.0` km for pickup and destination. They
are configurable through environment variables:

- `MATCHING_PICKUP_MAX_KM`
- `MATCHING_DESTINATION_MAX_KM`

## Route and direction approximation

`app/algorithms/route_matching.py` compares the passenger journey and ride
journey using only endpoint coordinates:

- Haversine trip length for each journey.
- Initial bearing for each journey.
- Angular bearing difference.
- Length similarity.

Route score:

```text
direction_similarity = max(0, cos(bearing_difference))
length_similarity = min(passenger_distance, ride_distance)
                    / max(passenger_distance, ride_distance)

route_score = 0.75 * direction_similarity + 0.25 * length_similarity
```

A ride with a bearing difference greater than
`MATCHING_MAX_DIRECTION_DEVIATION_DEGREES` (default `90`) is rejected as
clearly incompatible.

**Limitation:** the database does not store road-route geometry or polylines.
This is a straight-line geographic approximation, not road-route overlap,
road distance or travel-time matching. Every match response includes this
limitation in `route_estimation_note`.

## Departure-time compatibility

`app/algorithms/time_matching.py` requires timezone-aware datetimes. It uses
the passenger's requested time and `time_flexibility_minutes`:

```text
difference_minutes = abs(ride_departure - desired_departure) / 60

eligible when difference_minutes <= flexibility_minutes

time_score = 0                         if outside the window
time_score = 1                         if difference is effectively zero
time_score = 1 - difference/flexibility otherwise for flexibility > 0
```

Candidate rides are also restricted at the database level to the requested
time window.

## Seat availability

`rides.available_seats` is treated as the authoritative number of seats
currently available. A ride is hard-eligible only when:

```text
effective_available_seats(ride) >= seats_required
```

Current limitation: there is no booking or approved-request workflow that
reserves seats. Historical `ride_requests` and `bookings` are therefore not
subtracted from `available_seats`. Rejected and cancelled requests do not
reduce availability. When a real reservation workflow is added,
`effective_available_seats()` is the single place to integrate it.

## Women-only eligibility

Eligibility is evaluated server-side from the existing self-reported
`users.gender` field. The current minimum safe rule is:

```text
eligible = gender == "woman"
```

- Missing gender, `prefer_not_to_say`, `man` and `non_binary` profiles are not
  eligible for women-only rides.
- If `women_only` is requested and the passenger is not eligible, the API
  returns `403` with a non-sensitive eligibility message.
- If `women_only` is not requested, women-only rides are still excluded for
  ineligible passengers. Omitting the preference cannot bypass eligibility.
- For eligible passengers, requesting `women_only` returns only women-only
  rides.
- The response includes `search.women_only_eligible` and, when applicable,
  `search.eligibility_note`.

**Limitation:** gender is self-reported and is not identity-verified in the
current application. The minimum safe rule above intentionally does not infer
gender from names, email addresses or other unrelated data.

## Compatibility score

`app/algorithms/compatibility.py` combines normalized component scores:

```text
compatibility_score =
    100 × (
        route_score     × 0.50 +
        time_score      × 0.25 +
        proximity_score × 0.15 +
        preference_score × 0.10
    )
```

Default weights:

| Component | Weight |
|---|---:|
| Route/location compatibility | 50% |
| Departure-time compatibility | 25% |
| Pickup/destination proximity | 15% |
| Preference compatibility | 10% |

Weights are configurable through:

- `MATCHING_WEIGHT_ROUTE`
- `MATCHING_WEIGHT_TIME`
- `MATCHING_WEIGHT_PROXIMITY`
- `MATCHING_WEIGHT_PREFERENCE`

All component scores are normalized to `0.0`–`1.0` internally. The final score
is clamped to `0`–`100` and rounded to two decimals only in the API response.
Component scores are exposed as percentages (`0`–`100`).

Proximity score:

```text
pickup_component = max(0, 1 - pickup_distance_km / MATCHING_PICKUP_MAX_KM)
destination_component =
    max(0, 1 - destination_distance_km / MATCHING_DESTINATION_MAX_KM)

proximity_score = (pickup_component + destination_component) / 2
```

Preference score is `1.0` when the ride satisfies the passenger's women-only
preference, otherwise `0.0`.

## Hard eligibility rules

A ride is returned only when all of the following are true:

1. Status is `scheduled`.
2. Departure time is in the future.
3. The driver is not the searching passenger.
4. The ride is inside the requested time window.
5. `available_seats >= seats_required`.
6. Pickup distance is within `MATCHING_PICKUP_MAX_KM`.
7. Destination distance is within `MATCHING_DESTINATION_MAX_KM`.
8. Direction difference is within the configured maximum.
9. Women-only eligibility rules pass.

Hard-ineligible rides never receive a compatibility score and are never
returned.

## Candidate retrieval and ranking

Candidates are fetched with one SQLAlchemy query using `joinedload(Ride.driver)`
to avoid N+1 queries. Database filters apply status, future departure, time
window, seat count, driver exclusion and women-only constraints. Python applies
distance, direction and defensive re-checks, then computes scores and sorts:

```text
compatibility_score descending, then departure_time ascending
```

## Known limitations

- No road-route geometry, road distance or travel-time matching.
- No PostGIS or spatial index; coordinate columns are non-spatial numerics.
- Women-only eligibility depends on self-reported gender and is not identity
  verified.
- No live seat reservation; `available_seats` is authoritative.
- No booking, driver acceptance, payment, tracking, SOS, trusted contacts or
  ratings in this milestone.

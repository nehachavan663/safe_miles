# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: final-audit.spec.ts >> final audit >> women-only scenarios: registration, restricted, missing gender recovery, admin, direct API 403
- Location: e2e/final-audit.spec.ts:136:3

# Error details

```
Error: expect(page).toHaveURL(expected) failed

Expected pattern: /\/restricted$/
Received string:  "http://127.0.0.1:5173/rides"
Timeout: 20000ms

Call log:
  - Expect "toHaveURL" with timeout 20000ms
    42 × locator resolved to <html lang="en" data-theme="light">…</html>
       - unexpected value "http://127.0.0.1:5173/rides"

```

```yaml
- complementary "Dashboard navigation":
  - link "Safe Miles":
    - /url: /dashboard
  - navigation "Workspace":
    - paragraph: Workspace
    - link "Dashboard":
      - /url: /dashboard
    - link "My Profile":
      - /url: /profile
    - link "Find a Ride":
      - /url: /rides
    - link "Offer a Ride":
      - /url: /rides/offer
    - link "Ride Requests":
      - /url: /rides/requests
    - link "Trusted Contacts":
      - /url: /trusted-contacts
    - link "Notifications":
      - /url: /notifications
    - link "Safety & Emergency":
      - /url: /safety
    - link "SOS Emergency":
      - /url: /safety/sos
    - link "Ratings":
      - /url: /ratings
    - text: Settings Coming soon
  - text: AW
  - paragraph: Audit wg
  - paragraph: "@wg60630882405"
  - button "Sign out"
- banner:
  - paragraph: Find a Ride
  - paragraph: Welcome back, Audit
  - button "Switch to dark mode"
  - link "AW Audit":
    - /url: /profile
  - button "Sign out"
- main:
  - text: Find a Ride
  - heading "Browse upcoming rides" [level=1]
  - paragraph: Browse every eligible ride from other accounts, then search by pickup, destination and departure time for ranked matches.
  - link "Offer a ride":
    - /url: /rides/offer
  - text: Pickup location
  - combobox "Pickup location"
  - paragraph: Search for an area, landmark or address, or pin it on the map.
  - text: Destination location
  - combobox "Destination location"
  - paragraph: Search for an area, landmark or address, or pin it on the map.
  - paragraph: Pin your route on the map
  - paragraph: Click the map or drag a pin. Map selections are reverse-geocoded when possible.
  - group "Map selection target":
    - button "Pickup" [pressed]
    - button "Destination"
  - button "Zoom in"
  - button "Zoom out"
  - link "Leaflet":
    - /url: https://leafletjs.com
  - text: ©
  - link "OpenStreetMap":
    - /url: https://www.openstreetmap.org/copyright
  - text: contributors
  - paragraph: Map data © OpenStreetMap contributors. Place search is provided by Photon. Route previews are provided by OSRM.
  - text: Departure date and time
  - textbox "Departure date and time"
  - text: Time flexibility
  - combobox "Time flexibility":
    - option "Exact time"
    - option "± 15 minutes"
    - option "± 30 minutes" [selected]
    - option "± 45 minutes"
    - option "± 60 minutes"
    - option "± 90 minutes"
    - option "± 120 minutes"
    - option "± 180 minutes"
  - text: Seats required
  - spinbutton "Seats required": "1"
  - checkbox "Women-only rides only"
  - text: Women-only rides only
  - button "Reset"
  - button "Search rides"
  - heading "All Available Rides" [level=2]
  - paragraph: Upcoming rides from all accounts with at least one seat free.
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Nov 30, 2026, 11:34 PM
    - paragraph: Toyota · Van · Ed1086011
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d1086011
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Nov 30, 2026, 11:43 PM
    - paragraph: Toyota · Van · Ed1611349
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d1611349
    - button "Request to join"
  - article:
    - text: Open ride scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Nov 30, 2026, 11:46 PM
    - paragraph: Honda · Car · Dd5369559
    - strong: "1"
    - text: seat available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d5369559
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Dec 1, 2026, 12:46 AM
    - paragraph: Toyota · Van · Ed5369559
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d5369559
    - button "Request to join"
  - article:
    - text: Open ride scheduled
    - heading "Concurrency Origin Concurrency Destination" [level=3]
    - paragraph: Dec 1, 2026, 11:44 AM
    - paragraph: Other
    - strong: "1"
    - text: seat available ₹25.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Concurrency Driver
    - button "Request to join"
  - article:
    - text: Open ride scheduled
    - heading "Concurrency Origin Concurrency Destination" [level=3]
    - paragraph: Dec 1, 2026, 11:44 AM
    - paragraph: Other
    - strong: "3"
    - text: seats available ₹25.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Concurrency Driver
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Kengeri, Bengaluru, Karnataka Bangalore University, Nayandahalli, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 4, 2026, 7:00 AM
    - paragraph: Honda · Car · ka23h
    - strong: "3"
    - text: seats available ₹444.00 / seat
    - paragraph:
      - text: Offered by
      - strong: neha
    - button "Request to join"
  - article:
    - text: Open ride scheduled
    - heading "Kengeri, Bengaluru, Karnataka RV College of Architecture | RVCA, Banashankari 6th Stage - 4th Block, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 4, 2026, 5:00 PM
    - paragraph: Honda · Car · ka23h
    - strong: "1"
    - text: seat available ₹1,222.00 / seat
    - paragraph:
      - text: Offered by
      - strong: sanvi
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 76064847
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 76009171
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 76350894
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 52086984
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 76009171
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 51934905
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 52036478
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 52086984
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 76037570
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 76350894
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "1"
    - text: seat available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 52036478
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 76037570
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "1"
    - text: seat available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 76064847
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser 51934905
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Sri Lakshmi Devi Ward, Bangalore South, Karnataka" [level=3]
    - paragraph: Dec 5, 2026, 10:00 AM
    - paragraph: Honda · Car
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver Browser
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww1159680
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w1159680
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A62128455
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 62128455
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww3236381
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w3236381
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww9125201
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w9125201
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A47696334
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 47696334
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww8957223
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w8957223
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww4915992
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w4915992
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww1660143
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w1660143
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A61734483
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 61734483
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A50968708
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 50968708
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · E2E44101533
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver E2E 44101533
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A62776097
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 62776097
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww8835664
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w8835664
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A48126469
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 48126469
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A49695188
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 49695188
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww0692606
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w0692606
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww8296334
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w8296334
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww1380154
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w1380154
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A50878525
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 50878525
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A55282410
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 55282410
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A51245927
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 51245927
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A49014221
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 49014221
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A54770375
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 54770375
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww7910879
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w7910879
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww1075196
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w1075196
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A51527266
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 51527266
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A48899116
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 48899116
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · E2E44319649
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Driver E2E 44319649
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A50568535
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 50568535
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A49065758
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 49065758
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww2063075
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w2063075
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww5426003
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w5426003
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A62988507
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 62988507
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Van · B50968708
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 50968708
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Car · B49065758
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 49065758
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Car · B50568535
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 50568535
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Car · B54770375
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 54770375
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Car · B51245927
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 51245927
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Van · B55282410
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 55282410
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Car · B49014221
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 49014221
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Car · B62988507
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 62988507
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Van · B48126469
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 48126469
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Van · B51527266
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 51527266
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Car · B50878525
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 50878525
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Van · B47696334
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 47696334
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Car · B49695188
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 49695188
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka BTM Layout, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Hyundai · Car · Dn1188473
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n1188473
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Sn5433395
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Passenger n5433395
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Un7447770
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n7447770
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Un8307051
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n8307051
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka BTM Layout, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Hyundai · Car · Dn1669956
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n1669956
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Un1188473
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n1188473
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Brookefield, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Tata · Car · Pn7447770
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n7447770
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka BTM Layout, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Hyundai · Car · Dn5433395
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n5433395
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Sn7925105
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Passenger n7925105
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka BTM Layout, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Hyundai · Car · Dn7447770
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n7447770
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Brookefield, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Tata · Car · Pn1188473
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n1188473
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka BTM Layout, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Hyundai · Car · Dn7571078
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n7571078
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Sn8307051
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Passenger n8307051
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Brookefield, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Tata · Car · Pn7571078
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n7571078
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka BTM Layout, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Hyundai · Car · Dn8307051
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n8307051
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Brookefield, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Tata · Car · Pn8307051
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n8307051
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Brookefield, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Tata · Car · Pn7925105
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n7925105
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Brookefield, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Tata · Car · Pn5433395
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n5433395
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Brookefield, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Tata · Car · Pn1669956
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n1669956
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Sn7571078
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Passenger n7571078
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Sn7447770
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Passenger n7447770
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Un1669956
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n1669956
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Un7925105
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n7925105
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Un5433395
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n5433395
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka BTM Layout, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Hyundai · Car · Dn7925105
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n7925105
    - button "Request to join"
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Honda · Car · Nn6979745
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n6979745
    - button "Request to join"
- region "Notifications"
```

# Test source

```ts
  57  | async function csrf(page: Page) {
  58  |   const r = await page.request.get('/api/v1/auth/csrf')
  59  |   expect(r.ok()).toBeTruthy()
  60  |   const body = await r.json()
  61  |   return { 'X-CSRF-Token': body.csrf_token as string }
  62  | }
  63  | 
  64  | async function collectConsoleErrors(page: Page) {
  65  |   const errors: string[] = []
  66  |   page.on('pageerror', (e) => errors.push(`pageerror:${e.message}`))
  67  |   page.on('console', (msg) => {
  68  |     if (msg.type() === 'error') {
  69  |       const text = msg.text()
  70  |       if (/favicon|Failed to load resource|net::ERR_ABORTED|tile\.openstreetmap|photon\.komoot|router\.project-osrm/.test(text)) return
  71  |       errors.push(`console:${text}`)
  72  |     }
  73  |   })
  74  |   return errors
  75  | }
  76  | 
  77  | test.describe('final audit', () => {
  78  |   test('all pages load for eligible woman, responsive and theme', async ({ browser }) => {
  79  |     const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  80  |     await mockExternalMaps(context)
  81  |     const page = await context.newPage()
  82  |     const errors = await collectConsoleErrors(page)
  83  |     await registerAndLoginWoman(page, 'pages')
  84  | 
  85  |     const routes: Array<{ path: string; heading: RegExp; nav?: boolean }> = [
  86  |       { path: '/dashboard', heading: /welcome back/i },
  87  |       { path: '/profile', heading: /profile details/i },
  88  |       { path: '/rides', heading: /browse upcoming rides/i },
  89  |       { path: '/rides/offer', heading: /publish a ride|edit your scheduled ride/i },
  90  |       { path: '/rides/requests', heading: /plan your journey together/i },
  91  |       { path: '/notifications', heading: /your notifications/i },
  92  |       { path: '/trusted-contacts', heading: /trusted contacts/i },
  93  |       { path: '/safety', heading: /safety & emergency/i },
  94  |       { path: '/safety/sos', heading: /sos emergency/i },
  95  |       { path: '/ratings', heading: /ratings/i },
  96  |     ]
  97  | 
  98  |     for (const r of routes) {
  99  |       await page.goto(r.path)
  100 |       await expect(page.getByRole('heading', { name: r.heading }).first()).toBeVisible()
  101 |       await expect(page.locator('body')).not.toContainText('Something went wrong')
  102 |     }
  103 | 
  104 |     // theme toggle
  105 |     await page.goto('/dashboard')
  106 |     await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  107 |     await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  108 |     await page.goto('/profile')
  109 |     await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  110 |     await page.getByRole('button', { name: 'Switch to light mode' }).click()
  111 |     await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  112 | 
  113 |     // mobile responsive
  114 |     await page.setViewportSize({ width: 390, height: 844 })
  115 |     await page.goto('/dashboard')
  116 |     await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
  117 |     await page.getByRole('button', { name: 'Open navigation' }).click()
  118 |     await expect(page.getByRole('complementary', { name: 'Dashboard navigation' })).toHaveClass(/is-open/)
  119 |     await page.getByRole('button', { name: 'Close navigation' }).last().click()
  120 |     for (const r of ['/rides', '/safety/sos', '/trusted-contacts', '/profile']) {
  121 |       await page.goto(r)
  122 |       await expect(page.locator('body')).toBeVisible()
  123 |       const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2)
  124 |       expect(overflow, `horizontal overflow on ${r}`).toBeFalsy()
  125 |     }
  126 | 
  127 |     // 404
  128 |     await page.goto('/this-route-does-not-exist')
  129 |     await expect(page.getByRole('heading', { name: /off the map/i })).toBeVisible()
  130 | 
  131 |     const bad = errors.filter(e => !/ResizeObserver|Download the React DevTools/.test(e))
  132 |     expect(bad, bad.join('\n')).toEqual([])
  133 |     await context.close()
  134 |   })
  135 | 
  136 |   test('women-only scenarios: registration, restricted, missing gender recovery, admin, direct API 403', async ({ browser }) => {
  137 |     const context = await browser.newContext()
  138 |     await mockExternalMaps(context)
  139 |     const page = await context.newPage()
  140 | 
  141 |     // registration rejection
  142 |     const id = uniq('rej')
  143 |     await register(page, { fullName: `Reject ${id}`, username: id.slice(0, 30), email: `${id}@example.com`, gender: 'man' })
  144 |     await expect(page.getByText(RESTRICTION)).toBeVisible()
  145 |     await expect(page).toHaveURL(/\/register$/)
  146 |     await page.locator('#gender').selectOption('prefer_not_to_say')
  147 |     await page.getByRole('button', { name: 'Create account' }).click()
  148 |     await expect(page.getByText(RESTRICTION)).toBeVisible()
  149 | 
  150 |     // eligible woman -> become ineligible
  151 |     const woman = await registerAndLoginWoman(page, 'wg')
  152 |     await page.goto('/profile')
  153 |     await page.locator('#gender').selectOption('man')
  154 |     await page.getByRole('button', { name: 'Save changes' }).click()
  155 |     await expect(page.getByText('Saved')).toBeVisible()
  156 |     await page.goto('/rides')
> 157 |     await expect(page).toHaveURL(/\/restricted$/)
      |                        ^ Error: expect(page).toHaveURL(expected) failed
  158 |     await expect(page.getByText(RESTRICTION)).toBeVisible()
  159 |     const me = await page.request.get('/api/v1/users/me')
  160 |     expect(me.status()).toBe(200)
  161 |     for (const path of ['/api/v1/rides', '/api/v1/bookings', '/api/v1/notifications', '/api/v1/trips', '/api/v1/trusted-contacts', '/api/v1/emergency-alerts/me', '/api/v1/safety-reports/me', '/api/v1/ratings/written']) {
  162 |       const r = await page.request.get(path)
  163 |       expect(r.status(), path).toBe(403)
  164 |       expect((await r.json()).detail, path).toBe(RESTRICTION)
  165 |     }
  166 |     const sos = await page.request.post('/api/v1/emergency-alerts', { headers: await csrf(page), data: {} })
  167 |     expect(sos.status()).toBe(403)
  168 |     expect((await sos.json()).detail).toBe(RESTRICTION)
  169 | 
  170 |     // missing gender recovery
  171 |     await page.goto('/profile')
  172 |     const headers = await csrf(page)
  173 |     const clear = await page.request.put('/api/v1/users/me', { headers, data: { gender: null } })
  174 |     expect(clear.status()).toBe(200)
  175 |     await page.goto('/rides')
  176 |     await expect(page).toHaveURL(/\/restricted$/)
  177 |     await page.goto('/profile')
  178 |     await page.locator('#gender').selectOption('woman')
  179 |     await page.getByRole('button', { name: 'Save changes' }).click()
  180 |     await expect(page.getByText('Saved')).toBeVisible()
  181 |     await page.goto('/dashboard')
  182 |     await expect(page).toHaveURL(/\/dashboard$/)
  183 | 
  184 |     await context.close()
  185 |   })
  186 | })
  187 | 
```
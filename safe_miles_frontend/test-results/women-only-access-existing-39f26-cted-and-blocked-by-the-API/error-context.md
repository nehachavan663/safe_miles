# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: women-only-access.spec.ts >> existing ineligible accounts are redirected and blocked by the API
- Location: e2e/women-only-access.spec.ts:64:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Access is restricted' })
Expected: visible
Timeout: 20000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Access is restricted' }) with timeout 20000ms
  - waiting for getByRole('heading', { name: 'Access is restricted' })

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
  - text: E1
  - paragraph: Eligible Rider 1433527
  - paragraph: "@eligible.to.ineligible1433527"
  - button "Sign out"
- banner:
  - paragraph: Offer a Ride
  - paragraph: Welcome back, Eligible
  - button "Switch to dark mode"
  - link "E1 Eligible":
    - /url: /profile
  - button "Sign out"
- main:
  - text: Offer a Ride
  - heading "Publish a ride" [level=1]
  - paragraph: Share your route, vehicle make, vehicle type, departure time and available seats. Every listing is tied to your account.
  - link "Find a ride":
    - /url: /rides
  - heading "Ride details" [level=2]
  - paragraph: Search for places or pin them on the map. Location names and coordinates are saved together.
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
  - text: Departure
  - textbox "Departure"
  - text: Available seats
  - spinbutton "Available seats": "3"
  - text: Price per seat (INR)
  - spinbutton "Price per seat (INR)": "0"
  - text: Vehicle make
  - combobox "Vehicle make"
  - paragraph: Choose a suggested make or enter your own.
  - text: Vehicle type
  - combobox "Vehicle type":
    - option "Select type" [selected]
    - option "Bike"
    - option "Car"
    - option "Auto"
    - option "Taxi"
    - option "Van"
    - option "Bus"
    - option "Other"
  - text: Vehicle plate
  - textbox "Vehicle plate":
    - /placeholder: KA01AB1234
  - checkbox "Women-only ride" [checked]
  - text: Women-only ride
  - paragraph: You can remove a scheduled ride from active listings at any time.
  - button "Publish ride"
  - heading "Your offered rides" [level=2]
  - paragraph: Upcoming and past rides published from this account.
  - paragraph: You have not published a ride yet.
  - heading "All offered rides" [level=2]
  - paragraph: Upcoming rides published by all Safe Miles accounts. Your own rides are marked below.
  - article:
    - text: Open ride scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Dec 1, 2026, 5:03 PM
    - paragraph: Honda · Car · Dd7595875
    - strong: "1"
    - text: seat available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d7595875
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Open ride scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Dec 1, 2026, 5:07 PM
    - paragraph: Honda · Car · Dd7854823
    - strong: "1"
    - text: seat available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d7854823
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Open ride scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Dec 1, 2026, 5:24 PM
    - paragraph: Honda · Car · Dd8858599
    - strong: "1"
    - text: seat available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d8858599
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Open ride scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Dec 1, 2026, 5:46 PM
    - paragraph: Honda · Car · Dd0194388
    - strong: "1"
    - text: seat available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d0194388
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Dec 1, 2026, 6:03 PM
    - paragraph: Toyota · Van · Ed7595875
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d7595875
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Dec 1, 2026, 6:07 PM
    - paragraph: Toyota · Van · Ed7854823
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d7854823
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Dec 1, 2026, 6:24 PM
    - paragraph: Toyota · Van · Ed8858599
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d8858599
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Dec 1, 2026, 6:46 PM
    - paragraph: Toyota · Van · Ed0194388
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Test D Driver d0194388
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww8908171
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w8908171
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A17781800
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 17781800
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A20120426
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 20120426
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww0244543
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w0244543
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A18786052
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 18786052
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww7904085
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w7904085
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · Ww7645013
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Eligibility Driver w7645013
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka Koramangala, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 15, 2031, 12:00 PM
    - paragraph: Honda · Car · A17522662
    - strong: "2"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User A E2E 17522662
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Van · B18786052
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 18786052
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Van · B17781800
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 17781800
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Van · B17522662
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 17522662
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jun 16, 2031, 3:00 PM
    - paragraph: Toyota · Van · B20120426
    - strong: "2"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: User B E2E 20120426
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "Indiranagar, Bengaluru, Karnataka BTM Layout, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Hyundai · Car · Dn7651716
    - strong: "3"
    - text: seats available ₹250.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Driver n7651716
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
  - article:
    - text: Women only scheduled
    - heading "MG Road, Bengaluru, Karnataka Whitefield, Bengaluru, Karnataka" [level=3]
    - paragraph: Jul 20, 2031, 10:00 AM
    - paragraph: Toyota · Van · Sn8914657
    - strong: "3"
    - text: seats available ₹320.00 / seat
    - paragraph:
      - text: Offered by
      - strong: Discovery Passenger n8914657
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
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
    - link "View in Find Ride":
      - /url: /rides
- region "Notifications"
```

# Test source

```ts
  1   | import { expect, test, type Page } from '@playwright/test'
  2   | 
  3   | const PASSWORD = 'StrongPass1!'
  4   | const RESTRICTION_MESSAGE =
  5   |   'Sorry, Safe Miles is currently available only to women.'
  6   | 
  7   | type RegistrationValues = {
  8   |   fullName: string
  9   |   username: string
  10  |   email: string
  11  | }
  12  | 
  13  | async function fillRegistration(page: Page, values: RegistrationValues) {
  14  |   await page.locator('#full-name').fill(values.fullName)
  15  |   await page.locator('#username').fill(values.username)
  16  |   await page.locator('#email').fill(values.email)
  17  |   await page.locator('#password').fill(PASSWORD)
  18  |   await page.locator('#confirm-password').fill(PASSWORD)
  19  |   await page.locator('.checkbox-field input[type="checkbox"]').check()
  20  | }
  21  | 
  22  | async function registerAndLogin(page: Page, values: RegistrationValues) {
  23  |   await page.goto('/register')
  24  |   await fillRegistration(page, values)
  25  |   await page.locator('#gender').selectOption('woman')
  26  |   await page.getByRole('button', { name: 'Create account' }).click()
  27  |   await expect(page).toHaveURL(/\/login$/)
  28  | 
  29  |   await page.locator('#email').fill(values.email)
  30  |   await page.locator('#password').fill(PASSWORD)
  31  |   await page.getByRole('button', { name: 'Sign in' }).click()
  32  |   await expect(page).toHaveURL(/\/dashboard$/)
  33  | }
  34  | 
  35  | async function setGender(page: Page, gender: 'woman' | 'man') {
  36  |   await page.goto('/profile')
  37  |   await page.locator('#gender').selectOption(gender)
  38  |   await page.getByRole('button', { name: 'Save changes' }).click()
  39  |   await expect(page.getByText('Saved')).toBeVisible()
  40  | }
  41  | 
  42  | test('registration allows women only', async ({ page }) => {
  43  |   const suffix = Date.now().toString().slice(-7)
  44  |   await page.goto('/register')
  45  | 
  46  |   await fillRegistration(page, {
  47  |     fullName: `Registration Man ${suffix}`,
  48  |     username: `registration.man${suffix}`,
  49  |     email: `registration.man${suffix}@example.com`,
  50  |   })
  51  |   await page.locator('#gender').selectOption('man')
  52  |   await page.getByRole('button', { name: 'Create account' }).click()
  53  | 
  54  |   await expect(page.getByText(RESTRICTION_MESSAGE)).toBeVisible()
  55  |   await expect(page).toHaveURL(/\/register$/)
  56  | 
  57  |   await page.locator('#gender').selectOption('prefer_not_to_say')
  58  |   await page.getByRole('button', { name: 'Create account' }).click()
  59  | 
  60  |   await expect(page.getByText(RESTRICTION_MESSAGE)).toBeVisible()
  61  |   await expect(page).toHaveURL(/\/register$/)
  62  | })
  63  | 
  64  | test('existing ineligible accounts are redirected and blocked by the API', async ({
  65  |   page,
  66  | }) => {
  67  |   const suffix = Date.now().toString().slice(-7)
  68  |   const email = `eligible.to.ineligible${suffix}@example.com`
  69  | 
  70  |   await registerAndLogin(page, {
  71  |     fullName: `Eligible Rider ${suffix}`,
  72  |     username: `eligible.to.ineligible${suffix}`,
  73  |     email,
  74  |   })
  75  |   await setGender(page, 'man')
  76  | 
  77  |   await page.goto('/rides/offer')
  78  |   await expect(
  79  |     page.getByRole('heading', { name: 'Access is restricted' }),
> 80  |   ).toBeVisible()
      |     ^ Error: expect(locator).toBeVisible() failed
  81  |   await expect(page.getByText(RESTRICTION_MESSAGE)).toBeVisible()
  82  |   await expect(page).toHaveURL(/\/restricted$/)
  83  | 
  84  |   await page.goto('/safety/sos')
  85  |   await expect(
  86  |     page.getByRole('heading', { name: 'Access is restricted' }),
  87  |   ).toBeVisible()
  88  | 
  89  |   const alerts = await page.request.get('/api/v1/emergency-alerts/me')
  90  |   expect(alerts.status()).toBe(403)
  91  |   expect((await alerts.json()).detail).toBe(RESTRICTION_MESSAGE)
  92  | })
  93  | 
  94  | test('eligible women complete the trusted contact and SOS workflow', async ({
  95  |   page,
  96  | }) => {
  97  |   const suffix = Date.now().toString().slice(-7)
  98  |   const email = `sos.eligible${suffix}@example.com`
  99  | 
  100 |   await registerAndLogin(page, {
  101 |     fullName: `SOS Eligible Rider ${suffix}`,
  102 |     username: `sos.eligible${suffix}`,
  103 |     email,
  104 |   })
  105 | 
  106 |   await page.goto('/trusted-contacts')
  107 |   await page.locator('#contact-name').fill('E2E Trusted Contact')
  108 |   await page.locator('#contact-phone').fill('+91 98765 43210')
  109 |   await page.locator('#contact-email').fill(`sos.contact${suffix}@example.com`)
  110 |   await page.locator('#contact-relationship').fill('Friend')
  111 |   await page.getByRole('button', { name: 'Add contact' }).click()
  112 |   await expect(page.getByText('E2E Trusted Contact')).toBeVisible()
  113 | 
  114 |   await page.goto('/safety/sos')
  115 |   await expect(page.getByRole('heading', { name: 'SOS Emergency' })).toBeVisible()
  116 |   await expect(
  117 |     page.getByText(/cannot contact emergency services/i),
  118 |   ).toBeVisible()
  119 |   await page.locator('#sos-message').fill('Need help near the pickup point')
  120 |   await page.getByRole('button', { name: 'Send SOS' }).click()
  121 | 
  122 |   const dialog = page.getByRole('dialog', { name: 'Confirm emergency alert' })
  123 |   await expect(dialog).toBeVisible()
  124 |   await expect(dialog.getByText(/1 trusted contact/i)).toBeVisible()
  125 |   await dialog.getByRole('button', { name: 'Send SOS now' }).click()
  126 | 
  127 |   await expect(
  128 |     page.getByRole('heading', { name: 'Active SOS alert' }),
  129 |   ).toBeVisible()
  130 |   await expect(page.getByText('Need help near the pickup point')).toBeVisible()
  131 | 
  132 |   await page.getByRole('button', { name: 'Mark safe and resolve' }).click()
  133 |   const resolveDialog = page.getByRole('dialog', { name: 'Confirm resolve' })
  134 |   await expect(resolveDialog).toBeVisible()
  135 |   await resolveDialog.getByRole('button', { name: 'Confirm resolve' }).click()
  136 | 
  137 |   await expect(page.getByRole('heading', { name: 'Send an SOS alert' })).toBeVisible()
  138 | })
  139 | 
```
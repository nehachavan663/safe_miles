import {
  expect,
  test,
  type APIResponse,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test'

const BASE_URL = 'http://127.0.0.1:5173'
const PASSWORD = 'StrongPass1!'
const RESTRICTION_MESSAGE =
  'Sorry, Safe Miles is currently available only to women.'

type RideRoute = {
  origin: string
  destination: string
  departure: string
  plate: string
  seats: number
  price: number
  make: string
  type: 'car' | 'van'
}

const ROUTE_A: RideRoute = {
  origin: 'Indiranagar',
  destination: 'Koramangala',
  departure: '2031-06-15T12:00',
  plate: '',
  seats: 3,
  price: 250,
  make: 'Honda',
  type: 'car',
}

const ROUTE_B: RideRoute = {
  origin: 'MG Road',
  destination: 'Whitefield',
  departure: '2031-06-16T15:00',
  plate: '',
  seats: 3,
  price: 320,
  make: 'Toyota',
  type: 'van',
}

function withPlate(route: RideRoute, plate: string): RideRoute {
  return { ...route, plate }
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function vehicleTypeLabel(value: RideRoute['type']): string {
  return value === 'car' ? 'Car' : 'Van'
}

function localDepartureInMinutes(minutes: number): string {
  const date = new Date(Date.now() + minutes * 60_000)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatDateLabel(value: string): string {
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

function formatTimeLabel(value: string): string {
  return new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))
}

function locationFor(query: string) {
  const normalized = query.toLowerCase()
  if (normalized.includes('mg road')) {
    return {
      id: 3,
      name: 'MG Road',
      street: 'MG Road',
      coordinates: [77.605, 12.975],
    }
  }
  if (normalized.includes('whitefield')) {
    return {
      id: 4,
      name: 'Whitefield',
      street: 'Whitefield Main Road',
      coordinates: [77.75, 12.9698],
    }
  }
  if (normalized.includes('indira')) {
    return {
      id: 1,
      name: 'Indiranagar',
      street: '100 Feet Road',
      coordinates: [77.6412, 12.9719],
    }
  }
  if (normalized.includes('brookefield')) {
    return {
      id: 5,
      name: 'Brookefield',
      street: 'Brookefield Main Road',
      coordinates: [77.7, 12.98],
    }
  }
  if (normalized.includes('btm')) {
    return {
      id: 6,
      name: 'BTM Layout',
      street: 'BTM Layout',
      coordinates: [77.584, 12.895],
    }
  }
  return {
    id: 2,
    name: 'Koramangala',
    street: '80 Feet Road',
    coordinates: [77.6245, 12.9352],
  }
}

function osrmCoordinates(url: string): number[][] {
  const match = new URL(url).pathname.match(/\/route\/v1\/driving\/([^/]+)/)
  if (!match) {
    return [
      [77.6412, 12.9719],
      [77.6245, 12.9352],
    ]
  }

  let path = match[1]
  try {
    path = decodeURIComponent(path)
  } catch {
    path = match[1]
  }

  const coordinates = path
    .split(';')
    .map((pair) => pair.split(',').map(Number))
    .filter((pair) => pair.length === 2 && pair.every(Number.isFinite))

  return coordinates.length >= 2
    ? coordinates
    : [
        [77.6412, 12.9719],
        [77.6245, 12.9352],
      ]
}

async function mockExternalMaps(context: BrowserContext) {
  await context.route('https://photon.komoot.io/api?**', async (route) => {
    const query = (
      new URL(route.request().url()).searchParams.get('q') ?? ''
    ).toLowerCase()
    const location = locationFor(query)

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        features: [
          {
            type: 'Feature',
            id: location.id,
            geometry: { type: 'Point', coordinates: location.coordinates },
            properties: {
              osm_type: 'relation',
              osm_id: location.id,
              name: location.name,
              street: location.street,
              city: 'Bengaluru',
              state: 'Karnataka',
              country: 'India',
            },
          },
        ],
      }),
    })
  })

  await context.route(
    'https://router.project-osrm.org/route/v1/driving/**',
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'Ok',
          routes: [
            {
              distance: 6000,
              duration: 1080,
              geometry: {
                type: 'LineString',
                coordinates: osrmCoordinates(route.request().url()),
              },
            },
          ],
        }),
      })
    },
  )

  await context.route('https://tile.openstreetmap.org/**', (route) =>
    route.abort(),
  )
}

async function registerAndLogin(
  page: Page,
  values: { fullName: string; username: string; email: string },
) {
  await page.goto('/register')
  await page.locator('#full-name').fill(values.fullName)
  await page.locator('#username').fill(values.username)
  await page.locator('#email').fill(values.email)
  await page.locator('#password').fill(PASSWORD)
  await page.locator('#confirm-password').fill(PASSWORD)
  await page.locator('#gender').selectOption('woman')
  await page.locator('.checkbox-field input[type="checkbox"]').check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/login$/)

  await page.locator('#email').fill(values.email)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

async function setGender(page: Page, gender: 'woman' | 'man') {
  await page.goto('/profile')
  const genderField = page.locator('#gender')
  if ((await genderField.inputValue()) === gender) return
  await genderField.selectOption(gender)
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Saved')).toBeVisible()
}

async function chooseLocation(
  page: Page,
  inputId: string,
  query: string,
  optionName: RegExp,
) {
  await page.locator(`#${inputId}`).fill(query)
  const option = page.getByRole('option', { name: optionName })
  await expect(option).toBeVisible()
  await option.click()
}

function rideCard(page: Page, plate: string) {
  return page.locator('article.ride-card').filter({ hasText: plate })
}

function sectionByHeading(page: Page, name: RegExp) {
  return page.locator('section').filter({
    has: page.getByRole('heading', { name }),
  })
}

function rideCardIn(section: Locator, plate: string) {
  return section.locator('article.ride-card').filter({ hasText: plate })
}

function ownerRideCard(page: Page, plate: string) {
  return rideCardIn(
    sectionByHeading(page, /your offered rides/i),
    plate,
  )
}

async function publishRide(
  page: Page,
  route: RideRoute,
  options: { womenOnly?: boolean } = {},
): Promise<string> {
  const womenOnly = options.womenOnly ?? true
  await page.goto('/rides/offer')
  await chooseLocation(page, 'origin-location', route.origin, new RegExp(route.origin))
  await chooseLocation(
    page,
    'destination-location',
    route.destination,
    new RegExp(route.destination),
  )
  await page.locator('#departure-time').fill(route.departure)
  await page.locator('#available-seats').fill(String(route.seats))
  await page.locator('#price-per-seat').fill(String(route.price))
  await page.locator('#vehicle-make').fill(route.make)
  await page.locator('#vehicle-type').selectOption(route.type)
  await page.locator('#vehicle-plate').fill(route.plate)
  const womenOnlyCheckbox = page.getByRole('checkbox', {
    name: 'Women-only ride',
  })
  if (womenOnly) {
    await womenOnlyCheckbox.check()
  } else {
    await womenOnlyCheckbox.uncheck()
  }

  const responsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().endsWith('/api/v1/rides'),
  )
  await page.getByRole('button', { name: /publish ride/i }).click()
  const response = await responsePromise
  expect(response.status()).toBe(201)
  const body = await response.json()

  await expect(ownerRideCard(page, route.plate)).toBeVisible()
  if (womenOnly) {
    await expect(ownerRideCard(page, route.plate)).toContainText('Women only')
  }
  return String(body.id)
}

async function searchForRide(
  page: Page,
  route: RideRoute,
  options: { womenOnly?: boolean } = {},
) {
  await page.goto('/rides')
  await chooseLocation(page, 'search-pickup', route.origin, new RegExp(route.origin))
  await chooseLocation(
    page,
    'search-destination',
    route.destination,
    new RegExp(route.destination),
  )
  await page.locator('#search-departure-time').fill(route.departure)
  if (options.womenOnly === false) {
    await page
      .getByRole('checkbox', { name: 'Women-only rides only' })
      .uncheck()
  }
  await page.getByRole('button', { name: 'Search rides' }).click()
}

async function expectRideMatch(
  page: Page,
  route: RideRoute,
  driverName: string,
  remainingSeats = route.seats,
) {
  const card = rideCard(page, route.plate)
  await expect(card).toBeVisible()
  await expect(card).toContainText(route.origin)
  await expect(card).toContainText(route.destination)
  await expect(card).toContainText(formatDateLabel(route.departure))
  await expect(card).toContainText(formatTimeLabel(route.departure))
  await expect(card).toContainText(`₹${route.price}`)
  await expect(card).toContainText(
    `${remainingSeats} seat${remainingSeats === 1 ? '' : 's'} available`,
  )
  await expect(card).toContainText(route.make)
  await expect(card).toContainText(vehicleTypeLabel(route.type))
  await expect(card).toContainText(route.plate)
  await expect(card).toContainText(driverName)
  return card
}

async function expectOwnGlobalRide(page: Page, route: RideRoute) {
  const card = rideCard(page, route.plate)
  await expect(card).toBeVisible()
  await expect(card).toContainText('Your ride')
  await expect(card).toContainText(
    'Your own ride is shown for awareness only and cannot be booked.',
  )
  await expect(
    card.getByRole('button', { name: /request (to join|again)/i }),
  ).toHaveCount(0)
  return card
}

async function sendJoinRequest(
  page: Page,
  route: RideRoute,
  driverName: string,
  seats = 1,
) {
  const card = rideCard(page, route.plate)
  await card.getByRole('button', { name: /request (to join|again)/i }).click()

  const dialog = page.getByRole('dialog', {
    name: /request to join this ride/i,
  })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText(driverName)
  await expect(dialog).toContainText(route.origin)
  await expect(dialog).toContainText(route.destination)
  await expect(dialog).toContainText(formatDateLabel(route.departure))
  await expect(dialog).toContainText(`₹${route.price}`)
  await expect(dialog).toContainText(route.plate)

  await dialog.locator('#join-request-seats').selectOption(String(seats))
  await dialog.getByRole('button', { name: 'Send request' }).click()
  await expect(
    page.getByText('Request sent. The driver will review it shortly.'),
  ).toBeVisible()
}

async function approveRequest(
  driverPage: Page,
  passengerName: string,
  route: RideRoute,
) {
  await driverPage.goto('/rides/requests')
  const card = driverPage
    .locator('article.request-card')
    .filter({ hasText: passengerName })
    .filter({ hasText: route.origin })
    .filter({ hasText: 'Request pending' })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Approve request' }).click()
  await expect(
    driverPage.getByText(
      'Request approved. A booking was created and seats were updated.',
    ),
  ).toBeVisible()
}

async function rejectRequest(
  driverPage: Page,
  passengerName: string,
  route: RideRoute,
) {
  await driverPage.goto('/rides/requests')
  const incoming = await requestSection(driverPage, 'incoming-requests')
  const card = incoming
    .locator('article.request-card')
    .filter({ hasText: passengerName })
    .filter({ hasText: route.origin })
    .filter({ hasText: 'Request pending' })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Reject request' }).click()
  await expect(
    driverPage.getByText('Request rejected. The passenger has been notified.'),
  ).toBeVisible()
}

async function cancelSentRequest(
  page: Page,
  route: RideRoute,
  currentStatus: 'Request pending' | 'Request approved',
) {
  await page.goto('/rides/requests')
  const sent = await requestSection(page, 'sent-requests')
  const card = sent
    .locator('article.request-card')
    .filter({ hasText: route.origin })
    .filter({ hasText: route.destination })
    .filter({ hasText: currentStatus })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Cancel request' }).click()

  const dialog = page.getByRole('dialog', { name: /cancel this request/i })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel request' }).click()
  await expect(
    page.getByText(
      'Request cancelled. Any confirmed booking was cancelled and seats restored.',
    ),
  ).toBeVisible()
}

async function expectSentRequestStatus(
  page: Page,
  route: RideRoute,
  status: string,
) {
  await page.goto('/rides/requests')
  const sent = await requestSection(page, 'sent-requests')
  const card = sent
    .locator('article.request-card')
    .filter({ hasText: route.origin })
    .filter({ hasText: route.destination })
    .filter({ hasText: status })
  await expect(card.first()).toBeVisible()
}

async function bookingCard(page: Page, route: RideRoute) {
  const bookings = await requestSection(page, 'confirmed-bookings')
  return bookings
    .locator('article.request-card')
    .filter({ hasText: route.origin })
    .filter({ hasText: route.destination })
}

async function expectBookingStatus(
  page: Page,
  route: RideRoute,
  status: string,
) {
  await page.goto('/rides/requests')
  const card = await bookingCard(page, route)
  await expect(card).toBeVisible()
  await expect(card).toContainText(status)
}

async function confirmTripAction(
  page: Page,
  route: RideRoute,
  action: 'start' | 'complete',
) {
  const label = action === 'start' ? 'Start trip' : 'Complete trip'
  const card = await bookingCard(page, route)
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: label }).click()

  const dialog = page.getByRole('dialog', {
    name: action === 'start' ? /start this trip/i : /complete this trip/i,
  })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: label }).click()
  await expect(dialog).toBeHidden()
}

async function expectNotificationCount(
  page: Page,
  title: string,
  count: number,
  message?: string,
) {
  await page.goto('/notifications')
  const rows = page.locator('li.health-row').filter({ hasText: title })
  await expect(rows).toHaveCount(count)
  if (message) {
    await expect(rows.first()).toContainText(message)
  }
}

async function requestSection(page: Page, sectionId: string) {
  return page.locator(`section[aria-labelledby="${sectionId}-title"]`)
}

async function expectRequestCounts(
  page: Page,
  expected: { incoming: number; sent: number; bookings: number },
) {
  const incoming = await requestSection(page, 'incoming-requests')
  const sent = await requestSection(page, 'sent-requests')
  const bookings = await requestSection(page, 'confirmed-bookings')

  await expect(incoming.locator('.badge').first()).toHaveText(
    String(expected.incoming),
  )
  await expect(sent.locator('.badge').first()).toHaveText(
    String(expected.sent),
  )
  await expect(bookings.locator('.badge').first()).toHaveText(
    String(expected.bookings),
  )
  await expect(bookings.locator('article.request-card')).toHaveCount(
    expected.bookings,
  )
}

async function expectBookingForRoute(
  page: Page,
  route: RideRoute,
  driverName: string,
  passengerName: string,
) {
  const bookings = await requestSection(page, 'confirmed-bookings')
  const card = bookings
    .locator('article.request-card')
    .filter({ hasText: route.origin })
    .filter({ hasText: route.destination })
  await expect(card).toBeVisible()
  await expect(card).toContainText(`Driver ${driverName}`)
  await expect(card).toContainText(`Passenger ${passengerName}`)
  await expect(card).toContainText(formatDateLabel(route.departure))
}

async function expectNavigationLinks(page: Page) {
  await expect(
    page.getByRole('link', { name: /find a ride/i }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: /offer a ride/i }).first(),
  ).toBeVisible()
}

async function csrfHeaders(page: Page): Promise<Record<string, string>> {
  const response = await page.request.get('/api/v1/auth/csrf')
  expect(response.ok()).toBeTruthy()
  const body = await response.json()
  const token = String(body.csrf_token)
  const cookieValues = new Map(
    (await page.context().cookies()).map((cookie) => [cookie.name, cookie.value]),
  )
  cookieValues.set('safe_miles_csrf', token)
  const cookie = [...cookieValues]
    .map(([name, value]) => `${name}=${value}`)
    .join('; ')
  return { 'X-CSRF-Token': token, Cookie: cookie }
}

async function postJoinRequest(page: Page, rideId: string, seats = 1) {
  return page.request.post('/api/v1/rides/join-requests', {
    headers: await csrfHeaders(page),
    data: { ride_id: rideId, seats_requested: seats },
  })
}

async function postApi(page: Page, path: string): Promise<APIResponse> {
  return page.request.post(path, { headers: await csrfHeaders(page) })
}

async function expectApiError(
  response: APIResponse,
  status: number,
  expectedText: RegExp,
) {
  expect(response.status()).toBe(status)
  const body = await response.json()
  expect(String(body.detail ?? '')).toMatch(expectedText)
}

async function cancelPublishedRide(page: Page, route: RideRoute) {
  await page.goto('/rides/offer')
  const card = ownerRideCard(page, route.plate)
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: /cancel ride/i }).click()

  const dialog = page.getByRole('dialog', { name: /cancel this ride/i })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel Ride' }).click()
  await expect(
    page.getByText('Ride cancelled. Participants were notified.'),
  ).toBeVisible()
  await expect(card).toContainText('cancelled')
}

async function startAndCompleteTrip(page: Page, route: RideRoute) {
  await page.goto('/rides/requests')
  await confirmTripAction(page, route, 'start')
  await expectBookingStatus(page, route, 'Ongoing')
  await confirmTripAction(page, route, 'complete')
  await expectBookingStatus(page, route, 'Completed')
}

type ScenarioState = {
  contextA: BrowserContext
  contextB: BrowserContext
  pageA: Page
  pageB: Page
  nameA: string
  nameB: string
  routeA: RideRoute
  routeB: RideRoute
  rideAId?: string
  rideBId?: string
}

test.describe.serial('complete two-account two-way verification', () => {
  let state: ScenarioState | undefined

  function currentState(): ScenarioState {
    if (!state) {
      throw new Error('Scenario state was not initialized.')
    }
    return state
  }

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    const suffix = Date.now().toString().slice(-8)
    const contextA = await browser.newContext({ baseURL: BASE_URL })
    const contextB = await browser.newContext({ baseURL: BASE_URL })
    await mockExternalMaps(contextA)
    await mockExternalMaps(contextB)

    const pageA = await contextA.newPage()
    const pageB = await contextB.newPage()
    const nameA = `User A E2E ${suffix}`
    const nameB = `User B E2E ${suffix}`

    await registerAndLogin(pageA, {
      fullName: nameA,
      username: `user.a.e2e${suffix}`,
      email: `user.a.e2e${suffix}@example.com`,
    })
    await setGender(pageA, 'woman')
    await registerAndLogin(pageB, {
      fullName: nameB,
      username: `user.b.e2e${suffix}`,
      email: `user.b.e2e${suffix}@example.com`,
    })
    await setGender(pageB, 'woman')

    state = {
      contextA,
      contextB,
      pageA,
      pageB,
      nameA,
      nameB,
      routeA: withPlate(ROUTE_A, `A${suffix}`),
      routeB: withPlate(ROUTE_B, `B${suffix}`),
    }
  })

  test.afterAll(async () => {
    if (!state) return
    await state.contextA.close()
    await state.contextB.close()
  })

  test('Part 1 - User A offers, User B finds', async () => {
    const { pageA, pageB, nameA, nameB, routeA } = currentState()

    await pageA.goto('/dashboard')
    await expectNavigationLinks(pageA)
    await pageB.goto('/dashboard')
    await expectNavigationLinks(pageB)

    await pageA.goto('/rides')
    await expectNavigationLinks(pageA)
    await pageA
      .getByRole('link', { name: 'Offer a ride', exact: true })
      .click()
    await expect(pageA).toHaveURL(/\/rides\/offer$/)
    await expectNavigationLinks(pageA)

    await pageA.locator('#vehicle-plate').fill('UNSAVED')
    await pageA
      .getByRole('link', { name: 'Find a ride', exact: true })
      .click()
    const leaveDialog = pageA.getByRole('dialog', {
      name: /leave without saving/i,
    })
    await expect(leaveDialog).toBeVisible()
    await expect(pageA).toHaveURL(/\/rides\/offer$/)
    await leaveDialog.getByRole('button', { name: 'Keep editing' }).click()
    await expect(leaveDialog).toBeHidden()
    await expect(pageA.locator('#vehicle-plate')).toHaveValue('UNSAVED')

    await pageA
      .getByRole('link', { name: 'Find a ride', exact: true })
      .click()
    await expect(leaveDialog).toBeVisible()
    await leaveDialog.getByRole('button', { name: 'Discard and leave' }).click()
    await expect(pageA).toHaveURL(/\/rides$/)

    currentState().rideAId = await publishRide(pageA, routeA)

    await pageB.goto('/dashboard')
    await pageB
      .getByRole('link', { name: 'Offer a ride', exact: true })
      .click()
    await expect(pageB).toHaveURL(/\/rides\/offer$/)
    await expectNavigationLinks(pageB)

    await searchForRide(pageB, routeA)
    await expectRideMatch(pageB, routeA, nameA, 3)
    await sendJoinRequest(pageB, routeA, nameA)

    await approveRequest(pageA, nameB, routeA)

    await searchForRide(pageB, routeA)
    await expectRideMatch(pageB, routeA, nameA, 2)

    await pageB.goto('/rides/requests')
    await pageA.goto('/rides/requests')
    await expectRequestCounts(pageB, { incoming: 0, sent: 1, bookings: 1 })
    await expectRequestCounts(pageA, { incoming: 1, sent: 0, bookings: 1 })
    await expectBookingForRoute(pageB, routeA, nameA, nameB)
    await expectBookingForRoute(pageA, routeA, nameA, nameB)
    await expectNotificationCount(
      pageA,
      'New join request',
      1,
      `${nameB} requested 1 seat(s)`,
    )
    await expectNotificationCount(
      pageB,
      'Request sent',
      1,
      "pending the driver's approval",
    )
    await expectNotificationCount(pageB, 'Request approved', 1, 'was approved')
  })

  test('Part 2 - reverse direction: User B offers, User A finds', async () => {
    const { pageA, pageB, nameA, nameB, routeA, routeB } = currentState()

    await pageB.goto('/dashboard')
    await expectNavigationLinks(pageB)
    await pageB
      .getByRole('link', { name: 'Offer a ride', exact: true })
      .click()
    await expect(pageB).toHaveURL(/\/rides\/offer$/)
    await expectNavigationLinks(pageB)

    currentState().rideBId = await publishRide(pageB, routeB)

    await pageA.goto('/dashboard')
    await expectNavigationLinks(pageA)
    await pageA
      .getByRole('link', { name: 'Find a ride', exact: true })
      .click()
    await expect(pageA).toHaveURL(/\/rides$/)
    await expectNavigationLinks(pageA)

    await searchForRide(pageA, routeB)
    await expectRideMatch(pageA, routeB, nameB, 3)
    await sendJoinRequest(pageA, routeB, nameB)

    await approveRequest(pageB, nameA, routeB)

    await searchForRide(pageA, routeB)
    await expectRideMatch(pageA, routeB, nameB, 2)

    await pageA.goto('/rides/requests')
    await pageB.goto('/rides/requests')
    await expectRequestCounts(pageA, { incoming: 1, sent: 1, bookings: 2 })
    await expectRequestCounts(pageB, { incoming: 1, sent: 1, bookings: 2 })
    await expectBookingForRoute(pageA, routeA, nameA, nameB)
    await expectBookingForRoute(pageA, routeB, nameB, nameA)
    await expectBookingForRoute(pageB, routeA, nameA, nameB)
    await expectBookingForRoute(pageB, routeB, nameB, nameA)
    await expectNotificationCount(
      pageA,
      'New join request',
      1,
      `${nameB} requested 1 seat(s)`,
    )
    await expectNotificationCount(
      pageA,
      'Request sent',
      1,
      "pending the driver's approval",
    )
    await expectNotificationCount(pageA, 'Request approved', 1, 'was approved')
    await expectNotificationCount(
      pageB,
      'New join request',
      1,
      `${nameA} requested 1 seat(s)`,
    )
    await expectNotificationCount(
      pageB,
      'Request sent',
      1,
      "pending the driver's approval",
    )
    await expectNotificationCount(pageB, 'Request approved', 1, 'was approved')
  })

  test('Part 3 - verify simultaneous roles', async () => {
    const { pageA, pageB, nameA, nameB, routeA, routeB } = currentState()

    await searchForRide(pageB, routeA)
    await expectRideMatch(pageB, routeA, nameA, 2)
    await pageB.goto('/rides')
    await expectOwnGlobalRide(pageB, routeB)

    await searchForRide(pageA, routeB)
    await expectRideMatch(pageA, routeB, nameB, 2)
    await pageA.goto('/rides')
    await expectOwnGlobalRide(pageA, routeA)

    await pageA.goto('/rides/offer')
    await expect(ownerRideCard(pageA, routeA.plate)).toBeVisible()
    await expect(ownerRideCard(pageA, routeB.plate)).toHaveCount(0)

    await pageB.goto('/rides/offer')
    await expect(ownerRideCard(pageB, routeB.plate)).toBeVisible()
    await expect(ownerRideCard(pageB, routeA.plate)).toHaveCount(0)

    await pageA.goto('/rides/requests')
    await pageB.goto('/rides/requests')
    await expectRequestCounts(pageA, { incoming: 1, sent: 1, bookings: 2 })
    await expectRequestCounts(pageB, { incoming: 1, sent: 1, bookings: 2 })
    await expectBookingForRoute(pageA, routeA, nameA, nameB)
    await expectBookingForRoute(pageA, routeB, nameB, nameA)
    await expectBookingForRoute(pageB, routeA, nameA, nameB)
    await expectBookingForRoute(pageB, routeB, nameB, nameA)
  })
})

test('Test C - rejection, withdrawal, and confirmed cancellation restore seats', async ({
  browser,
}) => {
  const suffix = `c${Date.now().toString().slice(-7)}`
  const driverName = `Test C Driver ${suffix}`
  const passengerName = `Test C Passenger ${suffix}`

  const driverContext = await browser.newContext({ baseURL: BASE_URL })
  const passengerContext = await browser.newContext({ baseURL: BASE_URL })
  await mockExternalMaps(driverContext)
  await mockExternalMaps(passengerContext)

  try {
    const driverPage = await driverContext.newPage()
    const passengerPage = await passengerContext.newPage()

    await registerAndLogin(driverPage, {
      fullName: driverName,
      username: `test.c.driver${suffix}`,
      email: `test.c.driver${suffix}@example.com`,
    })
    await setGender(driverPage, 'woman')
    await registerAndLogin(passengerPage, {
      fullName: passengerName,
      username: `test.c.passenger${suffix}`,
      email: `test.c.passenger${suffix}@example.com`,
    })
    await setGender(passengerPage, 'woman')

    const route = withPlate(ROUTE_A, `C${suffix}`)
    route.departure = localDepartureInMinutes(120)
    await publishRide(driverPage, route)

    await searchForRide(passengerPage, route)
    await expectRideMatch(passengerPage, route, driverName, 3)
    await sendJoinRequest(passengerPage, route, driverName, 1)
    await rejectRequest(driverPage, passengerName, route)
    await expectSentRequestStatus(passengerPage, route, 'Request rejected')
    await searchForRide(passengerPage, route)
    await expectRideMatch(passengerPage, route, driverName, 3)
    await expectNotificationCount(
      passengerPage,
      'Request update',
      1,
      'was not approved',
    )

    await searchForRide(passengerPage, route)
    await sendJoinRequest(passengerPage, route, driverName, 2)
    await expectSentRequestStatus(passengerPage, route, 'Request pending')
    await cancelSentRequest(passengerPage, route, 'Request pending')
    await expectSentRequestStatus(passengerPage, route, 'Request cancelled')
    await searchForRide(passengerPage, route)
    await expectRideMatch(passengerPage, route, driverName, 3)
    await expectNotificationCount(
      driverPage,
      'Join request withdrawn',
      1,
      `${passengerName} withdrew`,
    )

    await sendJoinRequest(passengerPage, route, driverName, 2)
    await approveRequest(driverPage, passengerName, route)
    await searchForRide(passengerPage, route)
    await expectRideMatch(passengerPage, route, driverName, 1)
    await expectSentRequestStatus(passengerPage, route, 'Request approved')
    await expectBookingStatus(passengerPage, route, 'Confirmed')
    await expectBookingStatus(driverPage, route, 'Confirmed')

    await cancelSentRequest(passengerPage, route, 'Request approved')
    await expectSentRequestStatus(passengerPage, route, 'Request cancelled')
    await searchForRide(passengerPage, route)
    await expectRideMatch(passengerPage, route, driverName, 3)
    await expectBookingStatus(passengerPage, route, 'Cancelled')
    await expectBookingStatus(driverPage, route, 'Cancelled')
    await expectNotificationCount(
      passengerPage,
      'Booking cancelled',
      1,
      'seats were restored',
    )
    await expectNotificationCount(
      driverPage,
      'Booking cancelled',
      1,
      `${passengerName} cancelled 2 seat(s)`,
    )

    await searchForRide(passengerPage, route)
    await sendJoinRequest(passengerPage, route, driverName, 1)
    await cancelPublishedRide(driverPage, route)
    await expectNotificationCount(
      passengerPage,
      'Ride cancelled',
      1,
      'was cancelled',
    )
    await expectNotificationCount(
      driverPage,
      'Ride cancelled',
      1,
      'was cancelled',
    )
    await searchForRide(passengerPage, route)
    await expect(rideCard(passengerPage, route.plate)).toHaveCount(0)
  } finally {
    await driverContext.close()
    await passengerContext.close()
  }
})

test('Test D - security and overbooking protections hold in the real stack', async ({
  browser,
}) => {
  const suffix = `d${Date.now().toString().slice(-7)}`
  const driverName = `Test D Driver ${suffix}`
  const passengerName = `Test D Passenger ${suffix}`
  const thirdName = `Test D Third Passenger ${suffix}`

  const driverContext = await browser.newContext({ baseURL: BASE_URL })
  const passengerContext = await browser.newContext({ baseURL: BASE_URL })
  const thirdContext = await browser.newContext({ baseURL: BASE_URL })
  await mockExternalMaps(driverContext)
  await mockExternalMaps(passengerContext)
  await mockExternalMaps(thirdContext)

  try {
    const driverPage = await driverContext.newPage()
    const passengerPage = await passengerContext.newPage()
    const thirdPage = await thirdContext.newPage()

    await registerAndLogin(driverPage, {
      fullName: driverName,
      username: `test.d.driver${suffix}`,
      email: `test.d.driver${suffix}@example.com`,
    })
    await setGender(driverPage, 'woman')
    await registerAndLogin(passengerPage, {
      fullName: passengerName,
      username: `test.d.passenger${suffix}`,
      email: `test.d.passenger${suffix}@example.com`,
    })
    await setGender(passengerPage, 'woman')
    await registerAndLogin(thirdPage, {
      fullName: thirdName,
      username: `test.d.third${suffix}`,
      email: `test.d.third${suffix}@example.com`,
    })
    await setGender(thirdPage, 'woman')

    const openRoute = withPlate(ROUTE_A, `D${suffix}`)
    openRoute.departure = localDepartureInMinutes(120)
    const openRideId = await publishRide(driverPage, openRoute, {
      womenOnly: false,
    })

    const womenRoute = withPlate(ROUTE_B, `E${suffix}`)
    womenRoute.departure = localDepartureInMinutes(180)
    const womenRideId = await publishRide(driverPage, womenRoute)

    await expectApiError(
      await postJoinRequest(driverPage, openRideId),
      403,
      /own ride/i,
    )

    const passengerRequestResponse = await postJoinRequest(
      passengerPage,
      openRideId,
      2,
    )
    expect(passengerRequestResponse.status()).toBe(201)
    const passengerRequest = await passengerRequestResponse.json()
    await expectApiError(
      await postJoinRequest(passengerPage, openRideId),
      409,
      /already have an active request/i,
    )

    const thirdRequestResponse = await postJoinRequest(thirdPage, openRideId, 2)
    expect(thirdRequestResponse.status()).toBe(201)
    const thirdRequest = await thirdRequestResponse.json()

    await expectApiError(
      await postApi(
        passengerPage,
        `/api/v1/rides/join-requests/${thirdRequest.id}/approve`,
      ),
      403,
      /Only the ride's driver/i,
    )
    await expectApiError(
      await postApi(
        driverPage,
        `/api/v1/rides/join-requests/${passengerRequest.id}/cancel`,
      ),
      403,
      /only cancel your own/i,
    )

    const approved = await postApi(
      driverPage,
      `/api/v1/rides/join-requests/${passengerRequest.id}/approve`,
    )
    expect(approved.status()).toBe(200)
    await expectApiError(
      await postApi(
        driverPage,
        `/api/v1/rides/join-requests/${thirdRequest.id}/approve`,
      ),
      409,
      /Not enough seats/i,
    )
    await expectApiError(
      await postJoinRequest(thirdPage, openRideId),
      409,
      /already have an active request/i,
    )

    await searchForRide(passengerPage, openRoute, { womenOnly: false })
    await expectRideMatch(passengerPage, openRoute, driverName, 1)

    const womenRideRequest = await postJoinRequest(thirdPage, womenRideId)
    expect(womenRideRequest.status()).toBe(201)

    const thirdBookings = await thirdPage.request.get(
      '/api/v1/rides/bookings/mine',
    )
    expect(thirdBookings.ok()).toBeTruthy()
    expect(await thirdBookings.json()).toEqual([])

    const passengerBookings = await passengerPage.request.get(
      '/api/v1/rides/bookings/mine',
    )
    expect(passengerBookings.ok()).toBeTruthy()
    expect((await passengerBookings.json()).length).toBe(1)

    const cancelledRoute = withPlate(ROUTE_A, `F${suffix}`)
    cancelledRoute.departure = localDepartureInMinutes(240)
    const cancelledRideId = await publishRide(driverPage, cancelledRoute, {
      womenOnly: false,
    })
    await cancelPublishedRide(driverPage, cancelledRoute)
    await expectApiError(
      await postJoinRequest(thirdPage, cancelledRideId),
      409,
      /not open for new requests/i,
    )
  } finally {
    await driverContext.close()
    await passengerContext.close()
    await thirdContext.close()
  }
})

test('Test F - two-account trip lifecycle and permission restrictions', async ({
  browser,
}) => {
  const suffix = `f${Date.now().toString().slice(-7)}`
  const driverName = `Trip F Driver ${suffix}`
  const passengerName = `Trip F Passenger ${suffix}`

  const driverContext = await browser.newContext({ baseURL: BASE_URL })
  const passengerContext = await browser.newContext({ baseURL: BASE_URL })
  await mockExternalMaps(driverContext)
  await mockExternalMaps(passengerContext)

  try {
    const driverPage = await driverContext.newPage()
    const passengerPage = await passengerContext.newPage()

    await registerAndLogin(driverPage, {
      fullName: driverName,
      username: `trip.f.driver${suffix}`,
      email: `trip.f.driver${suffix}@example.com`,
    })
    await setGender(driverPage, 'woman')
    await registerAndLogin(passengerPage, {
      fullName: passengerName,
      username: `trip.f.passenger${suffix}`,
      email: `trip.f.passenger${suffix}@example.com`,
    })
    await setGender(passengerPage, 'woman')

    const route = withPlate(ROUTE_A, `T${suffix}`)
    route.departure = localDepartureInMinutes(10)
    const rideId = await publishRide(driverPage, route)

    await searchForRide(passengerPage, route)
    await expectRideMatch(passengerPage, route, driverName, 3)
    await sendJoinRequest(passengerPage, route, driverName)
    await approveRequest(driverPage, passengerName, route)

    await expectBookingStatus(driverPage, route, 'Upcoming')
    let driverCard = await bookingCard(driverPage, route)
    await expect(
      driverCard.getByRole('button', { name: 'Start trip' }),
    ).toBeVisible()
    await expect(
      driverCard.getByRole('button', { name: 'Complete trip' }),
    ).toHaveCount(0)

    await expectBookingStatus(passengerPage, route, 'Upcoming')
    let passengerCard = await bookingCard(passengerPage, route)
    await expect(passengerCard).toContainText(`Driver ${driverName}`)
    await expect(
      passengerCard.getByRole('button', { name: /start trip/i }),
    ).toHaveCount(0)
    await expect(
      passengerCard.getByRole('button', { name: /complete trip/i }),
    ).toHaveCount(0)

    await expectApiError(
      await postApi(passengerPage, `/api/v1/trips/${rideId}/start`),
      403,
      /Only the ride's driver can start/i,
    )
    await expectApiError(
      await postApi(passengerPage, `/api/v1/trips/${rideId}/complete`),
      403,
      /Only the ride's driver can complete/i,
    )
    await expectApiError(
      await postApi(driverPage, `/api/v1/trips/${rideId}/complete`),
      409,
      /Only a started trip can be completed/i,
    )

    await confirmTripAction(driverPage, route, 'start')
    await expectBookingStatus(driverPage, route, 'Ongoing')
    await expectBookingStatus(passengerPage, route, 'Ongoing')
    driverCard = await bookingCard(driverPage, route)
    await expect(
      driverCard.getByRole('button', { name: 'Complete trip' }),
    ).toBeVisible()
    await expect(
      driverCard.getByRole('button', { name: 'Start trip' }),
    ).toHaveCount(0)
    passengerCard = await bookingCard(passengerPage, route)
    await expect(
      passengerCard.getByRole('button', { name: /start trip|complete trip/i }),
    ).toHaveCount(0)

    await expectApiError(
      await postApi(driverPage, `/api/v1/trips/${rideId}/start`),
      409,
      /Only scheduled trips can be started/i,
    )
    await expectApiError(
      await postApi(passengerPage, `/api/v1/trips/${rideId}/complete`),
      403,
      /Only the ride's driver can complete/i,
    )

    await confirmTripAction(driverPage, route, 'complete')
    await expectBookingStatus(driverPage, route, 'Completed')
    await expectBookingStatus(passengerPage, route, 'Completed')
    driverCard = await bookingCard(driverPage, route)
    passengerCard = await bookingCard(passengerPage, route)
    await expect(
      driverCard.getByRole('button', { name: /start trip|complete trip/i }),
    ).toHaveCount(0)
    await expect(
      passengerCard.getByRole('button', { name: /start trip|complete trip/i }),
    ).toHaveCount(0)

    await expectNotificationCount(
      driverPage,
      'Trip started',
      1,
      'has started',
    )
    await expectNotificationCount(
      passengerPage,
      'Trip started',
      1,
      'has started',
    )
    await expectNotificationCount(
      driverPage,
      'Trip completed',
      1,
      'is complete',
    )
    await expectNotificationCount(
      passengerPage,
      'Trip completed',
      1,
      'is complete',
    )
  } finally {
    await driverContext.close()
    await passengerContext.close()
  }
})

test('cancelled and completed rides reject new requests in the real stack', async ({
  browser,
}) => {
  const suffix = `r${Date.now().toString().slice(-7)}`
  const driverName = `Restrict Driver ${suffix}`
  const passengerName = `Restrict Passenger ${suffix}`

  const driverContext = await browser.newContext({ baseURL: BASE_URL })
  const passengerContext = await browser.newContext({ baseURL: BASE_URL })
  await mockExternalMaps(driverContext)
  await mockExternalMaps(passengerContext)

  try {
    const driverPage = await driverContext.newPage()
    const passengerPage = await passengerContext.newPage()

    await registerAndLogin(driverPage, {
      fullName: driverName,
      username: `restrict.driver${suffix}`,
      email: `restrict.driver${suffix}@example.com`,
    })
    await setGender(driverPage, 'woman')
    await registerAndLogin(passengerPage, {
      fullName: passengerName,
      username: `restrict.passenger${suffix}`,
      email: `restrict.passenger${suffix}@example.com`,
    })
    await setGender(passengerPage, 'woman')

    const completedRoute = withPlate(ROUTE_A, `C${suffix}`)
    completedRoute.departure = localDepartureInMinutes(10)
    const completedRideId = await publishRide(driverPage, completedRoute)

    await searchForRide(passengerPage, completedRoute)
    await expectRideMatch(passengerPage, completedRoute, driverName, 3)
    await sendJoinRequest(passengerPage, completedRoute, driverName)
    await approveRequest(driverPage, passengerName, completedRoute)

    await passengerPage.goto('/profile')
    await passengerPage.locator('#gender').selectOption('man')
    await passengerPage.getByRole('button', { name: 'Save changes' }).click()
    await expect(
      passengerPage.getByText(
        /Cancel or complete your women-only booking before changing this profile field\./,
      ),
    ).toBeVisible()

    await startAndCompleteTrip(driverPage, completedRoute)
    await expectApiError(
      await postJoinRequest(passengerPage, completedRideId),
      409,
      /not open for new requests/i,
    )

    const cancelledRoute = withPlate(ROUTE_B, `X${suffix}`)
    cancelledRoute.departure = localDepartureInMinutes(45)
    const cancelledRideId = await publishRide(driverPage, cancelledRoute)
    await cancelPublishedRide(driverPage, cancelledRoute)
    await searchForRide(passengerPage, cancelledRoute)
    await expect(rideCard(passengerPage, cancelledRoute.plate)).toHaveCount(0)
    await expectApiError(
      await postJoinRequest(passengerPage, cancelledRideId),
      409,
      /not open for new requests/i,
    )
  } finally {
    await driverContext.close()
    await passengerContext.close()
  }
})

test('ineligible existing accounts are blocked across the UI and API', async ({
  browser,
}) => {
  const suffix = `w${Date.now().toString().slice(-7)}`
  const driverName = `Eligibility Driver ${suffix}`
  const ineligibleName = `Ineligible Rider ${suffix}`

  const driverContext = await browser.newContext({ baseURL: BASE_URL })
  const ineligibleContext = await browser.newContext({ baseURL: BASE_URL })
  await mockExternalMaps(driverContext)
  await mockExternalMaps(ineligibleContext)

  try {
    const driverPage = await driverContext.newPage()
    const ineligiblePage = await ineligibleContext.newPage()

    await registerAndLogin(driverPage, {
      fullName: driverName,
      username: `eligibility.driver${suffix}`,
      email: `eligibility.driver${suffix}@example.com`,
    })
    await registerAndLogin(ineligiblePage, {
      fullName: ineligibleName,
      username: `eligibility.rider${suffix}`,
      email: `eligibility.rider${suffix}@example.com`,
    })
    await setGender(ineligiblePage, 'man')

    const route = withPlate(ROUTE_A, `W${suffix}`)
    const rideId = await publishRide(driverPage, route)

    await ineligiblePage.goto('/rides/offer')
    await expect(
      ineligiblePage.getByRole('heading', { name: 'Access is restricted' }),
    ).toBeVisible()
    await expect(
      ineligiblePage.getByText(RESTRICTION_MESSAGE),
    ).toBeVisible()

    await ineligiblePage.goto('/rides')
    await expect(
      ineligiblePage.getByRole('heading', { name: 'Access is restricted' }),
    ).toBeVisible()

    const alerts = await ineligiblePage.request.get(
      '/api/v1/emergency-alerts/me',
    )
    expect(alerts.status()).toBe(403)
    expect((await alerts.json()).detail).toBe(RESTRICTION_MESSAGE)

    await expectApiError(
      await postJoinRequest(ineligiblePage, rideId),
      403,
      /only to women/i,
    )
  } finally {
    await driverContext.close()
    await ineligibleContext.close()
  }
})

test('ride discovery separates ranked, nearby and unrelated rides across accounts', async ({
  browser,
}) => {
  const suffix = `n${Date.now().toString().slice(-7)}`
  const driverName = `Discovery Driver ${suffix}`
  const passengerName = `Discovery Passenger ${suffix}`
  const departure = '2031-07-20T10:00'

  const exactRoute: RideRoute = {
    ...ROUTE_A,
    plate: `N${suffix}`,
    departure,
  }
  const pickupNearbyRoute: RideRoute = {
    ...ROUTE_A,
    origin: 'Brookefield',
    plate: `P${suffix}`,
    departure,
    make: 'Tata',
    type: 'car',
  }
  const destinationNearbyRoute: RideRoute = {
    ...ROUTE_A,
    destination: 'BTM Layout',
    plate: `D${suffix}`,
    departure,
    make: 'Hyundai',
    type: 'car',
  }
  const unrelatedRoute: RideRoute = {
    ...ROUTE_B,
    plate: `U${suffix}`,
    departure,
  }
  const ownRoute: RideRoute = {
    ...ROUTE_B,
    plate: `S${suffix}`,
    departure,
  }

  const driverContext = await browser.newContext({ baseURL: BASE_URL })
  const passengerContext = await browser.newContext({ baseURL: BASE_URL })
  await mockExternalMaps(driverContext)
  await mockExternalMaps(passengerContext)

  try {
    const driverPage = await driverContext.newPage()
    const passengerPage = await passengerContext.newPage()

    await registerAndLogin(driverPage, {
      fullName: driverName,
      username: `discovery.driver${suffix}`,
      email: `discovery.driver${suffix}@example.com`,
    })
    await setGender(driverPage, 'woman')
    await registerAndLogin(passengerPage, {
      fullName: passengerName,
      username: `discovery.passenger${suffix}`,
      email: `discovery.passenger${suffix}@example.com`,
    })
    await setGender(passengerPage, 'woman')

    await publishRide(driverPage, exactRoute)
    await publishRide(driverPage, pickupNearbyRoute)
    await publishRide(driverPage, destinationNearbyRoute)
    await publishRide(driverPage, unrelatedRoute)
    await publishRide(passengerPage, ownRoute)

    await passengerPage.goto('/rides')
    await expect(
      passengerPage.getByRole('heading', { name: /all available rides/i }),
    ).toBeVisible()
    const globallyVisibleCard = rideCard(passengerPage, exactRoute.plate)
    await expect(globallyVisibleCard).toBeVisible()
    await expect(globallyVisibleCard).toContainText(driverName)
    await expect(globallyVisibleCard.locator('.ride-match-summary')).toHaveCount(
      0,
    )

    await searchForRide(passengerPage, exactRoute)
    await expect(
      passengerPage.getByRole('heading', { name: /best matches/i }),
    ).toBeVisible()

    const bestSection = sectionByHeading(passengerPage, /best matches/i)
    const nearbySection = sectionByHeading(passengerPage, /nearby rides/i)
    const otherSection = sectionByHeading(
      passengerPage,
      /other eligible rides/i,
    )
    await expect(nearbySection).toBeVisible()
    await expect(otherSection).toBeVisible()

    const exactCard = await expectRideMatch(
      passengerPage,
      exactRoute,
      driverName,
      3,
    )
    await expect(exactCard.locator('.ride-match-summary')).toBeVisible()
    await expect(
      rideCardIn(bestSection, exactRoute.plate),
    ).toHaveCount(1)
    await expect(
      rideCardIn(nearbySection, exactRoute.plate),
    ).toHaveCount(0)
    await expect(rideCardIn(otherSection, exactRoute.plate)).toHaveCount(0)

    const pickupNearbyCard = rideCardIn(
      nearbySection,
      pickupNearbyRoute.plate,
    )
    const destinationNearbyCard = rideCardIn(
      nearbySection,
      destinationNearbyRoute.plate,
    )
    await expect(pickupNearbyCard).toHaveCount(1)
    await expect(destinationNearbyCard).toHaveCount(1)
    await expect(pickupNearbyCard).toContainText(/Pickup \d+\.\d+ km away/)
    await expect(destinationNearbyCard).toContainText(
      /Destination \d+\.\d+ km away/,
    )
    await expect(pickupNearbyCard).toContainText(/compatible with this search/i)
    await expect(destinationNearbyCard).toContainText(
      /compatible with this search/i,
    )
    await expect(
      rideCardIn(bestSection, pickupNearbyRoute.plate),
    ).toHaveCount(0)
    await expect(
      rideCardIn(bestSection, destinationNearbyRoute.plate),
    ).toHaveCount(0)
    await expect(
      rideCardIn(otherSection, pickupNearbyRoute.plate),
    ).toHaveCount(0)
    await expect(
      rideCardIn(otherSection, destinationNearbyRoute.plate),
    ).toHaveCount(0)

    const unrelatedCard = rideCardIn(otherSection, unrelatedRoute.plate)
    await expect(unrelatedCard).toHaveCount(1)
    await expect(unrelatedCard).toContainText(/available, but/i)
    await expect(
      rideCardIn(bestSection, unrelatedRoute.plate),
    ).toHaveCount(0)
    await expect(
      rideCardIn(nearbySection, unrelatedRoute.plate),
    ).toHaveCount(0)
    await expectOwnGlobalRide(passengerPage, ownRoute)

    await expect(rideCard(passengerPage, exactRoute.plate)).toHaveCount(1)
    await expect(
      rideCard(passengerPage, pickupNearbyRoute.plate),
    ).toHaveCount(1)
    await expect(
      rideCard(passengerPage, destinationNearbyRoute.plate),
    ).toHaveCount(1)
    await expect(rideCard(passengerPage, unrelatedRoute.plate)).toHaveCount(1)
    await expect(rideCard(passengerPage, ownRoute.plate)).toHaveCount(1)

    await sendJoinRequest(passengerPage, exactRoute, driverName, 1)
    await approveRequest(driverPage, passengerName, exactRoute)
    await searchForRide(passengerPage, exactRoute)
    await expectRideMatch(passengerPage, exactRoute, driverName, 2)

    await cancelPublishedRide(driverPage, exactRoute)
    await passengerPage.goto('/rides')
    await expect(rideCard(passengerPage, exactRoute.plate)).toHaveCount(0)
  } finally {
    await driverContext.close()
    await passengerContext.close()
  }
})

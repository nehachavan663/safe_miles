import { expect, test, type BrowserContext, type Page } from '@playwright/test'

import { login, register, uniqueId } from './support/registration.js'

async function mockExternalMaps(context: BrowserContext) {
  await context.route('https://photon.komoot.io/api?**', async (route) => {
    const q = (new URL(route.request().url()).searchParams.get('q') ?? '').toLowerCase()
    const loc = q.includes('whitefield')
      ? { id: 4, name: 'Whitefield', street: 'Whitefield Main Road', coordinates: [77.75, 12.9698] }
      : q.includes('koramangala')
        ? { id: 2, name: 'Koramangala', street: '80 Feet Road', coordinates: [77.6245, 12.9352] }
        : { id: 1, name: 'Indiranagar', street: '100 Feet Road', coordinates: [77.6412, 12.9719] }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ features: [{ type: 'Feature', id: loc.id, geometry: { type: 'Point', coordinates: loc.coordinates }, properties: { osm_type: 'relation', osm_id: loc.id, name: loc.name, street: loc.street, city: 'Bengaluru', state: 'Karnataka', country: 'India' } }] }) })
  })
  await context.route('https://router.project-osrm.org/route/v1/driving/**', async (route) => {
    const m = new URL(route.request().url()).pathname.match(/\/route\/v1\/driving\/([^/]+)/)
    const coords = (m ? decodeURIComponent(m[1]) : '77.6412,12.9719;77.6245,12.9352').split(';').map(p => p.split(',').map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite))
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 'Ok', routes: [{ distance: 6000, duration: 1080, geometry: { type: 'LineString', coordinates: coords.length >= 2 ? coords : [[77.6412,12.9719],[77.6245,12.9352]] } }] }) })
  })
  await context.route('https://tile.openstreetmap.org/**', (route) => route.abort())
}

async function registerAndLoginDefault(page: Page, prefix: string) {
  const id = uniqueId(prefix)
  const email = `${id}@example.com`
  await register(page, { fullName: `Audit ${prefix}`, username: id.slice(0, 30), email, gender: 'woman' })
  await expect(page).toHaveURL(/\/login$/)
  await login(page, email)
  return { email, username: id.slice(0, 30), fullName: `Audit ${prefix}` }
}

async function csrf(page: Page) {
  const r = await page.request.get('/api/v1/auth/csrf')
  expect(r.ok()).toBeTruthy()
  const body = await r.json()
  return { 'X-CSRF-Token': body.csrf_token as string }
}

async function collectConsoleErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror:${e.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      if (/favicon|Failed to load resource|net::ERR_ABORTED|tile\.openstreetmap|photon\.komoot|router\.project-osrm/.test(text)) return
      errors.push(`console:${text}`)
    }
  })
  return errors
}

test.describe('final audit', () => {
  test('all pages load for an authenticated user, responsive and theme', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    await mockExternalMaps(context)
    const page = await context.newPage()
    const errors = await collectConsoleErrors(page)
    await registerAndLoginDefault(page, 'pages')

    const routes: Array<{ path: string; heading: RegExp; nav?: boolean }> = [
      { path: '/dashboard', heading: /welcome back/i },
      { path: '/profile', heading: /profile details/i },
      { path: '/rides', heading: /browse upcoming rides/i },
      { path: '/rides/offer', heading: /publish a ride|edit your scheduled ride/i },
      { path: '/rides/requests', heading: /plan your journey together/i },
      { path: '/notifications', heading: /your notifications/i },
      { path: '/trusted-contacts', heading: /trusted contacts/i },
      { path: '/safety', heading: /safety & emergency/i },
      { path: '/safety/sos', heading: /sos emergency/i },
      { path: '/ratings', heading: /ratings/i },
    ]

    for (const r of routes) {
      await page.goto(r.path)
      await expect(page.getByRole('heading', { name: r.heading }).first()).toBeVisible()
      await expect(page.locator('body')).not.toContainText('Something went wrong')
    }

    // theme toggle
    await page.goto('/dashboard')
    await page.getByRole('button', { name: 'Switch to dark mode' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.goto('/profile')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.getByRole('button', { name: 'Switch to light mode' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

    // mobile responsive
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/dashboard')
    await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(page.getByRole('complementary', { name: 'Dashboard navigation' })).toHaveClass(/is-open/)
    await page.getByRole('button', { name: 'Close navigation' }).last().click()
    for (const r of ['/rides', '/safety/sos', '/trusted-contacts', '/profile']) {
      await page.goto(r)
      await expect(page.locator('body')).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2)
      expect(overflow, `horizontal overflow on ${r}`).toBeFalsy()
    }

    // 404
    await page.goto('/this-route-does-not-exist')
    await expect(page.getByRole('heading', { name: /off the map/i })).toBeVisible()

    const bad = errors.filter(e => !/ResizeObserver|Download the React DevTools/.test(e))
    expect(bad, bad.join('\n')).toEqual([])
    await context.close()
  })

  test('gender-independent access: registration, gender edits, missing gender, protected APIs', async ({ browser }) => {
    const context = await browser.newContext()
    await mockExternalMaps(context)
    const page = await context.newPage()

    // any gender can register
    const id = uniqueId('open')
    await register(page, { fullName: `Open ${id}`, username: id.slice(0, 30), email: `${id}@example.com`, gender: 'man' })
    await expect(page).toHaveURL(/\/login$/)

    await login(page, `${id}@example.com`)
    await page.goto('/profile')
    await page.locator('#gender').selectOption('non_binary')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('Saved')).toBeVisible()
    await page.goto('/rides')
    await expect(page).toHaveURL(/\/rides$/)
    const me = await page.request.get('/api/v1/users/me')
    expect(me.status()).toBe(200)
    for (const path of ['/api/v1/rides', '/api/v1/rides/bookings/mine', '/api/v1/notifications', '/api/v1/trips', '/api/v1/trusted-contacts', '/api/v1/emergency-alerts/me', '/api/v1/safety-reports/me', '/api/v1/ratings/me/written']) {
      const r = await page.request.get(path)
      expect(r.status(), path).toBe(200)
    }

    // missing gender does not block access
    await page.goto('/profile')
    const headers = await csrf(page)
    const clear = await page.request.put('/api/v1/users/me', { headers, data: { gender: null } })
    expect(clear.status()).toBe(200)
    await page.reload()
    await page.goto('/rides')
    await expect(page).toHaveURL(/\/rides$/)
    await expect(page.getByRole('heading', { name: 'Browse upcoming rides' })).toBeVisible()
    await page.goto('/profile')
    await page.locator('#gender').selectOption('woman')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('Saved')).toBeVisible()
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/dashboard$/)

    await context.close()
  })
})

import { expect, test } from '@playwright/test'

import { register, registerAndLogin } from './support/registration.js'

test('registration works without a gender field', async ({ page }) => {
  const suffix = Date.now().toString().slice(-7)
  const email = `registration.none${suffix}@example.com`

  await register(page, {
    fullName: `Registration Optional ${suffix}`,
    username: `registration.optional${suffix}`,
    email,
  })

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText(/available only to women/i)).toHaveCount(0)
})

test('profile editing and ride and safety features work without a gender field', async ({
  page,
}) => {
  const suffix = Date.now().toString().slice(-7)
  const email = `open.access${suffix}@example.com`

  await registerAndLogin(page, {
    fullName: `Open Access Rider ${suffix}`,
    username: `open.access${suffix}`,
    email,
  })

  await page.goto('/profile')
  await expect(
    page.getByRole('heading', { name: 'Profile details' }),
  ).toBeVisible()
  await expect(page.locator('#gender')).toHaveCount(0)

  await page.locator('#phone').fill(`+1555${suffix}`)
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page).toHaveURL(/\/rides$/)

  await page.goto('/rides/offer')
  await expect(
    page.getByRole('heading', { name: 'Publish a ride' }),
  ).toBeVisible()
  await expect(
    page.getByRole('checkbox', { name: 'Women-only preference ride' }),
  ).toBeEnabled()

  await page.goto('/rides')
  await expect(
    page.getByRole('heading', { name: 'Browse upcoming rides' }),
  ).toBeVisible()

  await page.goto('/safety/sos')
  await expect(
    page.getByRole('heading', { name: 'SOS Emergency' }),
  ).toBeVisible()

  const alerts = await page.request.get('/api/v1/emergency-alerts/me')
  expect(alerts.status()).toBe(200)
})

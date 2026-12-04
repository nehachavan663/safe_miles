import { expect, test } from '@playwright/test'

import { register, registerAndLogin, setGender } from './support/registration.js'

test('registration accepts every supported gender', async ({ page }) => {
  const suffix = Date.now().toString().slice(-7)
  const genders = [
    { value: 'woman', code: 'w', label: 'Woman' },
    { value: 'man', code: 'm', label: 'Man' },
    { value: 'non_binary', code: 'n', label: 'Non-binary' },
    { value: 'prefer_not_to_say', code: 'p', label: 'Undisclosed' },
  ] as const

  for (const gender of genders) {
    await register(page, {
      fullName: `Registration ${gender.label} ${suffix}`,
      username: `registration.${gender.code}${suffix}`,
      email: `registration.${gender.code}${suffix}@example.com`,
      gender: gender.value,
    })

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByText(/available only to women/i)).toHaveCount(0)
  }
})

test('registration works without a declared gender', async ({ page }) => {
  const suffix = Date.now().toString().slice(-7)
  const email = `registration.optional${suffix}@example.com`

  await register(page, {
    fullName: `Registration Optional ${suffix}`,
    username: `registration.optional${suffix}`,
    email,
  })
  await expect(page).toHaveURL(/\/login$/)
})

test('any gender can open ride and safety features after a profile edit', async ({
  page,
}) => {
  const suffix = Date.now().toString().slice(-7)
  const email = `open.access${suffix}@example.com`

  await registerAndLogin(page, {
    fullName: `Open Access Rider ${suffix}`,
    username: `open.access${suffix}`,
    email,
    gender: 'woman',
  })
  await setGender(page, 'man')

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

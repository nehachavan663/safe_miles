import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'StrongPass1!'
const RESTRICTION_MESSAGE =
  'Sorry, Safe Miles is currently available only to women.'

type RegistrationValues = {
  fullName: string
  username: string
  email: string
}

async function fillRegistration(page: Page, values: RegistrationValues) {
  await page.locator('#full-name').fill(values.fullName)
  await page.locator('#username').fill(values.username)
  await page.locator('#email').fill(values.email)
  await page.locator('#password').fill(PASSWORD)
  await page.locator('#confirm-password').fill(PASSWORD)
  await page.locator('.checkbox-field input[type="checkbox"]').check()
}

async function registerAndLogin(page: Page, values: RegistrationValues) {
  await page.goto('/register')
  await fillRegistration(page, values)
  await page.locator('#gender').selectOption('woman')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/login$/)

  await page.locator('#email').fill(values.email)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

async function setGender(page: Page, gender: 'woman' | 'man') {
  await page.goto('/profile')
  await page.locator('#gender').selectOption(gender)
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Saved')).toBeVisible()
}

test('registration allows women only', async ({ page }) => {
  const suffix = Date.now().toString().slice(-7)
  await page.goto('/register')

  await fillRegistration(page, {
    fullName: `Registration Man ${suffix}`,
    username: `registration.man${suffix}`,
    email: `registration.man${suffix}@example.com`,
  })
  await page.locator('#gender').selectOption('man')
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByText(RESTRICTION_MESSAGE)).toBeVisible()
  await expect(page).toHaveURL(/\/register$/)

  await page.locator('#gender').selectOption('prefer_not_to_say')
  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByText(RESTRICTION_MESSAGE)).toBeVisible()
  await expect(page).toHaveURL(/\/register$/)
})

test('existing ineligible accounts are redirected and blocked by the API', async ({
  page,
}) => {
  const suffix = Date.now().toString().slice(-7)
  const email = `eligible.to.ineligible${suffix}@example.com`

  await registerAndLogin(page, {
    fullName: `Eligible Rider ${suffix}`,
    username: `eligible.to.ineligible${suffix}`,
    email,
  })
  await setGender(page, 'man')

  await page.goto('/rides/offer')
  await expect(
    page.getByRole('heading', { name: 'Access is restricted' }),
  ).toBeVisible()
  await expect(page.getByText(RESTRICTION_MESSAGE)).toBeVisible()
  await expect(page).toHaveURL(/\/restricted$/)

  await page.goto('/safety/sos')
  await expect(
    page.getByRole('heading', { name: 'Access is restricted' }),
  ).toBeVisible()

  const alerts = await page.request.get('/api/v1/emergency-alerts/me')
  expect(alerts.status()).toBe(403)
  expect((await alerts.json()).detail).toBe(RESTRICTION_MESSAGE)
})

test('eligible women complete the trusted contact and SOS workflow', async ({
  page,
}) => {
  const suffix = Date.now().toString().slice(-7)
  const email = `sos.eligible${suffix}@example.com`

  await registerAndLogin(page, {
    fullName: `SOS Eligible Rider ${suffix}`,
    username: `sos.eligible${suffix}`,
    email,
  })

  await page.goto('/trusted-contacts')
  await page.locator('#contact-name').fill('E2E Trusted Contact')
  await page.locator('#contact-phone').fill('+91 98765 43210')
  await page.locator('#contact-email').fill(`sos.contact${suffix}@example.com`)
  await page.locator('#contact-relationship').fill('Friend')
  await page.getByRole('button', { name: 'Add contact' }).click()
  await expect(page.getByText('E2E Trusted Contact')).toBeVisible()

  await page.goto('/safety/sos')
  await expect(page.getByRole('heading', { name: 'SOS Emergency' })).toBeVisible()
  await expect(
    page.getByText(/cannot contact emergency services/i),
  ).toBeVisible()
  await page.locator('#sos-message').fill('Need help near the pickup point')
  await page.getByRole('button', { name: 'Send SOS' }).click()

  const dialog = page.getByRole('dialog', { name: 'Confirm emergency alert' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText(/1 trusted contact/i)).toBeVisible()
  await dialog.getByRole('button', { name: 'Send SOS now' }).click()

  await expect(
    page.getByRole('heading', { name: 'Active SOS alert' }),
  ).toBeVisible()
  await expect(page.getByText('Need help near the pickup point')).toBeVisible()

  await page.getByRole('button', { name: 'Mark safe and resolve' }).click()
  const resolveDialog = page.getByRole('dialog', { name: 'Confirm resolve' })
  await expect(resolveDialog).toBeVisible()
  await resolveDialog.getByRole('button', { name: 'Confirm resolve' }).click()

  await expect(page.getByRole('heading', { name: 'Send an SOS alert' })).toBeVisible()
})

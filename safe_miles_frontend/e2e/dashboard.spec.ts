import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'StrongPass1!'

async function registerAndLogin(page: Page, suffix: string) {
  const email = `dashboard.e2e${suffix}@example.com`
  await page.goto('/register')
  await page.locator('#full-name').fill('Dashboard E2E')
  await page.locator('#username').fill(`dashboard.e2e${suffix}`)
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(PASSWORD)
  await page.locator('#confirm-password').fill(PASSWORD)
  await page.locator('#gender').selectOption('woman')
  await page.locator('.checkbox-field input[type="checkbox"]').check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/login$/)

  await page.locator('#email').fill(email)
  await page.locator('#password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

test('dashboard is responsive and switches theme', async ({ page }) => {
  await registerAndLogin(page, String(Date.now()))

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/dashboard')
  await expect(
    page.getByRole('heading', { name: /welcome back/i }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeHidden()
  await expect(
    page.getByRole('complementary', { name: 'Dashboard navigation' }),
  ).toBeVisible()

  await page.setViewportSize({ width: 768, height: 900 })
  const openNavigation = page.getByRole('button', { name: 'Open navigation' })
  await expect(openNavigation).toBeVisible()
  await openNavigation.click()
  const sidebar = page.getByRole('complementary', {
    name: 'Dashboard navigation',
  })
  await expect(sidebar).toHaveClass(/is-open/)
  await page.getByRole('button', { name: 'Close navigation' }).last().click()
  await expect(sidebar).not.toHaveClass(/is-open/)

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(
    page.getByRole('link', { name: 'Find a ride', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Offer a ride', exact: true }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(
    page.getByRole('button', { name: 'Switch to light mode' }),
  ).toBeVisible()
})

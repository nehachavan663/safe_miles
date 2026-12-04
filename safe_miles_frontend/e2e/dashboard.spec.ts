import { expect, test } from '@playwright/test'

import { registerAndLogin } from './support/registration.js'

test('dashboard is responsive and switches theme', async ({ page }) => {
  const suffix = String(Date.now())
  await registerAndLogin(page, {
    fullName: 'Dashboard E2E',
    username: `dashboard.e2e${suffix}`,
    email: `dashboard.e2e${suffix}@example.com`,
    gender: 'woman',
  })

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

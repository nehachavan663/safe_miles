import { expect, type Page } from '@playwright/test'

export const PASSWORD = 'StrongPass1!'

const CONSENT_NAME = /accept the safe miles terms of service and privacy notice/i

export type RegistrationValues = {
  fullName: string
  username: string
  email: string
  gender?: string
}

export function uniqueId(prefix: string) {
  return `${prefix}${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 1000)}`
}

export async function openRegistration(page: Page) {
  await page.goto('/register')
  await expect(
    page.getByRole('heading', { name: 'Join Safe Miles' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Create account' }),
  ).toBeEnabled()
}

export async function fillRegistration(
  page: Page,
  values: RegistrationValues,
) {
  await page.locator('#full-name').fill(values.fullName)
  await page.locator('#username').fill(values.username)
  await page.locator('#email').fill(values.email)
  await page.locator('#password').fill(PASSWORD)
  await page.locator('#confirm-password').fill(PASSWORD)

  if (values.gender) {
    await page.locator('#gender').selectOption(values.gender)
  }

  const consent = page.getByRole('checkbox', { name: CONSENT_NAME })
  if (!(await consent.isChecked())) {
    await consent.check()
  }
  await expect(consent).toBeChecked()
}

export async function register(page: Page, values: RegistrationValues) {
  await openRegistration(page)
  await fillRegistration(page, values)
  await page.getByRole('button', { name: 'Create account' }).click()
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto('/login')
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

export async function registerAndLogin(
  page: Page,
  values: RegistrationValues,
) {
  await register(page, values)
  await expect(page).toHaveURL(/\/login$/)
  await login(page, values.email)
}

export async function setGender(page: Page, gender: string) {
  await page.goto('/profile')
  const genderField = page.locator('#gender')
  if ((await genderField.inputValue()) === gender) return
  await genderField.selectOption(gender)
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Saved')).toBeVisible()
}

import { chromium } from '@playwright/test';
const browser = await chromium.launch({channel:'chrome'});
const context = await browser.newContext();
const page = await context.newPage();
const PASSWORD='StrongPass1!';
const id='dbg2'+Date.now().toString().slice(-8);
const email=`${id}@example.com`;
await page.goto('http://127.0.0.1:5173/register');
await page.locator('#full-name').fill('Dbg User');
await page.locator('#username').fill(id.slice(0,30));
await page.locator('#email').fill(email);
await page.locator('#password').fill(PASSWORD);
await page.locator('#confirm-password').fill(PASSWORD);
await page.locator('#gender').selectOption('woman');
await page.locator('.checkbox-field input[type="checkbox"]').check();
await page.getByRole('button', { name: 'Create account' }).click();
await page.waitForURL(/\/login$/);
await page.locator('#email').fill(email);
await page.locator('#password').fill(PASSWORD);
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForURL(/\/dashboard$/);

// csrf
const csr = await page.request.get('http://127.0.0.1:5173/api/v1/auth/csrf');
const csrfToken = (await csr.json()).csrf_token;
console.log('csrf', csrfToken);
const put = await page.request.put('http://127.0.0.1:5173/api/v1/users/me', {
  headers: { 'X-CSRF-Token': csrfToken },
  data: { gender: 'man' }
});
console.log('put status', put.status(), await put.text());
const me = await page.request.get('http://127.0.0.1:5173/api/v1/users/me');
console.log('get gender', (await me.json()).gender);
await browser.close();

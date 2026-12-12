import { expect, test } from '@playwright/test'

test('two visitors share updates and stale writes are rejected', async ({ browser, baseURL }) => {
  test.skip(!process.env.VITE_SUPABASE_URL, 'Build with a test Supabase URL and public key first.')
  const first = await browser.newContext({ baseURL })
  const second = await browser.newContext({ baseURL })
  const viewer = await browser.newContext({ baseURL })
  let saved: { day_number: number; revision: number; content: object } | undefined
  const writes: number[] = []
  try {
    for (const [index, context] of [first, second, viewer].entries()) {
      if (index < 2) await context.addInitScript(({ email, storageKey }) => {
        localStorage.setItem(storageKey, JSON.stringify({
          access_token: 'e30.e30.c2ln', refresh_token: 'test-refresh',
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: email, email, app_metadata: { providers: ['google'] } },
        }))
      }, { email: `editor${index}@gmail.com`, storageKey: `sb-${new URL(process.env.VITE_SUPABASE_URL!).hostname.split('.')[0]}-auth-token` })
      await context.route('**/rest/v1/rpc/*', async route => {
        const headers = { 'access-control-allow-origin': '*' }
        if (route.request().method() === 'OPTIONS') {
          await route.fulfill({ status: 204, headers: { ...headers, 'access-control-allow-headers': '*' } })
          return
        }
        if (route.request().url().endsWith('/read_itinerary')) {
          await route.fulfill({ headers, json: saved ? [saved] : [] })
          return
        }
        if (route.request().url().endsWith('/can_edit_itinerary')) {
          await route.fulfill({ headers, json: index < 2 })
          return
        }
        const request = route.request().postDataJSON()
        writes.push(request.p_revision)
        if (request.p_revision !== (saved?.revision ?? 0)) {
          await route.fulfill({ status: 409, headers, json: { message: 'ITINERARY_CONFLICT' } })
        } else {
          saved = { day_number: request.p_day, revision: request.p_revision + 1, content: request.p_content }
          await route.fulfill({ headers, json: saved.revision })
        }
      })
    }
    const host = await first.newPage()
    const guest = await second.newPage()
    await Promise.all([host.goto('./#itinerary'), guest.goto('./#itinerary')])
    for (const page of [host, guest]) {
      await page.getByRole('button', { name: '編輯本日行程' }).click()
    }
    await host.getByLabel('主要目的地').fill('老城散步更新版')
    await host.getByRole('button', { name: '儲存行程' }).click()
    await expect(host.getByRole('heading', { name: '老城散步更新版' })).toBeVisible()
    await guest.getByRole('button', { name: '儲存行程' }).click()
    await expect(guest.getByRole('alert')).toContainText('其他旅伴更新')
    await guest.reload()
    await expect(guest.getByRole('heading', { name: '老城散步更新版' })).toBeVisible()
    const publicPage = await viewer.newPage()
    await publicPage.goto('./#itinerary')
    await expect(publicPage.getByRole('heading', { name: '老城散步更新版' })).toBeVisible()
    await expect(publicPage.getByRole('button', { name: '使用 Google 登入' })).toBeEnabled()
    await expect(publicPage.getByRole('button', { name: '編輯本日行程' })).toHaveCount(0)
    expect(writes).toEqual([0, 0])
  } finally {
    await first.close()
    await second.close()
    await viewer.close()
  }
})

import { expect, test } from '@playwright/test'

test('website updates a shared day and rejects a stale edit', async ({ browser, baseURL }) => {
  test.skip(!process.env.VITE_ITINERARY_API_URL, 'Build with a test itinerary API URL first.')
  const contexts = await Promise.all(Array.from({ length: 3 }, () => browser.newContext({ baseURL })))
  let sha = 'first'
  let day = { title: 'Hanoi', destination: '河內老城', group: '5 人', summary: '', notes: '', reservation: '', stops: [] }
  try {
    for (const [index, context] of contexts.entries()) {
      if (index < 2) await context.addInitScript(() => sessionStorage.setItem('hanoi-itinerary-session', 'test-token'))
      await context.route('**/days/1', async route => {
        const headers = { 'access-control-allow-origin': '*' }
        if (route.request().method() === 'OPTIONS') {
          await route.fulfill({ status: 204, headers: { ...headers, 'access-control-allow-methods': 'GET, PUT', 'access-control-allow-headers': 'authorization, content-type' } })
        } else if (route.request().method() === 'GET') {
          await route.fulfill({ headers, json: { sha, day } })
        } else {
          const body = route.request().postDataJSON()
          if (body.sha !== sha) {
            await route.fulfill({ status: 409, headers })
            return
          }
          sha = 'second'
          day = { ...day, ...body.draft }
          await route.fulfill({ headers, json: { sha, day } })
        }
      })
    }
    const [host, guest, viewer] = await Promise.all(contexts.map(context => context.newPage()))
    await Promise.all([host.goto('./#itinerary'), guest.goto('./#itinerary')])
    for (const page of [host, guest]) await page.getByRole('button', { name: '編輯本日行程' }).click()
    await host.getByLabel('主要目的地').fill('老城散步更新版')
    await host.getByRole('button', { name: '儲存行程' }).click()
    await expect(host.getByRole('heading', { name: '老城散步更新版' })).toBeVisible()
    await guest.getByRole('button', { name: '儲存行程' }).click()
    await expect(guest.getByRole('alert')).toContainText('其他旅伴更新')
    await viewer.goto('./#itinerary')
    await expect(viewer.getByRole('heading', { name: '老城散步更新版' })).toBeVisible()
    await expect(viewer.getByRole('button', { name: '使用 Google 登入' })).toBeEnabled()
    await expect(viewer.getByRole('button', { name: '編輯本日行程' })).toHaveCount(0)
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})

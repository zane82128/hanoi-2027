import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const base = 'http://127.0.0.1:4187/'
const custom = 'https://example.com/trip-cover.png'
const broken = 'https://example.com/broken-cover.png'
const browser = await chromium.launch()
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } })
    await page.route(custom, route => route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="green"/></svg>',
    }))
    await page.route(broken, route => route.abort())
    await page.goto(base)
    const title = 'Cover fixture ' + width
    const id = await page.evaluate(async ({ base, title }) => {
      const { connection } = await import(base + 'src/services/sharedItinerary.ts')
      const { auth, authModule } = await connection
      if (!auth.emulatorConfig || auth.app.options.projectId !== 'demo-hanoi') throw Error('demo only')
      const sub = crypto.randomUUID()
      await authModule.signInWithCredential(auth, authModule.GoogleAuthProvider.credential(
        JSON.stringify({ sub, email: sub + '@example.com', email_verified: true, name: 'Owner' }),
      ))
      const { createTrip, emptyDay } = await import(base + 'src/features/trips/trips.ts')
      return createTrip(auth.currentUser.uid, title, {
        title, destination: 'Hanoi', startDate: '',
        days: [{ ...emptyDay(), title: '河內' }],
      })
    }, { base, title })
    const panel = page.getByRole('dialog', { name: '旅程設定' })
    const input = panel.getByLabel('封面圖片網址')
    const cover = page.locator('article.dashboard-card').filter({ hasText: title }).locator('.dashboard-photo img')
    async function home() {
      await page.goto(base + '#trips')
      await expect(cover).toBeVisible()
    }
    async function settings() {
      await page.goto(base + '#trip/' + id + '/settings')
      await expect(input).toBeVisible()
    }
    async function save(value) {
      await input.fill(value)
      await panel.getByRole('button', { name: '儲存旅程' }).click()
      await expect(panel.getByRole('status').filter({ hasText: '旅程已儲存。' })).toBeVisible()
    }

    await home()
    const automatic = await cover.getAttribute('src')
    assert.ok(automatic)
    await settings()
    const size = await panel.evaluate(element => ({ width: element.clientWidth, scroll: element.scrollWidth }))
    assert.ok(size.scroll <= size.width + 1, JSON.stringify({ width, size }))
    await input.fill('http://example.com/cover.png')
    await panel.getByRole('button', { name: '儲存旅程' }).click()
    await expect(panel.getByText('請輸入有效的 HTTPS 封面圖片網址。')).toBeVisible()
    await save(custom)
    await home()
    await expect(cover).toHaveAttribute('src', custom)
    await settings()
    await expect(input).toHaveValue(custom)
    await save(broken)
    await home()
    await expect(cover).toHaveAttribute('src', automatic)
    await settings()
    await save('')
    await home()
    await expect(cover).toHaveAttribute('src', automatic)
    await settings()
    await expect(input).toHaveValue('')
    console.log('PASS trip cover width ' + width)
    await page.close()
  }
} finally {
  await browser.close()
}

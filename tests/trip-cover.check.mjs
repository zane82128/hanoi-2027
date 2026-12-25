import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const base = 'http://127.0.0.1:4187/'
const broken = 'https://example.com/broken-cover.png'
const browser = await chromium.launch()
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } })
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
      const { createTrip, emptyDay, updateTrip } = await import(base + 'src/features/trips/trips.ts')
      const id = await createTrip(auth.currentUser.uid, title, {
        title, destination: 'Hanoi', startDate: '',
        days: [{ ...emptyDay(), title: '河內' }],
      })
      const { firestore, db } = await connection
      const { parseTrip } = await import(base + 'src/features/trips/tripModels.ts')
      const snapshot = await firestore.getDoc(firestore.doc(db, 'trips', id))
      await updateTrip({ ...parseTrip(id, snapshot.data()), coverUrl: 'https://example.com/broken-cover.png' })
      return id
    }, { base, title })
    const panel = page.getByRole('dialog', { name: '旅程設定' })
    const input = panel.getByLabel('上傳封面圖片')
    const cover = page.locator('article.dashboard-card').filter({ hasText: title }).locator('.dashboard-photo img')
    async function home() {
      await page.goto(base + '#trips')
      await expect(cover).toBeVisible()
    }
    async function settings() {
      await page.goto(base + '#trip/' + id + '/settings')
      await expect(input).toBeVisible()
    }
    async function save() {
      await panel.getByRole('button', { name: '儲存旅程' }).click()
      await expect(panel.getByRole('status').filter({ hasText: /^已儲存 / })).toBeVisible()
    }

    await home()
    const automatic = await cover.getAttribute('src')
    assert.ok(automatic)
    await settings()
    const size = await panel.evaluate(element => ({ width: element.clientWidth, scroll: element.scrollWidth }))
    assert.ok(size.scroll <= size.width + 1, JSON.stringify({ width, size }))
    await expect(panel.getByAltText('旅程封面預覽')).toHaveAttribute('src', broken)
    await input.setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('invalid') })
    await expect(panel.getByRole('alert').filter({ hasText: '無法處理這張圖片' })).toBeVisible()

    const pixels = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 1800
      canvas.height = 1200
      const context = canvas.getContext('2d')
      context.fillStyle = '#397349'
      context.fillRect(0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/png').split(',')[1]
    })
    await input.setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from(pixels, 'base64') })
    const preview = panel.getByAltText('旅程封面預覽')
    await expect(preview).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
    await expect.poll(() => preview.evaluate(image => image.naturalWidth)).toBe(1400)
    const custom = await preview.getAttribute('src')
    assert.ok(Buffer.from(custom.split(',')[1], 'base64').length <= 96 * 1024)
    await save()
    await home()
    await expect(cover).toHaveAttribute('src', custom)
    await settings()
    await expect(preview).toHaveAttribute('src', custom)
    await panel.getByRole('button', { name: '移除封面' }).click()
    await expect(preview).toHaveCount(0)
    await save()
    await home()
    await expect(cover).toHaveAttribute('src', automatic)
    await settings()
    await expect(preview).toHaveCount(0)
    const commitRequest = /documents:commit/
    await page.route(commitRequest, route => route.fulfill({
      status: 403, json: { error: { code: 403, message: 'Test write denied', status: 'PERMISSION_DENIED' } },
    }))
    await panel.getByLabel('目的地').fill('Trip saved after retry')
    await expect(panel.getByRole('button', { name: '儲存失敗，點此重試' })).toBeVisible({ timeout: 12000 })
    await page.unroute(commitRequest)
    await panel.getByRole('button', { name: '儲存失敗，點此重試' }).click()
    await expect(panel.getByText(/^已儲存 /)).toBeVisible()
    await page.reload()
    await settings()
    await expect(panel.getByLabel('目的地')).toHaveValue('Trip saved after retry')
    console.log('PASS trip cover width ' + width)
    await page.close()
  }
} finally {
  await browser.close()
}

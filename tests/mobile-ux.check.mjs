import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const base = 'http://127.0.0.1:4187/'
const browser = await chromium.launch()
try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 800 }]) {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' })
    await page.goto(base)
    const id = await page.evaluate(async base => {
      const { connection } = await import(base + 'src/services/sharedItinerary.ts')
      const { auth, authModule } = await connection
      if (!auth.emulatorConfig || auth.app.options.projectId !== 'demo-hanoi') throw Error('Demo only')
      const sub = crypto.randomUUID()
      await authModule.signInWithCredential(auth, authModule.GoogleAuthProvider.credential(
        JSON.stringify({ sub, email: sub + '@example.com', email_verified: true, name: 'Mobile guest' }),
      ))
      const { createTrip } = await import(base + 'src/features/trips/trips.ts')
      return createTrip(auth.currentUser.uid, 'Mobile layout fixture')
    }, base)
    await page.goto(base + '#trip/' + id)
    const nickname = page.getByRole('region', { name: '設定旅程暱稱' })
    await expect(nickname).toBeVisible()
    await nickname.getByRole('button', { name: '略過' }).click()
    await expect(nickname).toHaveCount(0)
    const dates = page.getByRole('group', { name: '選擇旅程天數' })
    const add = page.getByRole('button', { name: '新增行程項目' })
    await expect(dates).toBeVisible()
    await expect(page.getByRole('button', { name: '上一天' })).toHaveCount(0)
    await expect(add).toBeVisible()
    assert.ok((await dates.boundingBox()).y < (await add.boundingBox()).y)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width)
    await add.click()
    const dialog = page.getByRole('dialog', { name: '新增行程項目' })
    const save = dialog.getByRole('button', { name: '完成', exact: true })
    await expect(dialog).toBeVisible()
    const layout = await dialog.evaluate(element => ({
      maxHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
      overflow: getComputedStyle(element).overflowY,
      width: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }))
    assert.ok(layout.maxHeight <= viewport.height)
    assert.ok(layout.scrollWidth <= layout.width + 1)
    assert.ok(['auto', 'scroll'].includes(layout.overflow) || layout.scrollHeight <= layout.maxHeight)
    await dialog.getByLabel('項目名稱').fill('Mobile saved activity')
    await save.scrollIntoViewIfNeeded()
    await save.click()
    await expect(page.getByRole('status').filter({hasText:/^已儲存 /})).toBeVisible()
    await expect(page.locator('.planner-save-dock')).toHaveCount(0)
    await expect(page.locator('.planner-timeline:visible').getByText('Mobile saved activity', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: '旅程背景資料' }).click()
    await expect(page.getByRole('heading', { name: '旅程資料' })).toBeVisible()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width)
    console.log(`PASS ${viewport.width}×${viewport.height}: itinerary order, no overflow, dialog scroll and submit, autosave, navigation`)
    await page.close()
  }
} finally {
  await browser.close()
}

import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const base = process.env.TEST_APP_URL ?? 'http://127.0.0.1:4187/'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(base)
  const id = await page.evaluate(async base => {
    const { auth, authModule } = await (await import(base + 'src/services/sharedItinerary.ts')).connection
    if (!auth.emulatorConfig || auth.app.options.projectId !== 'demo-hanoi') throw Error('Demo only')
    const sub = crypto.randomUUID()
    await authModule.signInWithCredential(auth, authModule.GoogleAuthProvider.credential(JSON.stringify({
      sub, email: sub + '@example.com', email_verified: true, name: 'Developer fixture',
    })))
    const { createTrip, emptyDay, emptyStop } = await import(base + 'src/features/trips/trips.ts')
    return createTrip(auth.currentUser.uid, 'Release edit integrity', {
      title: 'Release edit integrity', startDate: '2027-04-01', destination: '',
      days: [{ ...emptyDay(), stops: [
        { ...emptyStop(), title: 'Lunch', time: '12:30' },
        { ...emptyStop(), title: 'Morning', time: '09:30' },
        { ...emptyStop(), title: 'Original text', time: '晚餐後' },
      ] }, emptyDay()],
    })
  }, base)
  await page.goto(base + '#trip/' + id + '/edit')
  const titles = page.locator('.planner-timeline:visible .trip-stop-title')
  await expect(titles).toHaveText(['Morning', 'Lunch', 'Original text'])
  const sort = page.getByLabel('排序', { exact: true })
  await sort.selectOption('manual')
  await expect(titles).toHaveText(['Lunch', 'Morning', 'Original text'])
  await page.getByRole('status').filter({hasText:/^已儲存 /}).waitFor()
  await page.reload()
  await expect(sort).toHaveValue('manual')
  await expect(titles).toHaveText(['Lunch', 'Morning', 'Original text'])

  const stop = page.getByRole('dialog', { name: '編輯行程項目' })
  await page.getByRole('button', { name: '編輯行程項目：Morning' }).click()
  await stop.getByLabel('結束時間').fill('08:30')
  await expect(stop.getByRole('alert')).toBeVisible()
  for (const name of ['完成', '上移項目', '下移項目', '移動日期', '複製', '新增地點資料']) {
    await expect(stop.getByRole('button', { name, exact: true })).toBeDisabled()
  }
  await stop.getByRole('button', { name: '取消', exact: true }).click()
  await stop.waitFor({ state: 'hidden' })

  async function serverTrip(change) {
    return page.evaluate(async ({ base, id, change }) => {
      const { firestore, db } = await (await import(base + 'src/services/sharedItinerary.ts')).connection
      const { parseTrip, updateTrip } = await import(base + 'src/features/trips/trips.ts')
      const snap = await firestore.getDocFromServer(firestore.doc(db, 'trips', id))
      const trip = parseTrip(id, snap.data())
      if (!change) return trip
      if (change === 'delete') trip.days[0].stops = trip.days[0].stops.filter(stop => stop.title !== 'Original text')
      else if (change === 'conflict') trip.days[0].stops.find(stop => stop.title === 'Lunch').note = 'Remote lunch note'
      else trip.days[0].stops.find(stop => stop.title === 'Morning').location = 'Remote address'
      await updateTrip(trip)
      return parseTrip(id, (await firestore.getDocFromServer(firestore.doc(db, 'trips', id))).data())
    }, { base, id, change })
  }

  const editor = page.locator('#guide-place-editor')
  async function startPlace(title) {
    await page.getByRole('button', { name: '編輯行程項目：' + title }).click()
    await stop.getByRole('button', { name: '新增地點資料' }).click()
    await expect(editor.getByLabel('地點名稱')).toHaveValue(title)
  }
  const before = await serverTrip()
  await startPlace('Morning')
  await editor.getByLabel('地點名稱').fill('Cancelled venue')
  await editor.getByRole('button', { name: '取消', exact: true }).click()
  assert.deepEqual(await serverTrip(), before)

  await page.getByRole('button', { name: '編輯行程項目：Morning' }).click()
  await stop.getByLabel('項目名稱').fill('Edited morning')
  await stop.getByLabel('開始時間').fill('10:15')
  await stop.getByLabel('項目備註').fill('Local note')
  await stop.getByRole('button', { name: '新增地點資料' }).click()
  await expect(editor.getByLabel('地點名稱')).toHaveValue('Edited morning')
  const edited = await serverTrip('edit')
  await page.waitForFunction(() => document.body.textContent.includes('Remote address'))
  await editor.getByRole('button', { name: '儲存地點' }).click()
  await expect.poll(async () => (await serverTrip()).revision).toBe(edited.revision + 1)
  const linked = await serverTrip()
  const morning = linked.days[0].stops.find(stop => stop.title === 'Edited morning')
  assert.equal(morning.note, 'Local note')
  assert.equal(morning.time, '10:15')
  assert.equal(morning.location, 'Remote address')
  assert.equal(morning.placeId, linked.places[0].id)

  await page.getByRole('button', { name: '編輯行程項目：Lunch' }).click()
  await stop.getByLabel('項目備註').fill('Local lunch note')
  await stop.getByRole('button', { name: '新增地點資料' }).click()
  await expect(editor.getByLabel('地點名稱')).toHaveValue('Lunch')
  const conflicting = await serverTrip('conflict')
  await page.waitForFunction(() => document.body.textContent.includes('Remote lunch note'))
  await editor.getByRole('button', { name: '儲存地點' }).click()
  await expect(editor.getByRole('alert')).toContainText('旅伴已修改')
  assert.deepEqual(await serverTrip(), conflicting)
  await editor.getByRole('button', { name: '取消', exact: true }).click()

  await startPlace('Original text')
  const deleted = await serverTrip('delete')
  await page.getByRole('button', { name: '每日行程' }).click()
  await expect(titles).toHaveText(['Lunch', 'Edited morning'])
  await page.getByRole('button', { name: '旅程背景資料' }).click()
  await editor.getByRole('button', { name: '儲存地點' }).click()
  await expect(editor.getByRole('alert')).toContainText('已移動或刪除')
  assert.deepEqual(await serverTrip(), deleted)
  console.log('PASS time/manual order, invalid-time action guards, place cancellation, late edit merge and deleted stop rejection')

  await editor.getByRole('button', { name: '取消', exact: true }).click()
  await page.getByRole('button', { name: '每日行程' }).click()
  await page.getByRole('button', { name: '下一天', exact: true }).click()
  await page.getByRole('button', { name: '分帳', exact: true }).click()
  await page.getByRole('button', { name: '開始分帳' }).click()
  const split = page.getByRole('dialog', { name: '分帳設定與成員' })
  await split.getByLabel('目的地幣別').selectOption('TWD')
  await split.getByRole('button', { name: '儲存設定' }).click()
  const addExpense = page.getByRole('button', { name: '記一筆', exact: true })
  await expect(addExpense).toBeEnabled()
  await addExpense.click()
  const expense = page.getByRole('dialog', { name: '記一筆' })
  await expect(expense.getByLabel('日期', { exact: true })).toHaveValue('2027-04-02')
  await expect(expense.getByText('邀請旅伴加入後即可分帳。')).toBeVisible()
  await expect(expense.getByLabel('付款人')).toHaveCount(0)
  await expense.getByLabel('項目名稱', { exact: true }).fill('Solo cost')
  await expense.getByLabel('金額', { exact: true }).fill('15')
  await expense.getByRole('button', { name: '儲存支出' }).click()
  await expect(page.getByRole('heading', { name: '支出明細' })).toBeVisible()
  assert.notEqual(await addExpense.evaluate(button => getComputedStyle(button).position), 'fixed')
  const amount = page.locator('.split-history-detail .split-member-balance strong')
  for (const [width, height] of [[360, 780], [360, 800], [390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    await amount.scrollIntoViewIfNeeded()
    const a = await amount.boundingBox()
    const b = await addExpense.boundingBox()
    assert.ok(a && b && (a.y + a.height <= b.y || b.y + b.height <= a.y ||
      a.x + a.width <= b.x || b.x + b.width <= a.x), `CTA overlaps amount at ${width}×${height}`)
  }
  console.log('PASS first owner sync, viewed-day expense date, solo expense and in-flow history CTA')
} finally {
  await browser.close()
}

import { expect, test } from '@playwright/test'

test('my trips opens without replacing the Hanoi itinerary', async ({ page }) => {
  await page.goto('./#trips')
  await expect(page.getByRole('heading', { name: '我的旅程' })).toBeVisible()
  await page.getByRole('link', { name: /HANOI 2027/ }).click()
  await expect(page).toHaveURL(/#itinerary$/)
  await expect(page.locator('#active-day')).toBeVisible()
})

test('production subpath, images, navigation and responsive layout', async ({ page, request }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto('./#hanoi')
  await expect(page.getByRole('heading', { name: 'HANOI 2027' })).toBeVisible()
  const menu = page.getByRole('button', { name: '開啟選單' })
  if (await menu.isVisible()) await menu.click()
  await page.getByRole('navigation').getByRole('link', { name: '每日行程' }).click()
  await expect(page).toHaveURL(/#itinerary$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: '初抵河內 · 老城散步' })).toBeVisible()
  const dates = page.locator('#itinerary .days')
  if (page.viewportSize()!.width < 640) {
    await expect(dates).toHaveCSS('grid-template-columns', /^(\S+px ){5}\S+px$/)
    await dates.evaluate(element => window.scrollTo({ top: window.scrollY + element.getBoundingClientRect().top + 120, behavior: 'instant' }))
    await expect.poll(() => dates.evaluate(element => Math.abs(
      element.getBoundingClientRect().top - document.querySelector('.site-header')!.getBoundingClientRect().bottom,
    ))).toBeLessThan(2)
  }
  const dayFive = dates.getByRole('button', { name: /DAY 05/ })
  await dayFive.click()
  await expect(dayFive).toHaveAttribute('aria-pressed', 'true')
  if (page.viewportSize()!.width < 640) {
    await expect.poll(() => page.locator('#active-day').evaluate(element => Math.abs(
      element.getBoundingClientRect().top - document.querySelector('.days')!.getBoundingClientRect().bottom,
    ))).toBeLessThan(12)
  }
  await expect(page.locator('.group')).toHaveText('4 人')
  await expect(page.getByRole('region', { name: '本日住宿' })).toContainText('尚未填寫住宿')
  await expect(page.getByRole('link', { name: '在 GitHub 編輯本日行程' })).toHaveAttribute('href', /\/edit\/main\/src\/data\/itinerary\/day-05\.json$/)
  await page.locator('#trip-info > summary').click()
  await page.getByRole('button', { name: '寧平', exact: true }).click()
  await expect(page.locator('.place')).toHaveCount(2)
  await page.locator('#explore').getByRole('button', { name: '全部' }).click()
  await page.getByRole('button', { name: '蛋咖啡', exact: true }).click()
  await expect(page.getByRole('heading', { name: '蛋咖啡店家待確認' })).toBeVisible()
  await page.locator('img').evaluateAll(images => images.forEach(image => { (image as HTMLImageElement).loading = 'eager' }))
  await expect.poll(() => page.locator('img').evaluateAll(images => images.filter(image => (image as HTMLImageElement).naturalWidth > 0).length)).toBe(10)
  await expect(page.locator('.fallback')).toHaveCount(0)
  const links = await page.locator('a[href^="#"]').evaluateAll(anchors => anchors.map(anchor => anchor.getAttribute('href')!))
  for (const link of links) await expect(page.locator(link)).toHaveCount(1)
  const credit = await page.getByRole('link', { name: '攝影來源與授權' }).getAttribute('href')
  expect((await request.get(new URL(credit!, page.url()).href)).ok()).toBeTruthy()
  for (const href of await page.getByRole('link', { name: 'Google Maps' }).evaluateAll(anchors => anchors.map(anchor => (anchor as HTMLAnchorElement).href))) {
    const url = new URL(href)
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/search/')
    expect(url.searchParams.get('query')).toBeTruthy()
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => window.innerWidth))
  expect(errors).toEqual([])
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await page.screenshot({ path: info.outputPath('overview.png'), fullPage: true, animations: 'disabled' })
  await page.screenshot({ path: info.outputPath('hero.png'), animations: 'disabled' })
})

test('budget conversion, per-item splits, backup and checklist persist', async ({ page }) => {
  await page.goto('./#budget')
  await page.getByLabel('金額', { exact: true }).fill('1000')
  await page.getByLabel('分攤人數').fill('5')
  await page.getByLabel('項目備註').fill('包車')
  await page.getByRole('button', { name: '加入費用' }).click()
  await page.locator('select[name=currency]').selectOption('VND')
  await page.getByLabel('金額', { exact: true }).fill('300000')
  await page.getByLabel('分攤人數').fill('4')
  await page.getByLabel('項目備註').fill('晚餐')
  await page.getByRole('button', { name: '加入費用' }).click()
  await expect(page.getByText('待設定匯率')).toHaveCount(2)
  await page.getByLabel('1 TWD 等於多少 VND').fill('750')
  await expect(page.locator('.totals dd').first()).toContainText('1,400')
  await expect(page.locator('.totals dd').last()).toContainText('300')
  await page.getByRole('checkbox', { name: '護照' }).check()
  await page.reload()
  await expect(page.getByRole('checkbox', { name: '護照' })).toBeChecked()
  await expect(page.locator('.totals dd').first()).toContainText('1,400')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '匯出 JSON' }).click()
  const backup = await (await download).path()
  await page.getByRole('button', { name: '刪除 晚餐' }).click()
  await expect(page.locator('.expense')).toHaveCount(1)
  await page.getByLabel('匯入 JSON').setInputFiles(backup)
  await page.getByRole('button', { name: '取代目前預算' }).click()
  await expect(page.locator('.expense')).toHaveCount(2)
})

test('countdown uses actual instants and Vietnam trip days', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-01T06:30:00+08:00'))
  await page.goto('./#hanoi')
  await expect(page.locator('.countdown')).toContainText('01 天')
  await page.clock.setFixedTime(new Date('2027-01-06T01:00:00+07:00'))
  await page.reload()
  await expect(page.locator('.countdown')).toContainText('Day 5 / 6')
  await page.clock.setFixedTime(new Date('2027-01-07T16:10:00+08:00'))
  await page.reload()
  await expect(page.locator('.countdown')).toContainText('旅程已完成')
})

test('invites without a URL fragment open the trip route and survive reload', async ({ page }) => {
  await page.goto('./?trip=Hanoi2027PublicTrip1')
  await expect(page).toHaveURL(/#shared\/Hanoi2027PublicTrip1\/legacy$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: '連結已失效' })).toBeVisible()
  await page.getByRole('link', { name: '回我的旅程', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: '我的旅程' })).toBeVisible()
})

test('truncated invites show a recovery link', async ({ page }) => {
  await page.goto('./?trip=Hanoi2027')
  await expect(page.getByRole('heading', { name: '邀請連結不完整' })).toBeVisible()
  await expect(page.getByRole('link', { name: '回我的旅程' })).toBeVisible()
})

for (const path of ['/hanoi-2027/', '/Journey-App/']) {
test(`PWA installs under ${path} and loads its shell offline`, async ({ page, context }) => {
  await page.goto(path)
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!
    return (await fetch(link.href)).json()
  })
  expect(manifest.display).toBe('standalone')
  expect(manifest.scope).toBe('./')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(scope).toBe(new URL(path, page.url()).href)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: '我的旅程' })).toBeVisible()
  await context.setOffline(false)
})
}

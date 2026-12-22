import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:4187/'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(base)
  const id = await page.evaluate(async base => {
    const { connection } = await import(base + 'src/services/sharedItinerary.ts')
    const { auth, authModule } = await connection
    if (!auth.emulatorConfig || !auth.app.options.projectId.startsWith('demo-')) throw Error('Use a demo emulator')
    const unique = `route-owner-${crypto.randomUUID()}`
    const credential = authModule.GoogleAuthProvider.credential(JSON.stringify({ sub: unique, email: `${unique}@example.com`, email_verified: true }))
    const uid = (await authModule.signInWithCredential(auth, credential)).user.uid
    const { createTrip, emptyDay } = await import(base + 'src/features/trips/trips.ts')
    return createTrip(uid, 'Route test', { destination: 'Ninh Binh', startDate: '2027-01-02', days: [emptyDay()] })
  }, base)
  const card = page.locator(`a[href='#trip/${id}']`)
  await card.waitFor()
  await page.reload()
  await card.waitFor()
  await page.evaluate(() => {
    window.routeLoadingSeen = false
    new MutationObserver(() => {
      if (document.querySelector('.trip-loading') || [...document.querySelectorAll('[role=status]')].some(node => node.textContent.includes('\u6b63\u5728\u8f09\u5165\u65c5\u7a0b'))) window.routeLoadingSeen = true
    }).observe(document.documentElement, { childList: true, subtree: true })
  })
  for (let i = 0; i < 3; i++) {
    await card.click()
    await page.locator('.trip-workspace').waitFor()
    await page.locator('.trip-toolbar-inner > a').click()
    await card.waitFor()
  }
  assert.equal(await page.evaluate(() => window.routeLoadingSeen), false)
  await page.evaluate(async base => {
    const { connection } = await import(base + 'src/services/sharedItinerary.ts')
    const { auth, authModule } = await connection
    await authModule.signOut(auth)
    const unique = `route-other-${crypto.randomUUID()}`
    await authModule.signInWithCredential(auth, authModule.GoogleAuthProvider.credential(JSON.stringify({ sub: unique, email: `${unique}@example.com`, email_verified: true })))
  }, base)
  await card.waitFor({ state: 'detached' })
  await page.getByText('\u9084\u6c92\u6709\u65c5\u7a0b', { exact:false }).waitFor()
  await page.evaluate(id => { location.hash = '#trip/' + id }, id)
  await page.getByRole('heading', { name: '\u7121\u6cd5\u958b\u555f\u65c5\u7a0b' }).waitFor()
  assert.equal(await page.locator('.trip-workspace').count(), 0)
  console.log('PASS returning navigation without loading screen, account isolation and private trip denial')
} finally {
  await browser.close()
}

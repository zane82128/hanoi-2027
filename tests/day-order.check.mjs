import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = 'http://127.0.0.1:4187/'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  await page.goto(base)
  const fixture = await page.evaluate(async base => {
    const { connection } = await import(base + 'src/services/sharedItinerary.ts')
    const { auth, authModule } = await connection
    if (!auth.emulatorConfig || !auth.app.options.projectId.startsWith('demo-')) throw Error('Use a demo emulator')
    const key = `day-order-${crypto.randomUUID()}`
    const uid = (await authModule.signInWithCredential(auth,authModule.GoogleAuthProvider.credential(JSON.stringify({sub:key,email:`${key}@example.com`,email_verified:true})))).user.uid
    const { createTrip, emptyDay, emptyStop } = await import(base + 'src/features/trips/trips.ts')
    const days = Array.from({length:12},(_,index)=>({...emptyDay(),title:`Day location ${index+1}`,lodging:`Hotel ${index+1}`,notes:`Note ${index+1}`,stops:[{...emptyStop(),title:`Activity ${index+1}`,time:'09:30'}]}))
    const id = await createTrip(uid,'Day order test',{destination:'Ninh Binh',startDate:'2027-01-02',days})
    const {changeShareSettings}=await import(base+'src/features/trips/tripSharing.ts')
    await changeShareSettings(id,'enableView')
    const {firestore,db}=await connection
    const token=(await firestore.getDocFromServer(firestore.doc(db,'tripShareSettings',id))).data().viewLinkToken
    return {id,days,token}
  },base)
  await page.locator(`a[href='#trip/${fixture.id}']`).click()
  await page.locator('.trip-workspace').waitFor()
  const trigger = page.locator('.trip-date-trigger:visible')
  await trigger.click()
  const dialog = page.getByRole('dialog',{name:'\u9078\u64c7\u65e5\u671f'})
  await dialog.waitFor()
  const rows = dialog.locator('.trip-date-row')
  const getIds = () => rows.evaluateAll(elements=>elements.map(el=>el.dataset.dayId))
  const initial = fixture.days.map(day=>day.id)
  const swapped = [initial[1],initial[0],...initial.slice(2)]
  assert.deepEqual(await getIds(),initial)
  async function awaitSaved(ids) {
    await dialog.getByText('\u5df2\u8abf\u6574\u884c\u7a0b\u9806\u5e8f',{exact:true}).waitFor()
    await page.waitForFunction(()=>!document.querySelector('.planner-edit')?.disabled)
    assert.deepEqual(await getIds(),ids)
  }
  const grip = rows.nth(1).locator('.trip-date-grip')
  const a = await grip.boundingBox(), b = await rows.nth(0).boundingBox()
  await page.waitForTimeout(350)
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2)
  await page.mouse.down()
  await page.mouse.move(a.x+a.width/2,b.y+8,{steps:12})
  await page.waitForTimeout(120)
  await page.mouse.up()
  await awaitSaved(swapped)
  // Undo restores the complete original order, including the existing day IDs.
  await dialog.getByRole('button',{name:'\u5fa9\u539f'}).click()
  await dialog.getByText('\u5df2\u5fa9\u539f\u884c\u7a0b\u9806\u5e8f',{exact:true}).waitFor()
  assert.deepEqual(await getIds(),initial)
  // Real Chromium touch events, rather than HTML5 drag simulation.
  const cdp = await page.context().newCDPSession(page)
  const touch = await rows.nth(1).locator('.trip-date-grip').boundingBox()
  const target = await rows.nth(0).boundingBox()
  const x = touch.x+touch.width/2, y = touch.y+touch.height/2, endY = target.y+8
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  for(let i=1;i<=10;i++) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+(endY-y)*i/10}]})
    await page.waitForTimeout(16)
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await awaitSaved(swapped)
  // Keyboard movement is available on the grip; cancellation must not save.
  await rows.nth(0).locator('.trip-date-grip').focus()
  await page.keyboard.press('ArrowDown')
  await awaitSaved(initial)
  assert.equal(await page.evaluate(()=>document.activeElement?.closest('[data-day-id]')?.getAttribute('data-day-id')),initial[1])
  const cancel = await rows.nth(1).locator('.trip-date-grip').boundingBox()
  await page.mouse.move(cancel.x+cancel.width/2,cancel.y+cancel.height/2)
  await page.mouse.down()
  await page.mouse.move(cancel.x+cancel.width/2,cancel.y-50,{steps:8})
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.waitForTimeout(150)
  assert.deepEqual(await getIds(),initial)
  // Offline transaction failure restores server-confirmed order and keeps the picker open.
  await page.context().setOffline(true)
  await rows.nth(1).locator('.trip-date-grip').focus()
  await page.keyboard.press('ArrowUp')
  await dialog.getByText('\u5132\u5b58\u5931\u6557\uff0c\u5df2\u6062\u5fa9\u539f\u9806\u5e8f\u3002',{exact:true}).waitFor({timeout:25000})
  assert.deepEqual(await getIds(),initial)
  await page.context().setOffline(false)
  await page.waitForTimeout(700)
  // A long-list drag can scroll internally and move across several days.
  await rows.nth(0).locator('.trip-date-grip').scrollIntoViewIfNeeded()
  const start = await rows.nth(0).locator('.trip-date-grip').boundingBox()
  const list = await dialog.locator('.trip-date-options').boundingBox()
  await page.mouse.move(start.x+start.width/2,start.y+start.height/2)
  await page.mouse.down()
  await page.mouse.move(start.x+start.width/2,list.y+list.height-4,{steps:15})
  await page.waitForTimeout(900)
  assert.ok(await dialog.locator('.trip-date-options').evaluate(e=>e.scrollTop)>0)
  await page.mouse.up()
  await dialog.getByText('\u5df2\u8abf\u6574\u884c\u7a0b\u9806\u5e8f',{exact:true}).waitFor()
  await page.waitForFunction(()=>!document.querySelector('.planner-edit')?.disabled)
  const finalOrder=await getIds()
  assert.ok(finalOrder.indexOf(initial[0])>2)
  await page.reload()
  await page.locator('.trip-date-trigger:visible').click()
  assert.deepEqual(await getIds(),finalOrder)
  // Check transaction result, all existing day objects intact and reordered.
  const stored=await page.evaluate(async ({base,id})=>{const {watchTrip}=await import(base+'src/features/trips/trips.ts');return new Promise(resolve=>{const off=watchTrip(id,t=>{off();resolve(t)},()=>{})})},{base,id:fixture.id})
  assert.deepEqual(stored.days, finalOrder.map(id=>fixture.days.find(day=>day.id===id)))
  const staleWrite=await page.evaluate(async ({base,stored,days}) => {
    const {updateTrip}=await import(base+'src/features/trips/trips.ts')
    try {await updateTrip({...stored,revision:stored.revision-1,days});return 'unexpected-success'}
    catch(error){return error.message}
  },{base,stored,days:fixture.days})
  assert.equal(staleWrite,'TRIP_CHANGED')
  assert.deepEqual(await getIds(),finalOrder)
  const guest=await browser.newPage({viewport:{width:390,height:844}})
  await guest.goto(`${base}?trip=${fixture.id}&view=${fixture.token}`)
  await guest.locator('.trip-date-trigger:visible').click()
  assert.equal(await guest.locator('.trip-date-grip').count(),0)
  await guest.locator('.trip-date-option').nth(1).click()
  await guest.getByRole('dialog',{name:'\u9078\u64c7\u65e5\u671f'}).waitFor({state:'hidden'})
  console.log('PASS mouse, touch, keyboard, cancel, undo, offline rollback, long-list auto-scroll, persistent whole-day order, stale revision rejection, guest read-only')
} finally {await browser.close()}

import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
const base = 'http://127.0.0.1:4187/'
const browser = await chromium.launch()
try {
  const owner = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const editor = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const guest = await browser.newPage()
  async function login(page, name, navigate = true) {
    if (navigate) await page.goto(base)
    await page.evaluate(async ({base,name})=>{
      const { connection } = await import(base+'src/services/sharedItinerary.ts')
      const {auth,authModule}=await connection
      if(!auth.emulatorConfig||auth.app.options.projectId!=='demo-hanoi') throw Error('Demo only')
      const sub=crypto.randomUUID()
      await authModule.signInWithCredential(auth,authModule.GoogleAuthProvider.credential(JSON.stringify({sub,email:sub+'@example.com',email_verified:true,name})))
    },{base,name})
  }
  await login(owner,'Sharing owner')
  await owner.getByRole('button', { name: '新增旅程' }).click()
  await owner.getByLabel('旅程名稱').fill('Dual link browser fixture')
  await owner.getByRole('button', { name: '建立旅程' }).click()
  await owner.waitForURL('**/#trip/*')
  const id = new URL(owner.url()).hash.split('/')[1]
  const ownerSetup = owner.getByRole('region', { name: '設定旅程暱稱' })
  await expect(ownerSetup.getByLabel('我在這趟旅程的暱稱')).toHaveValue('Sharing owner')
  await ownerSetup.getByRole('button', { name: '儲存暱稱' }).click()
  await expect(ownerSetup).toHaveCount(0)
  const fixture=await owner.evaluate(async ({base,id})=>{
    const { connection }=await import(base+'src/services/sharedItinerary.ts')
    const { changeShareSettings }=await import(base+'src/features/trips/tripSharing.ts')
    const {firestore,db}=await connection
    await changeShareSettings(id,'enableView')
    const {viewLinkToken,editLinkToken}=(await firestore.getDocFromServer(firestore.doc(db,'tripShareSettings',id))).data()
    return {id,viewLinkToken,editLinkToken}
  },{base,id})
  const view=base+'?trip='+fixture.id+'&view='+fixture.viewLinkToken
  const edit=base+'?trip='+fixture.id+'&edit='+fixture.editLinkToken
  await guest.goto(view)
  await guest.getByText('查看模式',{exact:true}).waitFor()
  await expect(guest.getByRole('region', { name: '設定旅程暱稱' })).toHaveCount(0)
  await editor.goto(edit)
  await expect(editor.getByRole('button', { name: '使用 Google 登入' })).toBeVisible()
  await login(editor, 'Sharing editor', false)
  await editor.waitForURL('**/#trip/'+fixture.id)
  const editorSetup = editor.getByRole('region', { name: '設定旅程暱稱' })
  const editorName = editorSetup.getByLabel('我在這趟旅程的暱稱')
  await expect(editorName).toHaveValue('Sharing editor')
  assert.ok(await editorSetup.evaluate(element => element.scrollWidth <= element.clientWidth + 1))
  await editorName.fill('受邀旅伴')
  await editorSetup.getByRole('button', { name: '儲存暱稱' }).click()
  await expect(editorSetup).toHaveCount(0)
  await editor.goto(edit)
  await editor.waitForURL('**/#trip/'+fixture.id)
  await owner.evaluate(async({base,fixture})=>{
    const {connection}=await import(base+'src/services/sharedItinerary.ts')
    const {firestore,db,auth}=await connection
    const notes=await firestore.getDocs(firestore.collection(db,'tripNotifications',auth.currentUser.uid,'entries'))
    if(notes.docs.filter(d=>d.data().tripId===fixture.id).length!==1)throw Error('duplicate notification')
    const {changeShareSettings}=await import(base+'src/features/trips/tripSharing.ts')
    await changeShareSettings(fixture.id,'disableView')
    const members=await firestore.getDocs(firestore.query(firestore.collection(db,'tripMembers'),firestore.where('tripId','==',fixture.id)))
    await firestore.updateDoc(members.docs[0].ref,{role:'view'})
  },{base,fixture})
  await guest.getByRole('heading',{name:'連結已失效'}).waitFor()
  await editor.goto(edit)
  await editor.waitForURL('**/#trip/'+fixture.id)
  await editor.locator('.trip-workspace').waitFor()
  assert.equal(await editor.locator('.planner-edit').count(),0)
  await editor.getByRole('button', { name: '旅伴管理' }).click()
  const roster = editor.getByRole('dialog', { name: '旅伴管理' })
  await expect(roster.getByLabel('我在這趟旅程的暱稱')).toHaveValue('受邀旅伴')
  await expect(editorSetup).toHaveCount(0)
  const racer=await browser.newPage()
  await login(racer,'Concurrent editor')
  await racer.evaluate(async({base,fixture})=>{
    const {acceptEditLink}=await import(base+'src/features/trips/tripCompanions.ts')
    await Promise.all([acceptEditLink(fixture.id,fixture.editLinkToken),acceptEditLink(fixture.id,fixture.editLinkToken)])
  },{base,fixture})
  await owner.evaluate(async({base,fixture})=>{
    const {connection}=await import(base+'src/services/sharedItinerary.ts')
    const {firestore,db,auth}=await connection
    const notes=await firestore.getDocs(firestore.collection(db,'tripNotifications',auth.currentUser.uid,'entries'))
    if(notes.docs.filter(d=>d.data().tripId===fixture.id).length!==2)throw Error('Concurrent join duplicated notification')
    const {changeShareSettings}=await import(base+'src/features/trips/tripSharing.ts')
    await changeShareSettings(fixture.id,'rotateEdit')
  },{base,fixture})
  await editor.goto(edit)
  await editor.getByRole('alert').filter({hasText:'連結已失效'}).waitFor()
  await editor.goto(base+'#trip/'+fixture.id)
  await editor.locator('.trip-workspace').waitFor()
  console.log('PASS owner and invitee nickname setup, anonymous view, persistent Google member, duplicate/concurrent join notification, live revoke, viewer role and rotated token rejection')
} finally { await browser.close() }

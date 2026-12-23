import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const base = 'http://127.0.0.1:4187/'
const browser = await chromium.launch()
try {
  const owner = await browser.newPage()
  const editor = await browser.newPage()
  const guest = await browser.newPage()
  async function login(page,name) {
    await page.goto(base)
    await page.evaluate(async ({base,name})=>{
      const { connection } = await import(base+'src/services/sharedItinerary.ts')
      const {auth,authModule}=await connection
      if(!auth.emulatorConfig||auth.app.options.projectId!=='demo-hanoi') throw Error('Demo only')
      const sub=crypto.randomUUID()
      await authModule.signInWithCredential(auth,authModule.GoogleAuthProvider.credential(JSON.stringify({sub,email:sub+'@example.com',email_verified:true,name})))
    },{base,name})
  }
  await login(owner,'Sharing owner')
  await login(editor,'Sharing editor')
  const fixture=await owner.evaluate(async base=>{
    const { connection }=await import(base+'src/services/sharedItinerary.ts')
    const { createTrip }=await import(base+'src/features/trips/trips.ts')
    const { changeShareSettings }=await import(base+'src/features/trips/tripSharing.ts')
    const {auth,firestore,db}=await connection
    const id=await createTrip(auth.currentUser.uid,'Dual link browser fixture')
    await changeShareSettings(id,'enableView')
    const {viewLinkToken,editLinkToken}=(await firestore.getDocFromServer(firestore.doc(db,'tripShareSettings',id))).data()
    return {id,viewLinkToken,editLinkToken}
  },base)
  const view=base+'?trip='+fixture.id+'&view='+fixture.viewLinkToken
  const edit=base+'?trip='+fixture.id+'&edit='+fixture.editLinkToken
  await guest.goto(view)
  await guest.getByText('查看模式',{exact:true}).waitFor()
  await editor.goto(edit)
  await editor.waitForURL('**/#trip/'+fixture.id)
  await editor.locator('.trip-workspace').waitFor()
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
  console.log('PASS anonymous view, persistent Google member, duplicate/concurrent join notification, live revoke, viewer role and rotated token rejection')
} finally { await browser.close() }

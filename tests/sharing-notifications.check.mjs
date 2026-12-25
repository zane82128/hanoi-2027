import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base='http://127.0.0.1:4187/'
const browser=await chromium.launch()
try{
  const owner=await browser.newPage({viewport:{width:390,height:844}})
  const editor=await browser.newPage()
  async function login(page,name){
    await page.goto(base)
    await page.evaluate(async({base,name})=>{
      const {connection}=await import(base+'src/services/sharedItinerary.ts')
      const {auth,authModule}=await connection
      if(!auth.emulatorConfig||auth.app.options.projectId!=='demo-hanoi')throw Error('Demo only')
      const sub=crypto.randomUUID()
      await authModule.signInWithCredential(auth,authModule.GoogleAuthProvider.credential(JSON.stringify({sub,email:sub+'@example.com',email_verified:true,name})))
    },{base,name})
  }
  await login(owner,'Owner')
  await login(editor,'New member')
  const fixture=await owner.evaluate(async base=>{
    const {connection}=await import(base+'src/services/sharedItinerary.ts')
    const {createTrip}=await import(base+'src/features/trips/trips.ts')
    const {auth,firestore,db}=await connection
    const id=await createTrip(auth.currentUser.uid,'Notification fixture')
    const token=(await firestore.getDocFromServer(firestore.doc(db,'tripShareSettings',id))).data().editLinkToken
    return {id,token}
  },base)
  const link=base+'?trip='+fixture.id+'&edit='+fixture.token
  await editor.goto(link)
  await editor.waitForURL('**/#trip/'+fixture.id)
  await owner.getByRole('button',{name:'通知（1 則未讀）'}).click()
  let dialog=owner.getByRole('dialog',{name:'通知'})
  await dialog.getByText('New member 加入旅程').waitFor()
  if(process.argv.includes('--screenshots')){await owner.waitForTimeout(350);await owner.screenshot({path:'docs/misty-forest/sharing-notifications-390.png'})}
  await dialog.getByRole('button',{name:'查看成員'}).click()
  let settings=owner.getByRole('dialog',{name:'旅程設定'})
  await settings.getByText('New member',{exact:true}).waitFor()
  await owner.waitForFunction(()=>!!document.activeElement?.hasAttribute('data-member'))
  await settings.getByRole('button',{name:'關閉編輯工具'}).click()
  await owner.getByRole('button',{name:'通知',exact:true}).click()
  dialog=owner.getByRole('dialog',{name:'通知'})
  await dialog.getByRole('button',{name:'移除',exact:true}).click()
  await owner.getByRole('dialog',{name:'確認操作'}).getByRole('button',{name:'確認',exact:true}).click()
  await dialog.getByText('已處理').waitFor()
  await editor.getByRole('heading',{name:/旅程存取權限已撤銷|無法開啟旅程/}).waitFor()
  await editor.goto(link)
  await editor.waitForURL('**/#trip/'+fixture.id)
  await dialog.getByText('New member 加入旅程').nth(1).waitFor()
  assert.equal(await dialog.getByRole('button',{name:'移除',exact:true}).count(),1)
  assert.equal(await dialog.getByText('已處理').count(),1)
  const stale=await owner.evaluate(async({base,fixture})=>{
    const {connection}=await import(base+'src/services/sharedItinerary.ts')
    const {firestore,db,auth}=await connection
    const {changeMember}=await import(base+'src/features/trips/tripCompanions.ts')
    const member=(await firestore.getDocs(firestore.query(firestore.collection(db,'tripMembers'),firestore.where('tripId','==',fixture.id)))).docs[0].data()
    const notification=(await firestore.getDocFromServer(firestore.doc(db,'tripNotifications',auth.currentUser.uid,'entries',member.joinEventId))).data()
    await changeMember(member,null)
    return {...notification,id:member.joinEventId}
  },{base,fixture})
  await editor.goto(link)
  await editor.waitForURL('**/#trip/'+fixture.id)
  await owner.evaluate(async({base,stale})=>{
    const {connection}=await import(base+'src/services/sharedItinerary.ts')
    const {auth}=await connection
    const {removeNotifiedMember}=await import(base+'src/features/trips/tripNotifications.ts')
    await removeNotifiedMember(auth.currentUser.uid,stale)
  },{base,stale})
  await editor.reload()
  await editor.locator('.trip-workspace').waitFor()
  await owner.evaluate(async({base,fixture})=>{
    const {connection}=await import(base+'src/services/sharedItinerary.ts')
    const {firestore,db,auth}=await connection
    const {parseTrip,deleteTrip}=await import(base+'src/features/trips/trips.ts')
    const {removeNotifiedMember}=await import(base+'src/features/trips/tripNotifications.ts')
    const root=await firestore.getDocFromServer(firestore.doc(db,'trips',fixture.id))
    const member=(await firestore.getDocs(firestore.query(firestore.collection(db,'tripMembers'),firestore.where('tripId','==',fixture.id)))).docs[0].data()
    const entry=firestore.doc(db,'tripNotifications',auth.currentUser.uid,'entries',member.joinEventId)
    const note=(await firestore.getDocFromServer(entry)).data()
    await deleteTrip(parseTrip(fixture.id,root.data()))
    await removeNotifiedMember(auth.currentUser.uid,{...note,id:member.joinEventId})
    if(!(await firestore.getDocFromServer(entry)).data().handledAt)throw Error('Deleted trip notification was not handled')
  },{base,fixture})
  console.log('PASS notification unread, member focus, read persistence, remove, rejoin, stale-event isolation and deleted-trip handling')
}finally{await browser.close()}

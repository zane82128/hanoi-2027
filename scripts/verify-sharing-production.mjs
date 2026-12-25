import assert from 'node:assert/strict'
import {isDeepStrictEqual} from 'node:util'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const projectId='brohonaitrip'
const cliPath=process.argv.find(arg=>arg.startsWith('--firebase-cli='))?.slice(15)
if(!cliPath||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Production verification requires explicit Firebase CLI path and no emulator')
const require=createRequire(import.meta.url)
const auth=require(resolve(cliPath,'auth.js'))
const api=require(resolve(cliPath,'api.js'))
const account=auth.getGlobalDefaultAccount()
if(!account?.tokens?.refresh_token)throw Error('No management session')
const {Firestore}=require('@google-cloud/firestore')
const db=new Firestore({projectId,credentials:{type:'authorized_user',client_id:api.clientId(),client_secret:api.clientSecret(),refresh_token:account.tokens.refresh_token}})
const browser=await chromium.launch({args:['--disable-quic']})
let count=0,publicCount=0
async function navigate(page,url){
  for(let attempt=0;attempt<5;attempt++){
    try{return await page.goto(url,{timeout:25000,waitUntil:'domcontentloaded'})}
    catch(error){if(attempt===4)throw new Error('Production page navigation failed after five attempts',{cause:error});await new Promise(resolve=>setTimeout(resolve,1000))}
  }
}
async function readPublic(path,expected){
  const url='https://firestore.googleapis.com/v1/projects/'+projectId+'/databases/(default)/documents/'+path
  for(let attempt=0;attempt<4;attempt++){
    try{
      const response=await fetch(url,{signal:AbortSignal.timeout(15000)})
      assert.equal(response.status,expected,'Unexpected anonymous Firestore status')
      return
    }catch(error){if(attempt===3)throw error;await new Promise(resolve=>setTimeout(resolve,1000))}
  }
}
try{
  for(const ref of await db.collection('trips').listDocuments()){
    const trip=(await ref.get()).data()
    if(!trip)continue
    assert.equal(trip.sharingVersion,2)
    assert.equal(trip.sharing,'private')
    const settings=(await db.collection('tripShareSettings').doc(ref.id).get()).data()
    assert.equal(Object.hasOwn(trip, 'activeViewToken'), false)
    assert.match(settings.editLinkToken,/^[A-Za-z0-9_-]{43}$/)
    assert.notEqual(settings.viewLinkToken,settings.editLinkToken)
    const edit=(await db.collection('tripEditLinks').doc(settings.editLinkToken).get()).data()
    assert.equal(edit.tripId,ref.id)
    assert.equal(edit.ownerUid,trip.owner)
    count++
    const page=await browser.newPage({viewport:{width:390,height:844}})
    try{
      const base='https://zane82128.github.io/hanoi-2027/'
      await readPublic('trips/'+ref.id,403)
      await readPublic('tripShareSettings/'+ref.id,403)
      await readPublic('tripEditLinks/'+settings.editLinkToken,403)
      await navigate(page,base+'#trip/'+ref.id)
      await page.getByRole('heading',{name:'無法開啟旅程'}).waitFor({timeout:45000})
      if(settings.viewLinkToken){
        const view=(await db.collection('tripViewLinks').doc(settings.viewLinkToken).get()).data()
        assert.ok(isDeepStrictEqual(view,{tripId:ref.id,title:trip.title,destination:trip.destination,startDate:trip.startDate,days:trip.days,places:trip.places??[],sourceRevision:trip.revision}),'Projection differs from trip')
        const url=base+'?trip='+ref.id+(settings.viewLinkToken===ref.id?'':'&view='+settings.viewLinkToken)
        await readPublic('tripViewLinks/'+settings.viewLinkToken,200)
        await navigate(page,url)
        await page.getByText('查看模式',{exact:true}).waitFor({timeout:45000})
        assert.equal(await page.locator('.planner-edit').count(),0)
        assert.equal(await page.getByRole('button',{name:'分帳',exact:true}).count(),0)
        await navigate(page,page.url())
        await page.getByText('查看模式',{exact:true}).waitFor({timeout:45000})
        publicCount++
      }
    }finally{await page.close()}
  }
  console.log(JSON.stringify({projectId,verifiedTrips:count,anonymousProjections:publicCount,rootAccessDenied:true,settingsAccessDenied:true,anonymousEditLinkDenied:true,readOnlyReload:true}))
}finally{await browser.close();await db.terminate()}

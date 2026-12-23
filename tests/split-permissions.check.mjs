import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const base='http://127.0.0.1:4187/'
const browser=await chromium.launch()
try{
 const page=await browser.newPage();await page.goto(base)
 const result=await page.evaluate(async base=>{
  const {connection}=await import(base+'src/services/sharedItinerary.ts'),{auth,authModule,firestore,db}=await connection
  if(!auth.emulatorConfig||!auth.app.options.projectId.startsWith('demo-'))throw Error('Demo only')
  const key=crypto.randomUUID(),user=(await authModule.signInWithCredential(auth,authModule.GoogleAuthProvider.credential(JSON.stringify({sub:key,email:key+'@example.com',email_verified:true,name:'Owner'})))).user
  const t=await import(base+'src/features/trips/trips.ts'),s=await import(base+'src/features/split/splitService.ts'),m=await import(base+'src/features/split/splitModels.ts')
  const id=await t.createTrip(user.uid,'Split test'),virtual='virtual_'+crypto.randomUUID(),root=firestore.doc(db,'tripSplit',id),read=async()=> (await firestore.getDoc(root)).data()
  await s.saveLedgerSettings(id,'VND','Asia/Ho_Chi_Minh',m.parseRate('0.001277'))
  await s.syncParticipant(id,user.uid,{kind:'account',name:'Owner',photo:'',archived:false});await s.syncParticipant(id,virtual,{kind:'virtual',name:'Guest',photo:'',archived:false})
  let ledger=await read();const expenseId=crypto.randomUUID(),input={title:'Lunch',amountMinor:100000,currency:'VND',currencyScale:0,rate:m.parseRate('0.001277'),amountTwd:128,localCurrency:'VND',localAmountMinor:100000,category:'餐飲',payerId:user.uid,date:'2027-01-03',dayId:null,itineraryItemId:null,itineraryLabel:null,participantIds:[user.uid,virtual],sharesTwd:[64,64],receiptId:null}
  await s.saveExpense(id,ledger.revision,input,expenseId,null,null);ledger=await read()
  const receipt=await firestore.getDoc(firestore.doc(root,'expenses',expenseId)); if(receipt.data().amountTwd!==128)throw Error('Expense missing')
  let invalid=false;try{await s.saveExpense(id,ledger.revision,{...input,sharesTwd:[1,1]},crypto.randomUUID(),null,null)}catch{invalid=true}
  if(!invalid)throw Error('Bad shares allowed')
  await s.saveExpense(id,ledger.revision,{...input,title:'Edited lunch'},expenseId,1,null);ledger=await read();
  await s.changeExpenseDeletion(id,expenseId,ledger.revision,2);ledger=await read();await s.changeExpenseDeletion(id,expenseId,ledger.revision,3,true);ledger=await read()
  const payId=crypto.randomUUID();await s.markPayment(id,ledger.revision,{fromMemberId:virtual,toMemberId:user.uid,amountTwd:64},payId);ledger=await read();await s.voidPayment(id,ledger.revision,payId)
  const ids=[user.uid,virtual];for(let i=0;i<14;i++){const member='virtual_'+crypto.randomUUID();await s.syncParticipant(id,member,{kind:'virtual',name:'Guest '+i,photo:'',archived:false});ids.push(member)}
  for(const n of Array.from({length:16},(_,i)=>i+1)){ledger=await read();const selected=ids.slice(0,n),large={...input,participantIds:selected,sharesTwd:selected.map((_,i)=>Math.floor(128/n)+(i<128%n?1:0))};const largeId=crypto.randomUUID();await s.saveExpense(id,ledger.revision,large,largeId,null,null);if(n===16){ledger=await read();await s.saveExpense(id,ledger.revision,{...large,title:"Edited max-size"},largeId,1,null)}}ledger=await read()
  let forged=false;try{await firestore.runTransaction(db,async tx=>{const fresh=(await tx.get(root)).data(),expense=firestore.doc(root,'expenses',crypto.randomUUID());tx.set(expense,{...input,sharesTwd:[1,1],createdBy:user.uid,updatedBy:user.uid,createdAt:firestore.serverTimestamp(),updatedAt:firestore.serverTimestamp(),version:1,deletedBy:null,deletedAt:null});tx.update(root,{revision:fresh.revision+1,lastMutation:{kind:'expense',id:expense.id,actor:user.uid},updatedAt:firestore.serverTimestamp()})})}catch{forged=true}if(!forged)throw Error('Forged shares allowed')
  await authModule.signOut(auth);let denied=false;try{await firestore.getDoc(root)}catch{denied=true};return {denied,invalid}
 },base)
 assert.deepEqual(result,{denied:true,invalid:true});console.log('PASS ledger, expenses, integer validation, delete/restore, payment/void, guest denial')
}finally{await browser.close()}

import { connection } from '../../services/sharedItinerary'
import { emptyLedger, integer, validCurrency, validRate, validTimeZone, undoMilliseconds, type Expense, type ExpenseInput, type Ledger, type Participant, type Payment, type Rate, type Receipt, type Transfer } from './splitModels'
import { computeBalances, convertToTwd, suggestTransfers, validateShares } from './splitMath'
import type { DocumentData, DocumentSnapshot } from 'firebase/firestore'
async function client(){const value=await connection;if(!value)throw new Error('UNAVAILABLE');return value}
const data=(snapshot:DocumentSnapshot<DocumentData>)=>snapshot.data()
function watch<T>(tripId:string,collection:string|null,loaded:(value:T)=>void,failed:()=>void,parse:(value:unknown)=>T){
  let active=true,off:(()=>void)|undefined
  void client().then(({firestore,db})=>{
    if(!active)return
    const options={includeMetadataChanges:true}
    if(collection){off=firestore.onSnapshot(firestore.collection(db,'tripSplit',tripId,collection),options,snapshot=>{if(!snapshot.metadata.fromCache&&!snapshot.metadata.hasPendingWrites)try{loaded(parse(snapshot.docs.map(doc=>({...doc.data(),id:doc.id}))))}catch{failed()}},failed)}
    else off=firestore.onSnapshot(firestore.doc(db,'tripSplit',tripId),options,snapshot=>{if(!snapshot.metadata.fromCache&&!snapshot.metadata.hasPendingWrites)try{loaded(parse(snapshot.data()))}catch{failed()}},failed)
  }).catch(failed)
  return ()=>{active=false;off?.()}
}
export const watchLedger=(id:string,loaded:(ledger:Ledger|null)=>void,failed:()=>void)=>watch(id,null,loaded,failed,value=>value?value as Ledger:null)
export const watchExpenses=(id:string,loaded:(items:Expense[])=>void,failed:()=>void)=>watch(id,'expenses',loaded,failed,value=>value as Expense[])
export const watchPayments=(id:string,loaded:(items:Payment[])=>void,failed:()=>void)=>watch(id,'payments',loaded,failed,value=>value as Payment[])

export async function saveLedgerSettings(tripId:string,currency:string,timeZone:string,rate:Rate|null){
  if(!validCurrency(currency)||!validTimeZone(timeZone)||rate&&!validRate(rate))throw new Error('INVALID_SETTINGS')
  const {firestore,db,auth}=await client(),actor=auth.currentUser?.uid
  if(!actor)throw new Error('SIGN_IN')
  const ref=firestore.doc(db,'tripSplit',tripId)
  await firestore.runTransaction(db,async tx=>{const snapshot=await tx.get(ref),old=(data(snapshot) as Ledger|undefined)??emptyLedger();tx.set(ref,{...old,currency,timeZone,rate,revision:old.revision+1,lastMutation:{kind:'settings',id:'',actor},updatedAt:firestore.serverTimestamp()})})
}
export async function syncParticipant(tripId:string,id:string,participant:Participant){
  const {firestore,db,auth}=await client(),actor=auth.currentUser?.uid
  if(!actor)throw new Error('SIGN_IN')
  const ref=firestore.doc(db,'tripSplit',tripId)
  await firestore.runTransaction(db,async tx=>{
    const old=data(await tx.get(ref)) as Ledger|undefined;if(!old)throw new Error('SETTINGS_REQUIRED')
    if(JSON.stringify(old.participants[id])===JSON.stringify(participant))return
    tx.update(ref,{participants:{...old.participants,[id]:participant},revision:old.revision+1,lastMutation:{kind:'participant',id,actor},updatedAt:firestore.serverTimestamp()})
  })
}
function verifyInput(input:ExpenseInput,ledger:Ledger){
  if(!input.title.trim()||input.title.length>160||!validCurrency(input.currency)||!validRate(input.rate)||!validateShares(input.amountTwd,input.participantIds,input.sharesTwd)||convertToTwd(input.amountMinor,input.rate,input.currencyScale)!==input.amountTwd||!ledger.participants[input.payerId]||input.participantIds.some(id=>!ledger.participants[id]))throw new Error('INVALID_EXPENSE')
}
export async function saveExpense(tripId:string,expected:number,input:ExpenseInput,id:string,oldVersion:number|null,receipt:Receipt|null){
  const {firestore,db,auth}=await client(),actor=auth.currentUser?.uid;if(!actor)throw new Error('SIGN_IN')
  const root=firestore.doc(db,'tripSplit',tripId),ref=firestore.doc(root,'expenses',id)
  await firestore.runTransaction(db,async tx=>{
    const ledger=data(await tx.get(root)) as Ledger|undefined,old=data(await tx.get(ref)) as Expense|undefined
    if(!ledger||ledger.revision!==expected||oldVersion!==(old?.version??null)||old?.deletedAt)throw new Error('LEDGER_CHANGED')
    verifyInput(input,ledger)
    if(receipt&&(!input.receiptId||receipt.sizeBytes>250*1024))throw new Error('INVALID_RECEIPT')
    tx.set(ref,{...input,title:input.title.trim(),createdBy:old?.createdBy??actor,createdAt:old?.createdAt??firestore.serverTimestamp(),updatedBy:actor,updatedAt:firestore.serverTimestamp(),version:(old?.version??0)+1,deletedAt:null,deletedBy:null})
    if(receipt&&input.receiptId)tx.set(firestore.doc(root,'receipts',input.receiptId),{...receipt,expenseId:id,createdBy:actor,createdAt:firestore.serverTimestamp()})
    tx.update(root,{revision:expected+1,lastMutation:{kind:'expense',id,actor},updatedAt:firestore.serverTimestamp()})
  })
}
export async function changeExpenseDeletion(tripId:string,id:string,expected:number,version:number,restore=false){
  const {firestore,db,auth}=await client(),actor=auth.currentUser?.uid;if(!actor)throw new Error('SIGN_IN')
  const root=firestore.doc(db,'tripSplit',tripId),ref=firestore.doc(root,'expenses',id)
  await firestore.runTransaction(db,async tx=>{
    const ledger=data(await tx.get(root)) as Ledger|undefined,old=data(await tx.get(ref)) as Expense|undefined
    if(!ledger||ledger.revision!==expected||!old||old.version!==version||Boolean(old.deletedAt)!==restore)throw new Error('LEDGER_CHANGED')
    if(restore&&(!old.deletedAt||Date.now()-old.deletedAt.toMillis()>undoMilliseconds))throw new Error('UNDO_EXPIRED')
    tx.update(ref,{deletedAt:restore?null:firestore.serverTimestamp(),deletedBy:restore?null:actor,updatedAt:firestore.serverTimestamp(),updatedBy:actor,version:old.version+1})
    tx.update(root,{revision:expected+1,lastMutation:{kind:restore?'restore':'delete',id,actor},updatedAt:firestore.serverTimestamp()})
  })
}
export async function markPayment(tripId:string,expected:number,transfer:Transfer,id:string){
  const {firestore,db,auth}=await client(),actor=auth.currentUser?.uid;if(!actor)throw new Error('SIGN_IN')
  if(!integer(transfer.amountTwd,1)||transfer.fromMemberId===transfer.toMemberId)throw new Error('INVALID_PAYMENT')
  const root=firestore.doc(db,'tripSplit',tripId),ref=firestore.doc(root,'payments',id)
  if((await firestore.getDocFromServer(ref)).exists())return
  const ledgerBefore=data(await firestore.getDocFromServer(root)) as Ledger|undefined
  if(!ledgerBefore||ledgerBefore.revision!==expected)throw new Error('LEDGER_CHANGED')
  const [expenseSnapshot,paymentSnapshot]=await Promise.all([firestore.getDocsFromServer(firestore.collection(root,'expenses')),firestore.getDocsFromServer(firestore.collection(root,'payments'))])
  const latest=data(await firestore.getDocFromServer(root)) as Ledger|undefined
  if(!latest||latest.revision!==expected)throw new Error('LEDGER_CHANGED')
  const currentTransfers=suggestTransfers(computeBalances(expenseSnapshot.docs.map(doc=>({...doc.data(),id:doc.id}) as Expense),paymentSnapshot.docs.map(doc=>({...doc.data(),id:doc.id}) as Payment),Object.keys(latest.participants))).transfers
  if(!currentTransfers.some(item=>item.fromMemberId===transfer.fromMemberId&&item.toMemberId===transfer.toMemberId&&item.amountTwd===transfer.amountTwd))throw new Error('LEDGER_CHANGED')
  await firestore.runTransaction(db,async tx=>{
    const ledger=data(await tx.get(root)) as Ledger|undefined,prior=await tx.get(ref)
    if(prior.exists())return
    if(!ledger||ledger.revision!==expected||!ledger.participants[transfer.fromMemberId]||!ledger.participants[transfer.toMemberId])throw new Error('LEDGER_CHANGED')
    tx.set(ref,{...transfer,createdBy:actor,basisRevision:expected,paidAt:firestore.serverTimestamp(),voidedAt:null,voidedBy:null})
    tx.update(root,{revision:expected+1,lastMutation:{kind:'payment',id,actor},updatedAt:firestore.serverTimestamp()})
  })
}
export async function voidPayment(tripId:string,expected:number,id:string){
  const {firestore,db,auth}=await client(),actor=auth.currentUser?.uid;if(!actor)throw new Error('SIGN_IN')
  const root=firestore.doc(db,'tripSplit',tripId),ref=firestore.doc(root,'payments',id)
  await firestore.runTransaction(db,async tx=>{
    const ledger=data(await tx.get(root)) as Ledger|undefined,old=data(await tx.get(ref)) as Payment|undefined
    if(!ledger||ledger.revision!==expected||!old||old.voidedAt)throw new Error('LEDGER_CHANGED')
    tx.update(ref,{voidedAt:firestore.serverTimestamp(),voidedBy:actor})
    tx.update(root,{revision:expected+1,lastMutation:{kind:'voidPayment',id,actor},updatedAt:firestore.serverTimestamp()})
  })
}
export async function getReceipt(tripId:string,id:string){const {firestore,db}=await client();const value=(await firestore.getDoc(firestore.doc(db,'tripSplit',tripId,'receipts',id))).data();if(!value)throw new Error('NOT_FOUND');return value as Receipt}

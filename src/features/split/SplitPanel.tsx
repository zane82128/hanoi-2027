import { confirmAction } from '../../shared/confirmAction'
import { useEffect, useMemo, useState } from 'react'
import { Plus, ReceiptText } from 'lucide-react'
import type { Editor } from '../../services/sharedItinerary'
import { tripDate, type Trip } from '../trips/tripModels'
import { watchCompanions, type TripMember, type TripNicknames } from '../trips/tripCompanions'
import { transitionView } from '../../shared/motion'
import { computeBalances, suggestTransfers } from './splitMath'
import { type Expense, type Ledger, type Participant, type Payment, type Transfer } from './splitModels'
import { changeExpenseDeletion, markPayment, voidPayment, syncParticipant, watchExpenses, watchLedger, watchPayments } from './splitService'
import SplitSettlement from './SplitSettlement'
import ExpenseHistory from './ExpenseHistory'
import { ExpenseEditor } from './ExpenseEditor'
import { SplitOverview } from './SplitOverview'
import { SplitMembersDialog } from './SplitMembersDialog'
import './split.css'
export default function SplitPanel({trip,account,canEdit,nicknames,dayIndex}: {trip:Trip;account:Editor;canEdit:boolean;nicknames:TripNicknames;dayIndex:number}){
  const [ledger,setLedger]=useState<Ledger|null|undefined>(undefined),[expenses,setExpenses]=useState<Expense[]|null>(null),[payments,setPayments]=useState<Payment[]|null>(null)
  const [editor,setEditor]=useState<Expense|true|null>(null),[notice,setNotice]=useState('')
  const [tab,setTab]=useState<'overview'|'history'|'settlement'>('overview'),[focusId,setFocusId]=useState<string|null>(null),[deleteBusy,setDeleteBusy]=useState(false),[undo,setUndo]=useState<{id:string;version:number}|null>(null)
  const [companions,setCompanions]=useState<TripMember[]|null>(null),[settings,setSettings]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0)
  const [syncError,setSyncError]=useState('')
  useEffect(()=>{const fail=()=>setError('無法讀取分帳，請確認網路或旅伴權限。');const stops=[watchLedger(trip.id,setLedger,fail),watchExpenses(trip.id,setExpenses,fail),watchPayments(trip.id,setPayments,fail),watchCompanions(trip.id,setCompanions,fail)];return ()=>stops.forEach(stop=>stop())},[trip.id,retry])
  const currentMembers=useMemo(()=>{
    const owner:Participant={kind:'account',name:trip.owner===account.uid?account.displayName||account.email:'旅程建立者',photo:trip.owner===account.uid?account.photoURL||'':'',archived:false}
    return Object.fromEntries([[trip.owner,owner],...(companions??[]).map(person=>[person.uid,{kind:'account',name:person.name,photo:person.photo,archived:false} as Participant])]) as Record<string,Participant>
  },[trip.owner,account,companions])
  const members=useMemo(()=>{
    const result:Record<string,Participant>={...ledger?.participants}
    for(const [id,member] of Object.entries(result))if(member.kind==='account'&&companions&&!currentMembers[id])result[id]={...member,archived:true}
    for(const [id,member] of Object.entries(currentMembers))result[id]=id===trip.owner&&trip.owner!==account.uid&&result[id]?{...result[id],archived:false}:member
    for (const [id, member] of Object.entries(result)) {
      const nickname = nicknames.get(id)
      if (member.kind === 'account' && nickname) result[id] = { ...member, name: nickname }
    }
    return result
  },[ledger,currentMembers,companions,trip.owner,account.uid,nicknames])
  useEffect(()=>{
    if(!ledger||!companions||!canEdit)return
    const missing=Object.entries(currentMembers).filter(([id,member])=>!ledger.participants[id]||(id===account.uid&&id===trip.owner&&(ledger.participants[id].name!==member.name||ledger.participants[id].photo!==member.photo)))
    if(!missing.length){setSyncError('');return}
    let active=true
    let timer: number | undefined
    async function sync(attempt: number) {
      try {
        for (const [id,member] of missing) {
          if (!active) return
          await syncParticipant(trip.id,id,member)
        }
        if (active) setSyncError('')
      } catch (cause) {
        if (!active) return
        const code = typeof cause === 'object' && cause && 'code' in cause ? String(cause.code) : ''
        if (attempt < 3 && ['unavailable','aborted','deadline-exceeded'].includes(code)) {
          timer = window.setTimeout(() => void sync(attempt + 1), 500 * 2 ** attempt)
        } else {
          setSyncError(code ? `無法同步分帳成員（${code}）。` : '無法同步分帳成員。')
        }
      }
    }
    void sync(0)
    return ()=>{active=false;window.clearTimeout(timer)}
  },[ledger,companions,canEdit,currentMembers,trip.id,trip.owner,account.uid,retry])
  const activeExpenses=(expenses??[]).filter(expense=>!expense.deletedAt).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt?.toMillis()??0)-(a.createdAt?.toMillis()??0))
  const balances=computeBalances(activeExpenses,payments??[],Object.keys(members))
  const settlement=suggestTransfers(balances)
  useEffect(()=>{if(!undo)return;const timer=window.setTimeout(()=>setUndo(null),7000);return()=>window.clearTimeout(timer)},[undo])
  function go(next:'overview'|'history'|'settlement',id:string|null=null){setFocusId(id);if(tab===next)return;transitionView(()=>setTab(next),undefined,'content',()=>window.scrollTo({top:0,behavior:'instant'}))}
  async function removeExpense(expense:Expense){
    if(!ledger||deleteBusy)return
    setDeleteBusy(true);setError('')
    try{await changeExpenseDeletion(trip.id,expense.id,ledger.revision,expense.version);setUndo({id:expense.id,version:expense.version+1});setNotice('已刪除支出。')}catch{setError('刪除未完成，請確認最新資料後再試。')}finally{setDeleteBusy(false)}
  }
  async function restoreExpense(){
    if(!ledger||!undo||deleteBusy)return
    setDeleteBusy(true);setError('')
    try{await changeExpenseDeletion(trip.id,undo.id,ledger.revision,undo.version,true);setUndo(null);setNotice('已復原支出。')}catch{setError('無法復原，可能已超時或帳目已有更新。')}finally{setDeleteBusy(false)}
  }
  async function pay(transfer:Transfer){
    if(!ledger||deleteBusy||!await confirmAction('確認已完成這筆轉帳？', false))return
    setDeleteBusy(true);setError('')
    try{await markPayment(trip.id,ledger.revision,transfer,crypto.randomUUID());setNotice('已記錄付款。')}catch{setError('付款未記錄，帳目可能已有更新，請確認最新結清建議。')}finally{setDeleteBusy(false)}
  }
  async function undoPayment(payment:Payment){
    if(!ledger||deleteBusy||!await confirmAction('撤銷這筆付款標記？'))return
    setDeleteBusy(true);setError('')
    try{await voidPayment(trip.id,ledger.revision,payment.id);setNotice('已撤銷付款標記。')}catch{setError('撤銷未完成，請確認最新帳目。')}finally{setDeleteBusy(false)}
  }
  return <section className="split-panel">
    {error&&<div className="split-error" role="alert">{error}<button type="button" className="map" onClick={()=>{setError('');setRetry(value=>value+1)}}>重試</button></div>}
    {canEdit && syncError && <div className="split-error" role="alert">{syncError}<button type="button" className="map" onClick={()=>{setSyncError('');setRetry(value=>value+1)}}>重試同步</button></div>}
    {ledger && canEdit && !ledger.participants[account.uid] && !syncError && <p role="status">正在準備分帳成員…</p>}
    {ledger&&<div className="split-page-tabs split-segments"><button type="button" aria-pressed={tab==='overview'} onClick={()=>go('overview')}>總覽</button><button type="button" aria-pressed={tab==='history'} onClick={()=>go('history')}>明細</button><button type="button" aria-pressed={tab==='settlement'} onClick={()=>go('settlement')}>結清</button></div>}
    {ledger===undefined||expenses===null||payments===null?<p role="status">正在載入分帳…</p>:ledger?(tab==='settlement'?<SplitSettlement title={trip.title} members={members} transfers={settlement.transfers} exact={settlement.exact} payments={payments} uid={account.uid} canEdit={canEdit} isOwner={trip.owner===account.uid} busy={deleteBusy} onPay={transfer=>void pay(transfer)} onVoid={payment=>void undoPayment(payment)}/>:tab==='history'?<ExpenseHistory trip={trip} expenses={activeExpenses} members={members} uid={account.uid} isOwner={trip.owner===account.uid} canEdit={canEdit} focusId={focusId} onEdit={setEditor} onDelete={expense=>void removeExpense(expense)} deleteBusy={deleteBusy}/>:<SplitOverview ledger={ledger} members={members} expenses={activeExpenses} balances={balances} uid={account.uid} canEdit={canEdit} onSettings={()=>setSettings(true)} onHistory={()=>go('history')} onSettle={()=>go('settlement')} onExpense={id=>go('history',id)}/>):<div className="split-empty-hero"><ReceiptText size={46}/><h2>一起記錄旅程花費</h2><p>{canEdit?'先設定目的地幣別與時區，開始和旅伴分帳。':'等待旅程成員建立分帳。'}</p>{canEdit&&<button className="button" type="button" onClick={()=>setSettings(true)}>開始分帳</button>}</div>}
    {notice&&<div role="status" className={undo?'gesture-toast split-undo':'split-notice'}>{notice}{undo&&<button type="button" disabled={deleteBusy} onClick={()=>void restoreExpense()}>復原</button>}</div>}
    {ledger&&canEdit&&tab!=='settlement'&&<button type="button" className={tab === 'overview' ? 'button split-fab' : 'button'} disabled={!ledger.participants[account.uid]} onClick={()=>setEditor(true)}><Plus size={21}/>記一筆</button>}
    {editor&&ledger&&canEdit&&<ExpenseEditor trip={trip} ledger={ledger} members={members} uid={account.uid} expense={editor===true?undefined:editor} defaultDate={tripDate(trip.startDate,dayIndex)} close={()=>setEditor(null)} onSaved={id=>{setNotice('已儲存支出。');go('history',id)}}/>}
    {settings&&canEdit&&<SplitMembersDialog tripId={trip.id} destination={trip.destination} ledger={ledger??null} members={members} isOwner={trip.owner===account.uid} close={()=>setSettings(false)}/>}
  </section>
}

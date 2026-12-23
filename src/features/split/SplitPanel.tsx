import { useEffect, useMemo, useState } from 'react'
import { Plus, ReceiptText } from 'lucide-react'
import type { Editor } from '../../services/sharedItinerary'
import type { Trip } from '../trips/tripModels'
import { watchCompanions, type TripMember } from '../trips/tripCompanions'
import { computeBalances } from './splitMath'
import { type Expense, type Ledger, type Participant, type Payment } from './splitModels'
import { syncParticipant, watchExpenses, watchLedger, watchPayments } from './splitService'
import { ExpenseEditor } from './ExpenseEditor'
import { SplitOverview } from './SplitOverview'
import { SplitMembersDialog } from './SplitMembersDialog'
import './split.css'
export default function SplitPanel({trip,account,canEdit}: {trip:Trip;account:Editor;canEdit:boolean}){
  const [ledger,setLedger]=useState<Ledger|null|undefined>(undefined),[expenses,setExpenses]=useState<Expense[]|null>(null),[payments,setPayments]=useState<Payment[]|null>(null)
  const [editor,setEditor]=useState(false),[notice,setNotice]=useState('')
  const [companions,setCompanions]=useState<TripMember[]|null>(null),[settings,setSettings]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0)
  useEffect(()=>{const fail=()=>setError('無法讀取分帳，請確認網路或旅伴權限。');const stops=[watchLedger(trip.id,setLedger,fail),watchExpenses(trip.id,setExpenses,fail),watchPayments(trip.id,setPayments,fail),watchCompanions(trip.id,setCompanions,fail)];return ()=>stops.forEach(stop=>stop())},[trip.id,retry])
  const currentMembers=useMemo(()=>{
    const owner:Participant={kind:'account',name:trip.owner===account.uid?account.displayName||account.email:'旅程建立者',photo:trip.owner===account.uid?account.photoURL||'':'',archived:false}
    return Object.fromEntries([[trip.owner,owner],...(companions??[]).map(person=>[person.uid,{kind:'account',name:person.name,photo:person.photo,archived:false} as Participant])]) as Record<string,Participant>
  },[trip.owner,account,companions])
  const members=useMemo(()=>{
    const result:Record<string,Participant>={...ledger?.participants}
    for(const [id,member] of Object.entries(result))if(member.kind==='account'&&companions&&!currentMembers[id])result[id]={...member,archived:true}
    for(const [id,member] of Object.entries(currentMembers))result[id]=id===trip.owner&&trip.owner!==account.uid&&result[id]?{...result[id],archived:false}:member
    return result
  },[ledger,currentMembers,companions,trip.owner,account.uid])
  useEffect(()=>{
    if(!ledger||!companions||!canEdit)return
    const missing=Object.entries(currentMembers).filter(([id])=>!ledger.participants[id])
    if(!missing.length)return
    let active=true
    void (async()=>{try{for(const [id,member] of missing){if(!active)return;await syncParticipant(trip.id,id,member)}}catch{if(active)setError('無法同步分帳成員，請重試。')}})()
    return ()=>{active=false}
  },[ledger,companions,canEdit,currentMembers,trip.id])
  const activeExpenses=(expenses??[]).filter(expense=>!expense.deletedAt).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt?.toMillis()??0)-(a.createdAt?.toMillis()??0))
  const balances=computeBalances(activeExpenses,payments??[],Object.keys(members))
  return <section className="split-panel">
    {error&&<div className="split-error" role="alert">{error}<button type="button" className="map" onClick={()=>{setError('');setRetry(value=>value+1)}}>重試</button></div>}
    {ledger===undefined||expenses===null||payments===null?<p role="status">正在載入分帳…</p>:ledger?<SplitOverview ledger={ledger} members={members} expenses={activeExpenses} balances={balances} uid={account.uid} canEdit={canEdit} onSettings={()=>setSettings(true)}/>:<div className="split-empty-hero"><ReceiptText size={46}/><h2>一起記錄旅程花費</h2><p>{canEdit?'先設定目的地幣別與時區，開始和旅伴分帳。':'等待旅程成員建立分帳。'}</p>{canEdit&&<button className="button" type="button" onClick={()=>setSettings(true)}>開始分帳</button>}</div>}
    {notice&&<p role="status" className="split-notice">{notice}</p>}
    {ledger&&canEdit&&<button type="button" className="button split-fab" disabled={!ledger.participants[account.uid]} onClick={()=>setEditor(true)}><Plus size={21}/>記一筆</button>}
    {editor&&ledger&&canEdit&&<ExpenseEditor trip={trip} ledger={ledger} members={members} uid={account.uid} close={()=>setEditor(false)} onSaved={()=>setNotice('已儲存支出。')}/>}
    {settings&&canEdit&&<SplitMembersDialog tripId={trip.id} destination={trip.destination} ledger={ledger??null} members={members} isOwner={trip.owner===account.uid} close={()=>setSettings(false)}/>}
  </section>
}

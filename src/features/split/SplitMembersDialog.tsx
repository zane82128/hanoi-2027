import { useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { closeDialog } from '../../shared/motion'
import { currencyScale, parseRate, rateText, validCurrency, validTimeZone, type Ledger, type Participant } from './splitModels'
import { saveLedgerSettings, syncParticipant } from './splitService'
import { MemberAvatar } from './splitShared'
export function suggestedSettings(destination:string){
  if(/越南|河內|Hanoi|Vietnam|下龍灣/i.test(destination))return {currency:'VND',timeZone:'Asia/Ho_Chi_Minh'}
  if(/日本|東京|大阪|Japan|Tokyo/i.test(destination))return {currency:'JPY',timeZone:'Asia/Tokyo'}
  if(/台灣|臺灣|台北|Taiwan|Taipei/i.test(destination))return {currency:'TWD',timeZone:'Asia/Taipei'}
  return {currency:'TWD',timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}
}
export function SplitMembersDialog({tripId,destination,ledger,members,isOwner,close}: {tripId:string;destination:string;ledger:Ledger|null;members:Record<string,Participant>;isOwner:boolean;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null),suggested=suggestedSettings(destination)
  const [currency,setCurrency]=useState(ledger?.currency||suggested.currency),[zone,setZone]=useState(ledger?.timeZone||suggested.timeZone),[rate,setRate]=useState(ledger?.rate?rateText(ledger.rate):'')
  const [name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
  useEffect(()=>{dialog.current?.showModal()},[])
  const currencies=Intl.supportedValuesOf('currency'),zones=Intl.supportedValuesOf('timeZone')
  async function save(){
    const nextRate=rate.trim()?parseRate(rate):null
    if(!validCurrency(currency)||!validTimeZone(zone)||(rate.trim()&&!nextRate)){setError('請選擇有效的幣別、時區和正數匯率。');return}
    setBusy(true);setError('')
    try{await saveLedgerSettings(tripId,currency,zone,currency==='TWD'?null:nextRate);closeDialog(dialog.current)}catch{setError('無法儲存設定，請再試一次。')}finally{setBusy(false)}
  }
  async function add(){
    if(!name.trim()||!ledger)return
    setBusy(true);setError('')
    try{await syncParticipant(tripId,'virtual_'+crypto.randomUUID(),{kind:'virtual',name:name.trim(),photo:'',archived:false});setName('')}catch{setError('無法新增虛擬成員。')}finally{setBusy(false)}
  }
  return <dialog ref={dialog} className="trip-edit-dialog motion-dialog floating-editor split-dialog" aria-label="分帳設定與成員" onClose={close} onCancel={event=>{event.preventDefault();closeDialog(dialog.current)}} onClick={event=>{if(event.target===event.currentTarget)closeDialog(dialog.current)}}><div className="split-dialog-content"><header><h2>分帳設定</h2><button type="button" className="split-icon" aria-label="關閉設定" onClick={()=>closeDialog(dialog.current)}><X size={22}/></button></header><div className="split-form-fields"><label>目的地幣別<select value={currency} onChange={event=>{setCurrency(event.target.value);setRate('')}}>{currencies.map(code=><option key={code} value={code}>{code} · {currencyScale(code)} 位小數</option>)}</select></label><label>目的地時區<input list="split-timezones" value={zone} onChange={event=>setZone(event.target.value)}/><datalist id="split-timezones">{zones.map(item=><option key={item} value={item}/>)}</datalist></label>{currency!=='TWD'&&<label>1 {currency} 等於 NT$（選填）<input inputMode="decimal" value={rate} placeholder="可於記帳時查詢或輸入" onChange={event=>setRate(event.target.value)}/></label>}</div><button className="button" type="button" disabled={busy} onClick={()=>void save()}>儲存設定</button>{ledger&&<><h3>旅伴與虛擬成員</h3><div>{Object.entries(members).map(([id,member])=><div className="split-member-balance" key={id}><MemberAvatar member={member}/><span className="split-member-info">{member.name}<small>{member.kind==='virtual'?'虛擬成員':'帳號成員'}{member.archived?' · 已封存':''}</small></span>{isOwner&&member.kind==='virtual'&&<button className="map" type="button" disabled={busy} onClick={()=>void syncParticipant(tripId,id,{...member,archived:!member.archived}).catch(()=>setError('無法更新成員。'))}>{member.archived?'恢復':'封存'}</button>}</div>)}</div><label>新增沒有帳號的同行者<div className="split-inline"><input value={name} maxLength={50} onChange={event=>setName(event.target.value)} placeholder="旅伴姓名"/><button className="button" type="button" aria-label="新增虛擬成員" disabled={busy||!name.trim()} onClick={()=>void add()}><Plus size={20}/></button></div></label></>}{error&&<p role="alert" className="split-error">{error}</p>}</div></dialog>
}

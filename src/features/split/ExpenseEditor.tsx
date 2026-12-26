import { confirmAction } from '../../shared/confirmAction'
import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Camera, Check, ChevronRight, Clock3, X } from 'lucide-react'
import type { Trip } from '../trips/tripModels'
import { closeDialog } from '../../shared/motion'
import { categories, currencyScale, formatMoney, maxParticipants, parseAmount, parseRate, rateText, twdRate, type Expense, type ExpenseCategory, type ExpenseInput, type Ledger, type Participant, type Rate, type Receipt } from './splitModels'
import { convertFromTwd, convertToTwd, equalShares, validateShares } from './splitMath'
import { findCurrentItinerary, getItineraryOptions, itineraryLabel, itineraryTitle, localDateTime, type ItineraryOption } from './splitItinerary'
import { fetchRate } from './splitRates'
import { compressReceipt, receiptSource } from './splitReceipt'
import { getReceipt, saveExpense } from './splitService'
import { MemberAvatar } from './splitShared'
const addons=['冰淇淋','門票','小費','飲料']
const amountText=(minor:number,scale:number)=>String(minor/10**scale)
function safeConvert(amount:number|null,rate:Rate|null,scale:number){if(!amount||!rate)return null;try{return convertToTwd(amount,rate,scale)}catch{return null}}
export function ExpenseEditor({trip,ledger,members,uid,expense,defaultDate,close,onSaved}: {trip:Trip;ledger:Ledger;members:Record<string,Participant>;uid:string;expense?:Expense;defaultDate:string;close:()=>void;onSaved:(id:string)=>void}){
  const dialog=useRef<HTMLDialogElement>(null),id=useRef(expense?.id??crypto.randomUUID()),anchor=useRef<{currency:string;text:string}|null>(null)
  const [localCurrency]=useState(expense?.localCurrency??ledger.currency)
  const [localRate,setLocalRate]=useState<Rate|null>(expense&&expense.currency===localCurrency?expense.rate:ledger.currency===localCurrency?ledger.rate:null)
  const [rateChanged,setRateChanged]=useState(false)
  const [rateInput,setRateInput]=useState(localRate?rateText(localRate):'')
  const rateRequest=useRef<AbortController|null>(null)
  const [currency,setCurrency]=useState(expense?.currency??localCurrency)
  const [amount,setAmount]=useState(expense?amountText(expense.amountMinor,expense.currencyScale):'')
  const [selected,setSelected]=useState<ItineraryOption|null>(()=>{
    if (expense) return getItineraryOptions(trip).find(item=>item.id===expense.itineraryItemId)??null
    const current = findCurrentItinerary(trip,new Date(),ledger.timeZone)
    return !defaultDate || current?.date === defaultDate ? current : null
  })
  const [base,setBase]=useState(expense?selected?.title??'':selected?.title??''),[title,setTitle]=useState(expense?.title??selected?.title??'')
  const [source,setSource]=useState<'auto'|'picked'|'manual'|'modified'>(expense?'modified':selected?'auto':'manual')
  const [category,setCategory]=useState<ExpenseCategory>(expense?.category??selected?.category??'其他')
  const [date,setDate]=useState(expense?.date??(defaultDate||selected?.date||localDateTime(new Date(),ledger.timeZone)?.date||new Date().toISOString().slice(0,10)))
  const [link,setLink]=useState({dayId:expense?.dayId??selected?.dayId??null,itemId:expense?.itineraryItemId??selected?.id??null,label:expense?.itineraryLabel??(selected?itineraryLabel(selected):null)})
  const [payer,setPayer]=useState(expense?.payerId??uid)
  const [participants,setParticipants]=useState<string[]>(()=>expense?.participantIds??Object.keys(members).filter(key=>!members[key].archived&&ledger.participants[key]).slice(0,maxParticipants))
  const [mode,setMode]=useState<'equal'|'custom'>(expense?'custom':'equal'),[custom,setCustom]=useState<Record<string,string>>(()=>Object.fromEntries(expense?.participantIds.map((key,index)=>[key,String(expense.sharesTwd[index])])??[]))
  const [picker,setPicker]=useState(false),[receipt,setReceipt]=useState<Receipt|null>(null),[receiptId,setReceiptId]=useState<string|null>(expense?.receiptId??null),[newReceipt,setNewReceipt]=useState(false)
  const [busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[error,setError]=useState(''),[rateError,setRateError]=useState(''),[rateBusy,setRateBusy]=useState(false),[rateAttempt,setRateAttempt]=useState(0)
  const scale=currencyScale(currency),minor=parseAmount(amount,scale),rate=currency==='TWD'?twdRate():localRate,total=safeConvert(minor,rate,scale)
  const equal=participants.length&&total!==null?equalShares(total,participants):participants.map(()=>0)
  const shares=mode==='equal'?equal:participants.map(key=>/^\d+$/.test(custom[key]??'')?Number(custom[key]):0)
  const customSum=shares.reduce((sum,value)=>sum+value,0),difference=(total??0)-customSum
  const available=Object.entries(members).filter(([key,member])=>ledger.participants[key]&&(!member.archived||participants.includes(key)||payer===key))
  const singleMember = available.length === 1 && participants.length === 1 && available[0][0] === payer && payer === participants[0]
  const current=findCurrentItinerary(trip,new Date(),ledger.timeZone)
  useEffect(()=>{dialog.current?.showModal()},[])
  useEffect(()=>{if(!expense?.receiptId)return;let active=true;void getReceipt(trip.id,expense.receiptId).then(value=>{if(active)setReceipt(value)}).catch(()=>{});return()=>{active=false}},[expense?.receiptId,trip.id])
  useEffect(()=>{
    if(localCurrency==='TWD'||localRate&&rateAttempt===0)return
    const controller=new AbortController();rateRequest.current=controller;let active=true
    setRateBusy(true);setRateError('');const timeout=window.setTimeout(()=>controller.abort(),8000)
    void fetchRate(localCurrency,controller.signal).then(value=>{if(active&&!controller.signal.aborted){setLocalRate(value);setRateInput(rateText(value))}}).catch(()=>{if(active&&rateRequest.current===controller)setRateError('無法取得匯率，請手動輸入。')}).finally(()=>{window.clearTimeout(timeout);if(active)setRateBusy(false)})
    return()=>{active=false;window.clearTimeout(timeout);controller.abort()}
    // Only an explicit refresh or the initial missing quote starts a new request.
  },[localCurrency,rateAttempt])
  async function quit(){if(!busy&&(!dirty||await confirmAction('放棄這筆未儲存的支出？')))closeDialog(dialog.current)}
  function apply(item:ItineraryOption){const next=itineraryTitle(title,base,item.title);setSelected(item);setTitle(next);setBase(item.title);setCategory(item.category);setDate(item.date||date);setLink({dayId:item.dayId,itemId:item.id,label:itineraryLabel(item)});setSource(next===item.title?'picked':'modified');setDirty(true);setPicker(false)}
  function toggleCurrency(next:string){
    if(next===currency)return
    if(!anchor.current)anchor.current={currency,text:amount}
    let converted=''
    try{if(anchor.current.currency===next)converted=anchor.current.text;else if(total!==null&&next==='TWD')converted=String(total);else if(total!==null&&localRate)converted=amountText(convertFromTwd(total,localRate,currencyScale(next)),currencyScale(next))}catch{/* invalid amount remains blank */}
    setCurrency(next);setAmount(converted);setDirty(true)
  }
  function toggleMember(key:string){if(participants.includes(key)){if(participants.length===1){setError('至少選擇一位分帳對象。');return}setParticipants(participants.filter(id=>id!==key))}else if(participants.length<maxParticipants)setParticipants([...participants,key]);else setError('單筆最多 16 位分帳對象。');setDirty(true)}
  async function attach(file:File){setBusy(true);setError('');try{const value=await compressReceipt(file);setReceipt(value);setReceiptId(crypto.randomUUID());setNewReceipt(true);setDirty(true)}catch{setError('無法讀取或壓縮收據，請選擇清楚的 JPEG、PNG 或 WebP 圖片。')}finally{setBusy(false)}}
  async function submit(){
    setError('')
    if(!minor||total===null||total<=0||!rate){setError('請輸入大於 0 的金額及有效匯率。');return}
    if(!title.trim()||!date||!ledger.participants[payer]){setError('請填寫名稱、日期及付款人。');return}
    if(!validateShares(total,participants,shares)){setError(`自訂分攤與總金額不符${difference>0?`，還差 ${formatMoney(difference)}`:difference<0?`，超出 ${formatMoney(-difference)}`:''}。`);return}
    let localAmount:number|null=null
    try{localAmount=expense&&expense.currency===currency&&expense.amountMinor===minor&&!rateChanged?expense.localAmountMinor:currency===localCurrency?minor:localRate?convertFromTwd(total,localRate,currencyScale(localCurrency)):null}catch{/* optional conversion */}
    const input:ExpenseInput={title:title.trim(),amountMinor:minor,currency,currencyScale:scale,rate,amountTwd:total,localCurrency,localAmountMinor:localAmount,category,payerId:payer,date,dayId:link.dayId,itineraryItemId:link.itemId,itineraryLabel:link.label,participantIds:participants,sharesTwd:shares,receiptId}
    setBusy(true)
    try{await saveExpense(trip.id,ledger.revision,input,id.current,expense?.version??null,newReceipt?receipt:null);setDirty(false);onSaved(id.current);closeDialog(dialog.current)}catch(cause){setError(cause instanceof Error&&cause.message==='LEDGER_CHANGED'?'帳目已有更新，請確認後重新儲存。':'儲存未完成，請確認資料或網路後再試。')}finally{setBusy(false)}
  }
  return <dialog ref={dialog} className="trip-edit-dialog motion-dialog floating-editor split-dialog expense-dialog" aria-label={expense?'編輯支出':'記一筆'} onClose={close} onCancel={event=>{event.preventDefault();if(picker)setPicker(false);else quit()}} onClick={event=>{if(event.target===event.currentTarget)quit()}}>
    <div className="split-dialog-content"><header><h2>{picker?'選行程':expense?'編輯支出':'記一筆'}</h2><button type="button" className="split-icon" aria-label={picker?'返回記帳':'關閉記帳'} onClick={()=>picker?setPicker(false):quit()}><X size={22}/></button></header>
    {picker?<div className="split-itinerary-picker">{trip.days.map((day,index)=><section key={day.id}><h3>Day {index+1} · {day.title}</h3>{getItineraryOptions(trip).filter(item=>item.dayId===day.id).map(item=><button key={item.id} type="button" className="split-itinerary-option" onClick={()=>apply(item)}><small>{item.time||'未定時間'}</small><strong>{item.title}</strong>{current?.id===item.id&&<span>現在</span>}<ChevronRight size={15}/></button>)}</section>)}</div>:<>
      <div className="split-editor-scroll"><div className="split-amount-box"><div className="split-segments">{[...new Set([localCurrency,'TWD'])].map(code=><button key={code} type="button" aria-pressed={currency===code} onClick={()=>toggleCurrency(code)}>{code}</button>)}</div><label>金額<input aria-label="金額" inputMode={scale?'decimal':'numeric'} value={amount} placeholder="0" onChange={event=>{anchor.current=null;setAmount(event.target.value);setDirty(true)}}/></label><span className="split-conversion">{total!==null?`約 ${formatMoney(total)}`:'輸入金額'}</span>{localCurrency!=='TWD'&&<details><summary>匯率{localRate ? ' · '+rateText(localRate) : ''}</summary><div className="split-rate-row"><label>1 {localCurrency} ≈ NT$<input aria-label="匯率" inputMode="decimal" value={rateInput} onChange={event=>{rateRequest.current?.abort();rateRequest.current=null;setRateChanged(true);setRateInput(event.target.value);setLocalRate(parseRate(event.target.value));setDirty(true);anchor.current=null}}/></label><button type="button" className="map" disabled={rateBusy} onClick={()=>{setRateChanged(true);setRateAttempt(value=>value+1)}}>{rateBusy?'查詢中':'更新匯率'}</button>{localRate?.source==='ExchangeRate-API'&&<a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className="split-rate-credit">Rates by ExchangeRate-API · {new Date(localRate.quotedAt).toLocaleDateString('zh-TW')}</a>}{rateError&&<small>{rateError}</small>}</div></details>}</div>
      <div className="split-form-fields"><label>項目名稱<div className="split-inline"><input aria-label="項目名稱" value={title} maxLength={160} onChange={event=>{setTitle(event.target.value);setSource(event.target.value?'modified':'manual');setDirty(true)}}/>{title&&<button type="button" className="split-icon" aria-label="清除項目名稱" onClick={()=>{setTitle('');setBase('');setSource('manual');setSelected(null);setLink({dayId:null,itemId:null,label:null});setDirty(true)}}><X size={17}/></button>}<button type="button" className="map" onClick={()=>setPicker(true)}><CalendarDays size={17}/>選行程</button></div></label>{source!=='manual'&&<small className="split-itin-hint"><Clock3 size={15}/>{source==='auto'?'已依現在時間帶入行程':source==='picked'?'已從行程帶入':link.label?'已修改・仍關聯':'已修改'}{link.label&&` · ${link.label}`}</small>}<div className="split-chips">{addons.map(addon=><button type="button" key={addon} onClick={()=>{setTitle(value=>(value?value+'・':'')+addon);setSource('modified');setDirty(true)}}>＋{addon}</button>)}</div>
      <div><p className="split-field-label">分類</p><div className="split-chips">{categories.map(cat=><button key={cat} type="button" aria-pressed={category===cat} onClick={()=>{setCategory(cat);setDirty(true)}}>{cat}</button>)}</div></div>
      {singleMember ? <p className="split-caption">邀請旅伴加入後即可分帳。</p> : <><label>付款人<select value={payer} onChange={event=>{setPayer(event.target.value);setDirty(true)}}>{available.map(([key,person])=><option key={key} value={key}>{person.name}{key===uid?'（我）':''}</option>)}</select></label>
      <div><div className="split-card-heading"><h3>分帳對象</h3><button type="button" className="split-text-button" onClick={()=>{setParticipants(available.filter(([,p])=>!p.archived).slice(0,maxParticipants).map(([key])=>key));setDirty(true)}}>全選</button></div><div className="split-segments"><button type="button" aria-pressed={mode==='equal'} onClick={()=>{setMode('equal');setDirty(true)}}>平均分</button><button type="button" aria-pressed={mode==='custom'} onClick={()=>{setMode('custom');if(!Object.keys(custom).length)setCustom(Object.fromEntries(participants.map((key,i)=>[key,String(equal[i])])));setDirty(true)}}>自訂金額</button></div>{available.map(([key,person])=>{const idx=participants.indexOf(key);return <div className="split-member-balance" key={key}><MemberAvatar member={person}/><span className="split-member-info">{person.name}{key===uid?'（我）':''}</span>{mode==='custom'?<input className="split-custom-input" aria-label={`${person.name} 自訂分攤`} inputMode="numeric" value={custom[key]??''} disabled={idx<0} onChange={event=>{setCustom({...custom,[key]:event.target.value.replace(/\D/g,'').slice(0,10)});setDirty(true)}}/>:<span>{idx>=0&&total!==null?formatMoney(equal[idx]):'—'}</span>}<button type="button" className="split-check" aria-label={`${person.name} 分帳`} aria-pressed={idx>=0} onClick={()=>toggleMember(key)}>{idx>=0&&<Check size={18}/>}</button></div>})}<p role="status" className={mode==='custom'&&difference!==0?'split-error':'split-caption'}>{total===null?'先輸入金額':mode==='equal'?`${formatMoney(total)} 平均分給 ${participants.length} 人`:difference===0?`自訂總和 ${formatMoney(customSum)}，金額相符`:difference>0?`還差 ${formatMoney(difference)}`:`超出 ${formatMoney(-difference)}`}</p>{mode==='custom'&&<button type="button" className="map" onClick={()=>setCustom(Object.fromEntries(participants.map((key,index)=>[key,String(equal[index])])))}>改用平均填入</button>}</div></>}
      <label>日期<input type="date" value={date} onChange={event=>{setDate(event.target.value);setDirty(true)}}/></label>{link.label&&<div className="split-linked"><small>{link.label}</small><button type="button" className="map" onClick={()=>{setLink({dayId:null,itemId:null,label:null});setDirty(true)}}>取消關聯</button></div>}
      <label className="split-receipt"><Camera size={21}/> 附上收據<input aria-label="上傳收據" type="file" accept="image/*" onChange={event=>{const file=event.target.files?.[0];if(file)void attach(file)}}/></label>{receipt&&<img className="split-receipt-preview" src={receiptSource(receipt)} alt="收據預覽"/>}{receiptId&&<button type="button" className="map" onClick={()=>{setReceipt(null);setReceiptId(null);setNewReceipt(false);setDirty(true)}}>移除收據</button>}</div>
      </div>{error&&<p role="alert" className="split-error">{error}</p>}<button className="button split-save" type="button" disabled={busy||rateBusy} onClick={()=>void submit()}>{busy?'處理中…':'儲存支出'}</button>
    </>}
    </div></dialog>
}

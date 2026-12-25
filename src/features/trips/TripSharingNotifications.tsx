import { confirmAction } from '../../shared/confirmAction'
import { useEffect, useRef, useState } from 'react'
import { Bell, UserCircle, X } from 'lucide-react'
import { watchOwnedTrips, type Trip } from './trips'
import { closeDialog } from '../../shared/motion'
import { markNotificationsRead, removeNotifiedMember, watchNotifications, type TripNotification } from './tripNotifications'

export default function TripSharingNotifications({uid}:{uid:string}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [trips,setTrips]=useState<Trip[]|null>(null)
  const [items,setItems]=useState<TripNotification[]>([])
  const [opened,setOpened]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>watchNotifications(uid,setItems,()=>setError('無法讀取通知。')),[uid])
  useEffect(()=>opened?watchOwnedTrips(uid,setTrips,()=>setTrips(null)):undefined,[uid,opened])
  const unread=items.filter(item=>!item.readAt).length
  useEffect(()=>{
    if(opened&&unread)void markNotificationsRead(uid,items).catch(()=>setError('無法標記已讀，請再試一次。'))
  },[opened,unread,items,uid])
  return <>
    <button className="trip-tool-icon notification-trigger" type="button" aria-label={`通知${unread?'（'+unread+' 則未讀）':''}`} onClick={()=>{setOpened(true);dialog.current?.showModal()}}><Bell size={23}/>{unread>0&&<span className="notification-badge">{unread>99?'99+':unread}</span>}</button>
    <dialog ref={dialog} aria-label="通知" className="trip-edit-dialog motion-dialog floating-editor companion-dialog notification-dialog" onClose={()=>setOpened(false)} onCancel={event=>{event.preventDefault();closeDialog(dialog.current)}} onClick={event=>{if(event.target===event.currentTarget)closeDialog(dialog.current)}}>
      <div className="companion-content"><header><h2>通知</h2><button className="icon-button" type="button" aria-label="關閉通知" onClick={()=>closeDialog(dialog.current)}><X size={22}/></button></header>
      {items.length===0?<p>目前沒有通知。</p>:<ul className="notification-list">{items.map(item=><li key={item.id}>
        <span className="companion-avatar">{item.actorPhoto?<img src={item.actorPhoto} alt="" referrerPolicy="no-referrer"/>:<UserCircle size={25}/>}</span>
        <div><strong>{item.actorName} 加入旅程</strong><small>{item.actorEmail}</small><small>{trips?.find(trip=>trip.id===item.tripId)?.title ?? (trips?'旅程已刪除':'正在讀取旅程…')}</small><small>透過編輯連結 · {new Date(item.createdAt.toMillis()).toLocaleString('zh-TW')}</small>
        <div className="actions"><button className="map" type="button" disabled={!!trips&&!trips.some(trip=>trip.id===item.tripId)} onClick={()=>{closeDialog(dialog.current);window.location.hash=`#trip/${item.tripId}/settings?member=${encodeURIComponent(item.actorUserId)}`}}>查看成員</button>
        {item.handledAt?<span>已處理</span>:<button className="map" type="button" disabled={busy} onClick={async()=>{if(!await confirmAction(`移除 ${item.actorName} 在「${trips?.find(trip=>trip.id===item.tripId)?.title||'此旅程'}」的存取權？`))return;setBusy(true);setError('');try{await removeNotifiedMember(uid,item)}catch{setError('移除未完成，請再試。')}finally{setBusy(false)}}}>移除</button>}</div></div>
      </li>)}</ul>}
      {error&&<p role="alert">{error}</p>}</div>
    </dialog>
  </>
}

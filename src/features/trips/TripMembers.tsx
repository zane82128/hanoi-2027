import { useEffect, useRef, useState } from 'react'
import { Check, Clock3, Copy, Plus, UserCircle, Users, X } from 'lucide-react'
import { closeDialog } from '../../shared/motion'
import { signInEditor, subscribeEditor, type Editor } from '../../services/sharedItinerary'
import { acceptInvite, changeMember, createInvite, heartbeat, readInvite, watchActivities, watchCompanions, watchPresence, type MemberRole, type TripActivity, type TripInvite, type TripMember, type TripPresence } from './tripCompanions'
import { tripLink, type Trip } from './tripModels'
import './tripCompanions.css'

const roleLabels = { view: '可查看', edit: '可編輯' }
function Avatar({name, photo, online}: {name: string; photo?: string; online?: boolean}) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [photo])
  return <span className="companion-avatar" title={name}>{photo && !failed ? <img src={photo} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/> : <UserCircle size={25} aria-hidden="true"/>}{online && <i aria-label="在線"/>}</span>
}

export function TripCompanions({trip, account, owner, member}: {trip: Trip; account: Editor; owner: boolean; member: TripMember | null}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [members, setMembers] = useState<TripMember[]>([])
  const [presence, setPresence] = useState<TripPresence[]>([])
  const [now, setNow] = useState(Date.now)
  const [opened, setOpened] = useState(false)
  const [activities, setActivities] = useState<TripActivity[]>([])
  const [history, setHistory] = useState(false)
  const [invite, setInvite] = useState(false)
  const [role, setRole] = useState<MemberRole>('edit')
  const [email, setEmail] = useState('')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  useEffect(() => watchCompanions(trip.id, setMembers, () => setError('無法讀取旅伴名單。')), [trip.id])
  useEffect(() => watchPresence(trip.id, setPresence), [trip.id])
  useEffect(() => {
    const beat = () => { if (document.visibilityState === 'visible') void heartbeat(trip.id).catch(()=>{}); setNow(Date.now()) }
    beat()
    const timer = window.setInterval(beat, 30000)
    document.addEventListener('visibilitychange', beat)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', beat) }
  }, [trip.id])
  useEffect(() => opened && history ? watchActivities(trip.id, setActivities, () => setError('無法讀取活動紀錄。')) : undefined, [opened, history, trip.id])
  const ownerPresence = presence.find(entry=>entry.uid===trip.owner)
  const ownerName = owner ? account.displayName || account.email : ownerPresence?.name || '旅程建立者'
  const people = [{uid: trip.owner, name: ownerName, photo: owner ? account.photoURL || '' : ownerPresence?.photo || ''}, ...members]
  const events = activities.map(item=>({key:item.id,name:item.name,summary:item.summary,at:item.at?.toMillis()??0}))
  function online(uid: string) { return presence.some(entry=>entry.uid===uid && !!entry.at && now-entry.at.toMillis()<90000) }
  function open() {setOpened(true);setError('');setNotice('');dialog.current?.showModal()}
  async function action(run: ()=>Promise<void>) {
    if (busy) return
    setBusy(true);setError('');setNotice('')
    try {await run()} catch {setError('操作未完成，請確認網路及權限後再試。')} finally {setBusy(false)}
  }
  return <>
    <button className="companion-trigger trip-tool-icon" type="button" aria-label="旅伴管理" title="旅伴管理" onClick={open}>{people.length > 1 ? <span className="companion-stack">{people.slice(0,3).map(person=><Avatar key={person.uid} name={person.name} photo={person.photo} online={online(person.uid)}/>)}{people.length>3 && <small>+{people.length-3}</small>}</span>:<Users size={22}/>}</button>
    <dialog className="trip-edit-dialog motion-dialog floating-editor companion-dialog" ref={dialog} aria-label="旅伴管理" onCancel={event=>{event.preventDefault();closeDialog(dialog.current)}} onClick={event=>{if(event.target===event.currentTarget)closeDialog(dialog.current)}} onClose={()=>{setOpened(false);setHistory(false);setInvite(false);setLink('')}}>
      <div className="companion-content">
        <header><h2>旅伴管理</h2><button type="button" className="icon-button" aria-label="關閉旅伴管理" onClick={()=>closeDialog(dialog.current)}><X size={22}/></button></header>
        <div className="companion-tabs"><button type="button" aria-pressed={!history} onClick={()=>setHistory(false)}><Users size={17}/>成員 {people.length}</button><button type="button" aria-pressed={history} onClick={()=>setHistory(true)}><Clock3 size={17}/>活動紀錄</button></div>
        {history ? <div className="companion-history">{events.length ? events.map(item=><div key={item.key}><strong>{item.name}</strong><span>{item.summary}</span><small>{item.at ? new Date(item.at).toLocaleString('zh-TW') : '剛剛'}</small></div>) : <p>尚無活動紀錄</p>}</div> : <>
          <ul className="companion-roster"><li><Avatar name={ownerName} photo={people[0].photo} online={online(trip.owner)}/><span><strong>{ownerName}</strong><small>{online(trip.owner)?'在線':'離線'}</small></span><small>建立者</small></li>{members.map(person=><li key={person.uid}><Avatar name={person.name} photo={person.photo} online={online(person.uid)}/><span><strong>{person.name}{person.uid===account.uid?'（你）':''}</strong><small>{online(person.uid)?'在線':'離線'}</small></span>{owner?<><select aria-label={`${person.name} 權限`} value={person.role} disabled={busy} onChange={event=>void action(()=>changeMember(person,event.target.value as MemberRole))}><option value="view">可查看</option><option value="edit">可編輯</option></select><button className="icon-button companion-remove" aria-label={`移除 ${person.name}`} disabled={busy} onClick={()=>{if(window.confirm(`移除 ${person.name} 的成員權限？`))void action(()=>changeMember(person,null))}}><X size={19}/></button></>:<small>{roleLabels[person.role]}</small>}</li>)}</ul>
          {owner && <><button className="button companion-invite" type="button" onClick={()=>setInvite(!invite)}><Plus size={19}/>邀請旅伴</button>{invite && <form className="companion-invite-form" onSubmit={event=>{event.preventDefault();void action(async()=>{setLink(await createInvite(trip,role,email));setNotice('邀請連結已建立，7 天內可使用一次。')})}}><label>權限<select value={role} onChange={event=>setRole(event.target.value as MemberRole)}><option value="edit">可編輯</option><option value="view">可查看</option></select></label><label>限定 Google 帳號（選填）<input type="email" value={email} onChange={event=>setEmail(event.target.value)} placeholder="name@gmail.com" maxLength={254}/></label><button type="submit" className="button" disabled={busy}>產生邀請連結</button>{link && <label>邀請連結<div className="companion-link"><input value={link} readOnly onFocus={event=>event.target.select()}/><button type="button" className="icon-button" aria-label="複製邀請連結" onClick={()=>void action(async()=>{await navigator.clipboard.writeText(link);setNotice('已複製邀請連結')})}><Copy size={20}/></button></div></label>}</form>}</>}
          {!owner && member && <p className="companion-caption">你的權限：{roleLabels[member.role]}</p>}
          {owner && trip.sharing !== 'private' && <p className="companion-caption">目前另有公開連結權限。若要僅限指定旅伴存取，請將旅程分享權限設為私人。</p>}
        </>}
        {notice && <p role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
      </div>
    </dialog>
  </>
}

export function InvitePage({id}: {id: string}) {
  const [account, setAccount] = useState<Editor | null>(null)
  const [ready, setReady] = useState(false)
  const [invite, setInvite] = useState<TripInvite | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(()=>subscribeEditor(value=>{setAccount(value);setReady(true)},()=>{setReady(true);setError('無法確認登入狀態。')}),[])
  useEffect(()=>{let active=true;setInvite(null);if(account?.allowed)void readInvite(id).then(value=>{if(active)setInvite(value)}).catch(()=>{if(active)setError('邀請無效，或此邀請限定其他 Google 帳號。')});return()=>{active=false}},[account,id])
  async function run() {
    setBusy(true);setError('')
    try {if (!account) await signInEditor();else window.location.hash=tripLink(await acceptInvite(id))}
    catch {setError('無法接受邀請，連結可能已過期、已使用，或你已是成員。')}
    finally {setBusy(false)}
  }
  return <main className="shell planner-main companion-landing"><Users size={42}/><h1>旅程邀請</h1>{!ready?<p role="status">正在確認登入狀態…</p>:!account?<><p>使用 Google 帳號登入後接受邀請。</p><button className="button" disabled={busy} onClick={()=>void run()}>使用 Google 登入</button></>:invite?<><h2>{invite.title}</h2><p>{roleLabels[invite.role]}</p><button className="button" disabled={busy || invite.expiresAt<Date.now() || (!!invite.acceptedBy && invite.acceptedBy!==account.uid)} onClick={()=>void run()}><Check size={18}/>接受邀請</button></>:null}{error&&<p role="alert">{error}</p>}<a className="map" href="#trips">回我的旅程</a></main>
}

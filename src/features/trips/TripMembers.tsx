import { confirmAction } from '../../shared/confirmAction'
import { useEffect, useRef, useState } from 'react'
import { Check, Clock3, UserCircle, Users, X } from 'lucide-react'
import { closeDialog } from '../../shared/motion'
import { signInEditor, subscribeEditor, type Editor } from '../../services/sharedItinerary'
import { acceptInvite, changeMember, heartbeat, noTripNicknames, readInvite, saveTripNickname, watchActivities, watchCompanions, watchPresence, type MemberRole, type TripActivity, type TripInvite, type TripMember, type TripNicknames, type TripPresence } from './tripCompanions'
import { connection } from '../../services/sharedItinerary'
import { tripLink, type Trip } from './tripModels'
import './tripCompanions.css'

const roleLabels = { view: '可查看', edit: '可編輯' }
function Avatar({name, photo, online}: {name: string; photo?: string; online?: boolean}) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [photo])
  return <span className="companion-avatar" title={name}>{photo && !failed ? <img src={photo} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/> : <UserCircle size={25} aria-hidden="true"/>}{online && <i aria-label="在線"/>}</span>
}

export function TripNicknameSetup({ tripId, account, nicknames }: {
  tripId: string; account: Editor; nicknames: TripNicknames | null
}) {
  if (!nicknames || nicknames.has(account.uid)) return null
  const initialName = (account.displayName?.trim() || account.email.split('@')[0]).slice(0, 40)
  return <section className="panel trip-nickname-setup" aria-labelledby="trip-nickname-heading">
    <h2 className="sr-only" id="trip-nickname-heading">設定旅程暱稱</h2>
    <TripNicknameForm tripId={tripId} uid={account.uid} nicknames={nicknames} initialName={initialName}/>
  </section>
}

function TripNicknameForm({ tripId, uid, nicknames, initialName }: {
  tripId: string; uid: string; nicknames: TripNicknames | null; initialName?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ message: string; failed?: boolean } | null>(null)
  const saved = nicknames?.get(uid) ?? ''
  const value = draft ?? initialName ?? saved
  const unchanged = initialName === undefined && value.trim() === saved
  async function submit(nickname: string) {
    if (saving || !nicknames) return
    setSaving(true)
    setFeedback(null)
    try {
      await saveTripNickname(tripId, uid, nickname)
      setDraft(null)
      setFeedback({ message: '已儲存暱稱。' })
    } catch {
      setFeedback({ message: '無法儲存暱稱，請再試一次。', failed: true })
    } finally {
      setSaving(false)
    }
  }

  return <form className="companion-nickname" onSubmit={event => {
    event.preventDefault()
    if (!unchanged) void submit(value)
  }}>
    <label>我在這趟旅程的暱稱
      <input value={value} maxLength={40} disabled={!nicknames || saving} onChange={event => {
        setDraft(event.target.value)
        setFeedback(null)
      }} />
    </label>
    {initialName === undefined && <small>留空並儲存即可恢復原本的名稱。</small>}
    <button type="submit" className="button" disabled={!nicknames || saving || unchanged}>
      {saving ? '儲存中…' : '儲存暱稱'}
    </button>
    {initialName !== undefined && <button className="map" type="button" disabled={saving}
      onClick={() => void submit('')}>略過</button>}
    {feedback && <p role={feedback.failed ? 'alert' : 'status'}>{feedback.message}</p>}
  </form>
}

export function TripCompanions({ trip, account, owner, member, nicknames, retryNicknames }: {
  trip: Trip; account: Editor; owner: boolean; member: TripMember | null; nicknames: TripNicknames | null; retryNicknames?: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [members, setMembers] = useState<TripMember[]>([])
  const [presence, setPresence] = useState<TripPresence[]>([])
  const [now, setNow] = useState(Date.now)
  const [opened, setOpened] = useState(false)
  const [activities, setActivities] = useState<TripActivity[]>([])
  const [history, setHistory] = useState(false)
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
  const ownerName = nicknames?.get(trip.owner) || (owner ? account.displayName || account.email : ownerPresence?.name || '旅程建立者')
  const people = [{uid: trip.owner, name: ownerName, photo: owner ? account.photoURL || '' : ownerPresence?.photo || ''}, ...members.map(person => ({ ...person, name: nicknames?.get(person.uid) || person.name }))]
  const groups: { key: string; actor: string; name: string; summary: string; at: number; count: number }[] = []
  for (const item of activities) {
    const at = item.at?.toMillis() ?? 0
    const last = groups.at(-1)
    if (last?.actor === item.actor && last.summary === '更新旅程內容' && item.summary === last.summary
      && at && last.at - at <= 5 * 60_000) {
      last.count++
    } else {
      groups.push({ key: item.id, actor: item.actor, name: item.name, summary: item.summary, at, count: 1 })
    }
  }
  const events = groups.map(group => ({
    ...group, summary: group.count > 1 ? `編輯了行程（${group.count} 次儲存）` : group.summary,
  }))
  function online(uid: string) { return presence.some(entry=>entry.uid===uid && !!entry.at && now-entry.at.toMillis()<90000) }
  function open() {setOpened(true);setError('');dialog.current?.showModal()}
  return <>
    <button className="companion-trigger trip-tool-icon" type="button" aria-label="旅伴管理" title="旅伴管理" onClick={open}>{people.length > 1 ? <span className="companion-stack">{people.slice(0,3).map(person=><Avatar key={person.uid} name={person.name} photo={person.photo} online={online(person.uid)}/>)}{people.length>3 && <small>+{people.length-3}</small>}</span>:<Users size={22}/>}</button>
    <dialog className="trip-edit-dialog motion-dialog floating-editor companion-dialog" ref={dialog} aria-label="旅伴管理" onCancel={event=>{event.preventDefault();closeDialog(dialog.current)}} onClick={event=>{if(event.target===event.currentTarget)closeDialog(dialog.current)}} onClose={()=>{setOpened(false);setHistory(false)}}>
      <div className="companion-content">
        <header><h2>旅伴管理</h2><button type="button" className="icon-button" aria-label="關閉旅伴管理" onClick={()=>closeDialog(dialog.current)}><X size={22}/></button></header>
        <div className="companion-tabs"><button type="button" aria-pressed={!history} onClick={()=>setHistory(false)}><Users size={17}/>成員 {people.length}</button><button type="button" aria-pressed={history} onClick={()=>setHistory(true)}><Clock3 size={17}/>活動紀錄</button></div>
        {history ? <div className="companion-history">{events.length ? events.map(item=><div key={item.key}><strong>{item.name}</strong><span>{item.summary}</span><small>{item.at ? new Intl.DateTimeFormat('zh-TW', {dateStyle:'medium',timeStyle:'short'}).format(item.at) : '剛剛'}</small></div>) : <p>尚無活動紀錄</p>}</div> : <>
          {retryNicknames ? <div className="companion-nickname">
            <p role="alert">無法讀取旅程暱稱。</p>
            <button type="button" className="map" onClick={retryNicknames}>重新讀取暱稱</button>
          </div> : <TripNicknameForm key={account.uid} tripId={trip.id} uid={account.uid} nicknames={nicknames}/>}
          <TripMemberRoster trip={trip} account={account} owner={owner} members={members} presence={presence} now={now}
            nicknames={nicknames ?? noTripNicknames}/>
          {owner && <a className="button" href={tripLink(trip.id)+'/settings'} onClick={()=>closeDialog(dialog.current)}>分享與權限</a>}
          {!owner && member && <p className="companion-caption">你的權限：{roleLabels[member.role]}</p>}
        </>}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
  </>
}


export function TripMemberRoster({trip,account,owner,members:provided,presence=[],now=Date.now(),nicknames}:{trip:Trip;account:Editor;owner:boolean;members?:TripMember[];presence?:TripPresence[];now?:number;nicknames:TripNicknames}) {
  const roster=useRef<HTMLUListElement>(null)
  const [members,setMembers]=useState<TripMember[]>([])
  const [contacts,setContacts]=useState<Record<string,string>>({})
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  useEffect(()=>provided?undefined:watchCompanions(trip.id,setMembers,()=>setError('無法讀取成員。')),[trip.id,provided])
  useEffect(()=>{
    if(!owner)return
    let active=true,stop:(()=>void)|undefined
    void connection?.then(({firestore,db})=>{
      if(active)stop=firestore.onSnapshot(firestore.collection(db,'tripMemberContacts',trip.id,'members'),snapshot=>setContacts(Object.fromEntries(snapshot.docs.map(document=>[document.id,document.data().email as string]))),()=>setError('無法讀取成員聯絡資料。'))
    })
    return()=>{active=false;stop?.()}
  },[trip.id,owner])
  useEffect(()=>{
    if(provided)return
    const dialog=roster.current?.closest('dialog')
    const focusMember=()=>{
      if(!dialog?.open)return
      const member=new URLSearchParams(window.location.hash.split('?')[1]).get('member')
      const target=Array.from(roster.current?.querySelectorAll<HTMLLIElement>('[data-member]')??[]).find(row=>row.dataset.member===member)
      target?.focus({preventScroll:true})
      target?.scrollIntoView({block:'nearest'})
    }
    const observer=new MutationObserver(focusMember)
    if(dialog)observer.observe(dialog,{attributes:true,attributeFilter:['open']})
    window.addEventListener('hashchange',focusMember)
    focusMember()
    return()=>{observer.disconnect();window.removeEventListener('hashchange',focusMember)}
  },[members,provided])
  const online=(uid:string)=>presence.some(entry=>entry.uid===uid && !!entry.at && now-entry.at.toMillis()<90000)
  const ownerPresence=presence.find(entry=>entry.uid===trip.owner)
  const ownerName = nicknames.get(trip.owner) || (owner ? account.displayName || account.email : ownerPresence?.name || '旅程建立者')
  const people = (provided ?? members).map(person => ({ ...person, name: nicknames.get(person.uid) || person.name }))
  async function action(person:TripMember,role:MemberRole|null){
    if(busy)return
    setBusy(true);setError('')
    try{await changeMember(person,role)}catch{setError('操作未完成，請再試。')}finally{setBusy(false)}
  }
  return <><ul ref={roster} className="companion-roster"><li><Avatar name={ownerName} photo={owner?account.photoURL||'':ownerPresence?.photo} online={online(trip.owner)}/><span><strong>{ownerName}</strong>{owner&&<small>{account.email}</small>}</span><small>擁有者</small></li>
    {people.map(person=><li data-member={person.uid} tabIndex={-1} key={person.uid}><Avatar name={person.name} photo={person.photo} online={online(person.uid)}/><span><strong>{person.name}{person.uid===account.uid?'（你）':''}</strong>{owner&&<small>{contacts[person.uid]||'未提供'}</small>}<small>{online(person.uid)?'在線':'離線'}</small></span>{owner?<><select aria-label={`${person.name} 權限`} value={person.role} disabled={busy} onChange={async event => {
        const select = event.currentTarget
        if (select.value === 'remove') {
          select.value = person.role
          if (await confirmAction(`移除 ${person.name} 的存取權？對方將無法開啟這趟旅程。`)) void action(person, null)
        } else void action(person, select.value as MemberRole)
      }}><option value="view">只能查看</option><option value="edit">可編輯</option><option value="remove">移除存取權</option></select></>:<small>{roleLabels[person.role]}</small>}</li>)}
    </ul>{error&&<p role="alert">{error}</p>}</>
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

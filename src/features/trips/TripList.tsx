import { useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, Ellipsis, Share2, Settings2, Plus, Sparkles, Trash2 } from 'lucide-react'
import { sharedEnabled, type Editor } from '../../services/sharedItinerary'
import { createTrip, deleteTrip, tripLink, watchOwnedTrips, tripDate, tripShareLink, watchFavoriteIds, watchTrip, setTripFavorite, type Trip } from './trips'
import AiTripImport from '../ai/AiTripImport'
import { aiImportEnabled } from '../../services/aiImport'
import TripToolbarMenu from './TripToolbarMenu'
import { DayEditor, dayCover } from './TripDays'

export default function TripList({ active, onOpenOwned, account, signIn, authBusy }: { active:boolean; onOpenOwned:(trip:Trip)=>void; account: Editor | null; signIn:()=>Promise<void>; authBusy:boolean }) {
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [favoriteIds,setFavoriteIds]=useState<string[]>([])
  const [favorites,setFavorites]=useState<Record<string,Trip>>({})
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [title, setTitle] = useState('')
  const [clockTime,setClockTime]=useState(Date.now)
  useEffect(()=>{const timer=setInterval(()=>setClockTime(Date.now()),60000);return()=>clearInterval(timer)},[])
  const [panel, setPanel] = useState<'create' | 'import' | null>(null)
  useEffect(() => { if (!active) { setPanel(null); setCreating(false); setTitle('') } }, [active])
  const uid = account?.allowed ? account.uid : null
  useEffect(() => uid ? watchOwnedTrips(uid, setTrips, () => {setTrips(null);setError('無法讀取旅程。')}) : undefined, [uid])
  useEffect(()=>uid?watchFavoriteIds(uid,ids=>setFavoriteIds(current=>current.length===ids.length && current.every(id=>ids.includes(id))?current:ids),()=>{setFavoriteIds([]);setFavorites({});setError('無法讀取收藏。')}):undefined,[uid])
  useEffect(()=>{
    const stops=favoriteIds.map(id=>watchTrip(id,trip=>setFavorites(current=>{const next={...current};if(trip)next[id]=trip;else delete next[id];return next}),()=>setFavorites(current=>{const next={...current};delete next[id];return next})))
    return ()=>stops.forEach(stop=>stop())
  },[favoriteIds])
  if (!active) return null
  const visibleTrips=[...new Map([...Object.values(favorites).filter(trip=>favoriteIds.includes(trip.id)),...(trips??[])].map(trip=>[trip.id,trip])).values()].sort((a,b)=>compareTrips(a,b,clockTime))

  const featuredId = visibleTrips.find(trip => tripStatus(trip, clockTime).rank < 2)?.id

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!uid || !title.trim() || creating) return
    setCreating(true)
    setError('')
    try {
      window.location.hash = tripLink(await createTrip(uid, title))
    } catch {
      setError('無法建立旅程，請稍後再試。')
      setCreating(false)
    }
  }
  async function remove(trip: Trip) {
    if (deleting || !window.confirm(`永久刪除「${trip.title}」及全部行程？分享連結也會失效，這個動作無法復原。`)) return
    setDeleting(trip.id)
    setError('')
    setNotice('')
    try {
      await deleteTrip(trip)
      setTrips(current => current?.filter(entry => entry.id !== trip.id) ?? null)
      setNotice(`已刪除「${trip.title}」。`)
    } catch (error) {
      setError(error instanceof Error && error.message === 'TRIP_CHANGED'
        ? '旅程剛有更新，請確認新版後再刪除。' : '刪除失敗，請稍後再試。')
    } finally {
      setDeleting(null)
    }
  }
  return <>
    <div className="planner-list-header">
      {(uid || !sharedEnabled) && <h1>我的旅程</h1>}
      {uid && <div className="actions">
        <button className="button dashboard-add" type="button" aria-label="新增旅程" title="新增旅程" aria-expanded={panel === 'create'} aria-controls="new-trip-panel" onClick={() => setPanel(panel === 'create' ? null : 'create')}><Plus size={24} aria-hidden="true"/></button>
        {aiImportEnabled && <button className="map planner-secondary" type="button" aria-label="AI 匯入行程" title="AI 匯入行程" aria-expanded={panel === 'import'} aria-controls="import-trip-panel" onClick={() => setPanel(panel === 'import' ? null : 'import')}><Sparkles size={19} aria-hidden="true"/>AI</button>}
      </div>}
    </div>
    {uid ? <div id="new-trip-panel" className="motion-panel" data-expanded={panel === 'create'} inert={panel !== 'create'} aria-hidden={panel !== 'create'}><div><form className="panel planner-create" onSubmit={create}>
      <label>旅程名稱<input value={title} onChange={event => setTitle(event.target.value)} placeholder="例如：東京自由行" maxLength={100} required /></label>
      <button className="button" disabled={creating || !title.trim()}>{creating ? '建立中' : '建立旅程'}</button>
    </form></div></div> : sharedEnabled ? <section className="dashboard-login"><div className="dashboard-login-copy"><h1>我的旅程</h1><p>每一段旅程，從這裡開始。</p><button className="button" type="button" disabled={authBusy} onClick={()=>void signIn()}><span className="google-mark" aria-hidden="true">G</span>使用 Google 登入</button></div></section> : <p>目前環境未啟用雲端旅程。</p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {uid && aiImportEnabled && <div id="import-trip-panel" className="motion-panel" data-expanded={panel === 'import'} inert={panel !== 'import'} aria-hidden={panel !== 'import'}><div>
      <AiTripImport uid={uid} close={()=>setPanel(null)} renderDay={(day, change) => <DayEditor key={day.id} day={day} change={change} />} />
    </div></div>}
    <div className="planner-list">
      {uid && visibleTrips.map((trip, index) => <TripCard key={trip.id} trip={trip} featured={trip.id === featuredId} reverse={(index - (featuredId ? 1 : 0)) % 2 === 1} now={clockTime} onOpen={trip.owner===uid?()=>onOpenOwned(trip):undefined} onDelete={trip.owner===uid?()=>void remove(trip):undefined} onUnfavorite={trip.owner!==uid?()=>void setTripFavorite(uid,trip.id,false).catch(()=>setError('取消收藏失敗。')):undefined} deleting={deleting === trip.id} deleteDisabled={deleting !== null} />)}
      {uid && trips && visibleTrips.length === 0 && <p>還沒有旅程，建立你的第一趟旅行吧。</p>}
      {!sharedEnabled && <a className="panel planner-card" href="#itinerary"><CalendarDays size={24} />HANOI 2027 · 河內旅遊手冊</a>}
    </div>
    {uid && !trips && !error && <p role="status">正在載入旅程…</p>}
  </>
}

function tripStatus(trip: Trip, timestamp=Date.now()) {
  const now = new Date(timestamp)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const start = Date.parse(trip.startDate), end = Date.parse(tripDate(trip.startDate, trip.days.length - 1))
  if (!Number.isFinite(start) || !Number.isFinite(end)) return {rank:3, distance:0, label:'待設定日期'}
  if (today >= start && today <= end) return {rank:0, distance:0, label:`旅程進行中 · Day ${1 + (today-start)/86400000} / ${trip.days.length}`}
  if (today < start) return {rank:1, distance:start-today, label:`距出發 ${(start-today)/86400000} 天`}
  return {rank:2, distance:today-end, label:'已結束'}
}
function compareTrips(a: Trip, b: Trip, now:number) {
  const first = tripStatus(a,now), second = tripStatus(b,now)
  return first.rank-second.rank || first.distance-second.distance || a.title.localeCompare(b.title,'zh-TW')
}
function TripCard({ trip, featured, reverse, now, onOpen, onDelete, onUnfavorite, deleting, deleteDisabled }: {trip: Trip; featured:boolean; reverse:boolean; now:number; onOpen?:()=>void; onDelete?: () => void; onUnfavorite?:()=>void; deleting: boolean; deleteDisabled: boolean}) {
  const status = tripStatus(trip,now)
  const [copied,setCopied]=useState(false)
  const [share,setShare]=useState('')
  const cover = trip.days.map(day => dayCover(day,trip.places)).find(Boolean)
  const [failed, setFailed] = useState('')
  const photo = cover && cover.src !== failed ? cover : null
  const endDate = tripDate(trip.startDate, trip.days.length - 1)
  const startYear = new Date(trip.startDate).getUTCFullYear()
  const formatDate = (date: string, referenceYear: number) => date && Number.isFinite(Date.parse(date)) ? new Intl.DateTimeFormat('zh-TW',{month:'long',day:'numeric',timeZone:'UTC',...(new Date(date).getUTCFullYear() !== referenceYear ? {year:'numeric'} : {})}).format(new Date(date)) : ''
  return <article className="panel planner-card dashboard-card" data-active={status.rank === 0} data-featured={featured} data-reverse={reverse} data-ended={status.rank === 2} data-photo={!!photo}>
    <a className="planner-card-view" href={tripLink(trip.id)} onClick={event=>{if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)onOpen?.()}}>
      <span className="dashboard-photo">{photo ? <img src={photo.src} alt={photo.subject} loading={featured?'eager':'lazy'} fetchPriority={featured?'high':'auto'} decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(photo.src)}/> : <CalendarDays size={36} aria-hidden="true"/>}</span>
      <span className="dashboard-trip-copy"><strong>{trip.title}</strong><small>{[trip.startDate && [formatDate(trip.startDate,new Date(now).getFullYear()),formatDate(endDate,startYear)].filter(Boolean).join(' – '), `${trip.days.length} 天`].filter(Boolean).join(' · ')}</small>{trip.destination && <small>{trip.destination}</small>}<span className="planner-sharing">{status.label}</span></span>
    </a>
    {photo?.credit && <a className="dashboard-credit" href={photo.credit} aria-label={`${photo.subject}照片來源`} title="照片來源" target="_blank" rel="noreferrer"><span>ⓘ</span></a>}
    <TripToolbarMenu label={`${trip.title} 更多操作`} icon={<Ellipsis size={24} />}>
      {trip.sharing !== 'private' && <button type="button" onClick={async()=>{const link=tripShareLink(trip.id);try{await navigator.clipboard.writeText(link);setCopied(true)}catch{setShare(link)}}}><Share2 size={18}/>{copied?'已複製':'複製分享連結'}</button>}
      {share && <label>分享連結<input readOnly value={share} onFocus={event=>event.target.select()}/></label>}
      {onDelete && <a href={`${tripLink(trip.id)}/settings`}><Settings2 size={18}/>旅程設定</a>}
      <button type="button" disabled={deleteDisabled} onClick={event => {const menu=event.currentTarget.closest('details'); if(menu)menu.open=false;if(onDelete)onDelete();else onUnfavorite?.()}}><Trash2 size={18} />{onDelete?(deleting?'刪除中':'刪除旅程'):'取消收藏'}</button></TripToolbarMenu>
  </article>
}

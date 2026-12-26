import { confirmAction } from '../../shared/confirmAction'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, ChevronRight, Clock3, MapPin, CalendarDays, Ellipsis, Share2, Settings2, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { sharedEnabled, type Editor } from '../../services/sharedItinerary'
import { createTrip, deleteTrip, emptyDay, tripLink, watchOwnedTrips, tripDateRangeError, tripEndDate, tripShareLink, watchFavoriteIds, watchTrip, setTripFavorite, tripCoverSource, type Trip } from './trips'
import { maxTripDays, tripDateRangeDays } from './tripModels'
import AiTripImport from '../ai/AiTripImport'
import { aiImportEnabled } from '../../services/aiImport'
import { backfillMemberContact, watchMemberships } from './tripCompanions'
import TripToolbarMenu from './TripToolbarMenu'
import { DayEditor, dayCover } from './TripDays'
import { TripSettingsFields, type TripSettingsValues } from './TripSettingsFields'
import { closeDialog } from '../../shared/motion'

const emptySettings: TripSettingsValues = { title: '', destination: '', startDate: '' }

export default function TripList({ active, actionsTarget, account, signIn, authBusy }: { active:boolean; actionsTarget:HTMLDivElement|null; account: Editor | null; signIn:()=>Promise<void>; authBusy:boolean }) {
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [favoriteIds,setFavoriteIds]=useState<string[]>([])
  const [memberIds,setMemberIds]=useState<string[]>([])
  const [unavailableFavorites,setUnavailableFavorites]=useState<string[]>([])
  const [favorites,setFavorites]=useState<Record<string,Trip>>({})
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [clockTime,setClockTime]=useState(Date.now)
  useEffect(()=>{const timer=setInterval(()=>setClockTime(Date.now()),60000);return()=>clearInterval(timer)},[])
  const [panel, setPanel] = useState<'import' | null>(null)
  useEffect(() => { if (!active) setPanel(null) }, [active])
  const uid = account?.allowed ? account.uid : null
  useEffect(() => uid ? watchOwnedTrips(uid, setTrips, () => {setTrips(null);setError('無法讀取旅程。')}) : undefined, [uid])
  useEffect(()=>uid?watchMemberships(uid,members=>{setMemberIds(members.map(member=>member.tripId));for(const member of members)void backfillMemberContact(member.tripId,uid).catch(()=>{})}):undefined,[uid])
  useEffect(()=>uid?watchFavoriteIds(uid,ids=>setFavoriteIds(current=>current.length===ids.length && current.every(id=>ids.includes(id))?current:ids),()=>{setFavoriteIds([]);setFavorites({});setError('無法讀取收藏。')}):undefined,[uid])
  useEffect(()=>{
    const stops=[...new Set([...favoriteIds,...memberIds])].map(id=>watchTrip(id,trip=>{setUnavailableFavorites(previous=>trip?previous.filter(value=>value!==id):[...new Set([...previous,id])]);setFavorites(current=>{const next={...current};if(trip)next[id]=trip;else delete next[id];return next})},()=>{setUnavailableFavorites(previous=>[...new Set([...previous,id])]);setFavorites(current=>{const next={...current};delete next[id];return next})}))
    return ()=>stops.forEach(stop=>stop())
  },[favoriteIds,memberIds])
  if (!active) return null
  const visibleTrips=[...new Map([...Object.values(favorites).filter(trip=>(favoriteIds.includes(trip.id)||memberIds.includes(trip.id))),...(trips??[])].map(trip=>[trip.id,trip])).values()].sort((a,b)=>compareTrips(a,b,clockTime))

  const featured = visibleTrips.find(trip => tripStatus(trip, clockTime).rank < 2)
  const now = new Date(clockTime)
  const hour = now.getHours()
  const greeting = hour >= 5 && hour < 11 ? '早安' : hour >= 11 && hour < 18 ? '午安' : '晚安'
  const today = new Intl.DateTimeFormat('zh-TW', {month:'long', day:'numeric'}).format(now) + ' · ' + new Intl.DateTimeFormat('zh-TW', {weekday:'long'}).format(now)
  const groups = ['進行中','即將出發','已結束','待安排'].map((label, rank) => ({label, trips:visibleTrips.filter(trip => trip.id !== featured?.id && tripStatus(trip,clockTime).rank === rank)}))
  function renderCard(trip:Trip, isFeatured=false) {
    return <TripCard key={trip.id} trip={trip} featured={isFeatured} now={clockTime} onDelete={trip.owner===uid?()=>void remove(trip):undefined} onUnfavorite={uid && trip.owner!==uid && favoriteIds.includes(trip.id)?()=>void setTripFavorite(uid,trip.id,false).catch(()=>setError('\u53d6\u6d88\u6536\u85cf\u5931\u6557。')):undefined} deleting={deleting === trip.id} deleteDisabled={deleting !== null} />
  }

  async function remove(trip: Trip) {
    if (deleting || !await confirmAction(`永久刪除「${trip.title}」及全部行程？分享連結也會失效，這個動作無法復原。`)) return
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
    <div className="planner-list-header" data-home-greeting={!!uid}>
      {uid ? <div className="dashboard-greeting"><h1>{greeting}，準備好出發了嗎？</h1><time dateTime={now.toLocaleDateString('sv-SE')}>{today}</time></div> : !sharedEnabled && <h1>我的旅程</h1>}
    </div>
    {uid && actionsTarget && <NewTripDialog uid={uid} actionsTarget={actionsTarget} beforeOpen={() => setPanel(null)}>
      {aiImportEnabled && <button className="map planner-secondary" type="button" aria-label="AI 匯入行程" title="AI 匯入行程" aria-expanded={panel === 'import'} aria-controls="import-trip-panel" onClick={() => setPanel(panel === 'import' ? null : 'import')}><Sparkles size={19} aria-hidden="true"/></button>}
    </NewTripDialog>}
    {!uid && (sharedEnabled ? <section className="dashboard-login"><div className="dashboard-login-copy"><h1>我的旅程</h1><p>每一段旅程，從這裡開始。</p><button className="button" type="button" disabled={authBusy} onClick={()=>void signIn()}><span className="google-mark" aria-hidden="true">G</span>使用 Google 登入</button></div></section> : <p>目前環境未啟用雲端旅程。</p>)}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {uid && aiImportEnabled && <div id="import-trip-panel" className="motion-panel" data-expanded={panel === 'import'} inert={panel !== 'import'} aria-hidden={panel !== 'import'}><div>
      <AiTripImport uid={uid} close={()=>setPanel(null)} renderDay={(day, change) => <DayEditor key={day.id} day={day} change={change} />} />
    </div></div>}
    {uid && unavailableFavorites.filter(id=>favoriteIds.includes(id)).length>0 && <button type="button" className="map" onClick={()=>void Promise.all(unavailableFavorites.filter(id=>favoriteIds.includes(id)).map(id=>setTripFavorite(uid,id,false))).catch(()=>setError('取消收藏失敗。'))}>取消已無法存取的收藏</button>}
    <div className="planner-list">
      {uid && featured && renderCard(featured,true)}
      {uid && groups.some(group=>group.trips.length) && <div className="dashboard-groups">{groups.filter(group=>group.trips.length).map(group=><section className="dashboard-group" key={group.label}><h2>{group.label}</h2><div className="dashboard-group-list">{group.trips.map(trip=>renderCard(trip))}</div></section>)}</div>}
      {uid && trips && visibleTrips.length === 0 && <p>還沒有旅程，建立你的第一趟旅行吧。</p>}
      {!sharedEnabled && <a className="panel planner-card" href="#itinerary"><CalendarDays size={24} />HANOI 2027 · 河內旅遊手冊</a>}
    </div>
    {uid && !trips && !error && <p role="status">正在載入旅程…</p>}
  </>
}

function NewTripDialog({ uid, actionsTarget, beforeOpen, children }: {
  uid: string; actionsTarget: HTMLDivElement; beforeOpen: () => void; children: ReactNode
}) {
  const createDialog = useRef<HTMLDialogElement>(null)
  const [createSession, setCreateSession] = useState(0)
  const [settings, setSettings] = useState(emptySettings)
  const [preparingCover, setPreparingCover] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const dialog = createDialog.current
    if (!dialog?.open || dialog.dataset.closing || !settings.title.trim() || creating || preparingCover) return
    const dateError = tripDateRangeError(settings.startDate, settings.endDate)
    if (dateError) {
      setCreateError(dateError)
      return
    }
    const dayCount = tripDateRangeDays(settings.startDate, settings.endDate)
    if (dayCount > maxTripDays) {
      setCreateError('旅程最多可設定 60 天。')
      return
    }
    setCreating(true)
    setCreateError('')
    try {
      const days = Array.from({ length: dayCount }, emptyDay)
      const id = await createTrip(uid, settings.title, { ...settings, days })
      closeDialog(dialog, () => { window.location.hash = tripLink(id) })
    } catch {
      setCreateError('無法建立旅程，請稍後再試。')
      setCreating(false)
    }
  }

  return <>
    {createPortal(<div className="dashboard-actions">
      <button className="button dashboard-add" type="button" aria-label="新增旅程" title="新增旅程"
        aria-haspopup="dialog" aria-controls="new-trip-dialog" onClick={() => {
          beforeOpen()
          const dialog = createDialog.current
          dialog?.showModal()
          dialog?.querySelector('input')?.focus()
        }}><Plus size={24} aria-hidden="true"/></button>
      {children}
    </div>, actionsTarget)}
    <dialog id="new-trip-dialog" ref={createDialog} aria-labelledby="new-trip-heading"
      className="trip-edit-dialog motion-dialog trip-editor-tool-dialog"
      onCancel={event => {
        event.preventDefault()
        if (!creating && !preparingCover) closeDialog(createDialog.current)
      }}
      onClick={event => {
        if (event.target === event.currentTarget && !creating && !preparingCover) closeDialog(createDialog.current)
      }}
      onClose={() => {
        setCreateSession(previous => previous + 1)
        setSettings(emptySettings)
        setCreating(false)
        setCreateError('')
      }}>
      <div className="trip-editor-tools">
        <button type="button" className="trip-tool-close icon-button" aria-label="關閉新增旅程"
          disabled={creating || preparingCover} onClick={() => closeDialog(createDialog.current)}><X size={20} /></button>
        <form className="panel" onSubmit={create}>
          <h2 id="new-trip-heading" className="trip-editor-tool-heading">新增旅程</h2>
          <TripSettingsFields key={createSession} value={settings} change={changes => {
            setSettings(previous => ({ ...previous, ...changes }))
            setCreateError('')
          }}
            preparingCover={preparingCover} setPreparingCover={setPreparingCover} creating disabled={creating}/>
          {createError && <p role="alert">{createError}</p>}
          <button className="button" type="submit" disabled={creating || preparingCover || !settings.title.trim()}>
            {creating ? '建立中…' : '建立旅程'}
          </button>
        </form>
      </div>
    </dialog>
  </>
}

function tripStatus(trip: Trip, timestamp=Date.now()) {
  const now = new Date(timestamp)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const start = Date.parse(trip.startDate), end = Date.parse(tripEndDate(trip))
  const tripLength = Number.isFinite(start) && Number.isFinite(end) ? 1 + (end - start) / 86400000 : trip.days.length
  if (!Number.isFinite(start) || !Number.isFinite(end)) return {rank:3, distance:0, label:'待設定日期', tripLength}
  if (today >= start && today <= end) return {rank:0, distance:0, label:`旅程進行中 · Day ${1 + (today-start)/86400000} / ${tripLength}`, tripLength}
  if (today < start) return {rank:1, distance:start-today, label:`距出發 ${(start-today)/86400000} 天`, tripLength}
  return {rank:2, distance:today-end, label:'已結束', tripLength}
}
function compareTrips(a: Trip, b: Trip, now:number) {
  const first = tripStatus(a,now), second = tripStatus(b,now)
  return first.rank-second.rank || first.distance-second.distance || a.title.localeCompare(b.title,'zh-TW')
}
function TripCard({ trip, featured, now, onDelete, onUnfavorite, deleting, deleteDisabled }: {trip: Trip; featured:boolean; now:number; onDelete?: () => void; onUnfavorite?:()=>void; deleting: boolean; deleteDisabled: boolean}) {
  const status = tripStatus(trip,now)
  const [copied,setCopied]=useState(false)
  const [share,setShare]=useState('')
  const [failed, setFailed] = useState<string[]>([])
  const customCover = tripCoverSource(trip)
  const automaticCover = trip.days.map(day => dayCover(day, trip.places)).find(Boolean)
  const photo = customCover && !failed.includes(customCover)
    ? { src: customCover, subject: `${trip.title}封面`, credit: '' }
    : automaticCover && !failed.includes(automaticCover.src) ? automaticCover : null
  const endDate = tripEndDate(trip)
  const startYear = new Date(trip.startDate).getUTCFullYear()
  const formatDate = (date: string, referenceYear: number) => date && Number.isFinite(Date.parse(date)) ? new Intl.DateTimeFormat('zh-TW',{month:'long',day:'numeric',timeZone:'UTC',...(new Date(date).getUTCFullYear() !== referenceYear ? {year:'numeric'} : {})}).format(new Date(date)) : ''
  return <article className="panel planner-card dashboard-card" data-active={status.rank === 0} data-featured={featured} data-ended={status.rank === 2} data-photo={!!photo}>
    <a className="planner-card-view" href={tripLink(trip.id)}>
      <span className="dashboard-photo">{photo ? <img src={photo.src} alt={photo.subject} loading={featured?'eager':'lazy'} fetchPriority={featured?'high':'auto'} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(previous => [...previous, photo.src])}/> : <CalendarDays size={36} aria-hidden="true"/>}</span>
      <span className="dashboard-trip-copy"><strong>{trip.title}</strong><small>{[trip.startDate && [formatDate(trip.startDate,new Date(now).getFullYear()),formatDate(endDate,startYear)].filter(Boolean).join(' – '), `${status.tripLength} 天`].filter(Boolean).join(' · ')}</small>{trip.destination && <small className="dashboard-destination">{featured && <MapPin size={15} aria-hidden="true"/>}{trip.destination}</small>}{!featured && status.rank !== 1 && <span className="planner-sharing">{status.label}</span>}</span>
      {featured ? <><span className="dashboard-countdown"><Clock3 size={16} aria-hidden="true"/>{status.label}</span><span className="dashboard-enter" aria-hidden="true"><ArrowRight size={22}/></span></> : <span className="dashboard-enter" aria-hidden="true"><ChevronRight size={18}/></span>}
    </a>
    {photo?.credit && <a className="dashboard-credit" href={photo.credit} aria-label={`${photo.subject}照片來源`} title="照片來源" target="_blank" rel="noreferrer"><span>ⓘ</span></a>}
    {(trip.sharing !== 'private' || onDelete || onUnfavorite) && <TripToolbarMenu label={`${trip.title} 更多操作`} icon={<Ellipsis size={24} />}>
      {onDelete && !trip.sharingVersion && trip.sharing !== 'private' && <button type="button" onClick={async()=>{const link=tripShareLink(trip.id);try{await navigator.clipboard.writeText(link);setCopied(true)}catch{setShare(link)}}}><Share2 size={18}/>{copied?'已複製':'複製分享連結'}</button>}
      {share && <label>分享連結<input readOnly value={share} onFocus={event=>event.target.select()}/></label>}
      {onDelete && <a href={`${tripLink(trip.id)}/settings`}><Settings2 size={18}/>旅程設定與分享</a>}
      {(onDelete || onUnfavorite) && <button type="button" disabled={deleteDisabled} onClick={event => {const menu=event.currentTarget.closest('details'); if(menu)menu.open=false;if(onDelete)onDelete();else onUnfavorite?.()}}><Trash2 size={18} />{onDelete?(deleting?'刪除中':'刪除旅程'):'取消收藏'}</button>}</TripToolbarMenu>}
  </article>
}

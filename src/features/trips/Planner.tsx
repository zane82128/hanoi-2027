import { confirmAction } from '../../shared/confirmAction'
import TripSharingNotifications from './TripSharingNotifications'
import TripSharingSettings from './TripSharingSettings'
import { TripSettingsFields } from './TripSettingsFields'
import { guideSnapshotKey, maxTripDays, mergeStopForPlace, parseTrip, tripDate, tripDateRangeDays, tripDateRangeError } from './tripModels'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, CalendarDays, Compass, BriefcaseBusiness, Ellipsis, UserCircle, FileText, Lock, LogIn, LogOut, Plus, ReceiptText, Save, Settings2, Share2, Sparkles, Trash2, X } from 'lucide-react'
import { googleSignInError, sharedEnabled, signInEditor, signOutEditor, subscribeEditor, type Editor } from '../../services/sharedItinerary'
import {
  deleteTrip, detachPlace, emptyDay, emptyPlace, emptyStop, hanoiTripId, httpsLink, mapsLink, maxTripPlaces,
  placeLocation, sharingLabels, tripLink, updateTrip, watchTrip,
  type Trip, type TripDay, type TripPlace, type TripStop,
} from './trips'
import { closeDialog, revealElement, transitionView } from '../../shared/motion'
import { downloadTrip } from './tripExport'
import TripList from './TripList'
import { aiImportEnabled, type PlaceSuggestion } from '../../services/aiImport'
import AiPlaceSchedule from '../ai/AiPlaceSchedule'
import { FavoriteTripButton } from './TripFavorites'
import { PlacesPanel } from '../guide/TripPlaces'
import { useSheetGesture } from '../../shared/gestures'
import { DayCover, DayDetails, DayEditor, DayNavigation, DaySwipeStage } from './TripDays'
import { noTripNicknames, watchMember, watchTripNicknames, type TripMember, type TripNicknames } from './tripCompanions'
import { TripCompanions, TripNicknameSetup } from './TripMembers'
import SplitPanel from '../split/SplitPanel'
import TripToolbarMenu from './TripToolbarMenu'
import { TripExportChoices } from './TripToolbarMenu'
import './plannerLayout.css'

interface AccountControl {
  account: Editor | null
  busy: boolean
  change: () => Promise<void>
}

export default function Planner({ tripId, editMode, openSettings = false }: { tripId: string | null; editMode: boolean; openSettings?: boolean }) {
  const [account, setAccount] = useState<Editor | null>(null)
  const [authReady, setAuthReady] = useState(!sharedEnabled)
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [dashboardActions, setDashboardActions] = useState<HTMLDivElement | null>(null)
  // Retain one server-confirmed trip listener and the dashboard listener during navigation.
  const [lastTripId, setLastTripId] = useState(tripId)
  const [dashboardVisited, setDashboardVisited] = useState(!tripId)
  if (tripId && tripId !== lastTripId) setLastTripId(tripId)
  if (!tripId && !dashboardVisited) setDashboardVisited(true)
  const accountKey = `${account?.uid ?? 'guest'}:${account?.allowed ?? false}`
  useEffect(() => subscribeEditor(editor => {
    setLastTripId(null)
    setAccount(editor)
    setAuthReady(true)
  }, () => {
    setAuthError('無法確認 Google 帳號的編輯權限。')
    setAccount(null)
    setAuthReady(true)
  }, () => {
    setAccount(null)
    setAuthReady(false)
  }), [])
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [tripId])
  async function changeAccount() {
    setAuthBusy(true)
    setAuthError('')
    try {
      if (account) await signOutEditor()
      else await signInEditor()
    } catch (error) {
      setAuthError(account ? '登出未完成，請再試一次。' : googleSignInError(error))
    } finally {
      setAuthBusy(false)
    }
  }
  return <>
    <header className="site-header planner-header"><div className="shell header-inner">
      <a className="brand" href="#trips" aria-label="我的旅程"><span className="planner-brand-mark" aria-hidden="true"><BriefcaseBusiness size={34} strokeWidth={1.5}/><Compass size={17} strokeWidth={1.5}/></span></a>
      <div className="dashboard-header-tools"><div className="dashboard-header-actions" ref={setDashboardActions} />{!tripId && account?.allowed && <TripSharingNotifications key={account.uid} uid={account.uid}/>}<AccountMenu account={account} busy={authBusy} change={changeAccount} /></div>
    </div></header>
    <main className="shell planner-main">
      {authError && <p role="alert">{authError}</p>}
      {!authReady ? <p role="status">正在確認登入狀態…</p> : <>
        {dashboardVisited && <TripList key={`dashboard:${accountKey}`} active={!tripId} actionsTarget={dashboardActions} account={account} signIn={changeAccount} authBusy={authBusy} />}
        {lastTripId && <TripRoute key={`${lastTripId}:${accountKey}`} active={tripId === lastTripId} id={lastTripId} editMode={editMode} openSettings={openSettings} account={account} accountControl={{ account, busy: authBusy, change: changeAccount }} />}
      </>}
    </main>
  </>
}

function AccountMenu({account,busy,change}: AccountControl) {
  const [failed,setFailed] = useState(false)
  useEffect(()=>setFailed(false),[account?.photoURL])
  if (!sharedEnabled) return null
  return <TripToolbarMenu label="帳戶選單" icon={account?.photoURL && !failed ? <img className="account-avatar" src={account.photoURL} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(true)} /> : <UserCircle size={28} />}>
    {account && <p className="trip-menu-meta">{account.email}</p>}
    <button type="button" disabled={busy} onClick={()=>void change()}>{account?<><LogOut size={18}/>登出</>:<><LogIn size={18}/>使用 Google 登入</>}</button>
  </TripToolbarMenu>
}

function TripRoute({ active, id, editMode, openSettings, account, accountControl }: { active:boolean; id: string; editMode: boolean; openSettings:boolean; account: Editor | null; accountControl: AccountControl }) {
  const [trip, setTrip] = useState<Trip | null | undefined>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [member,setMember]=useState<TripMember|null|undefined>(undefined)
  useEffect(()=>account?.allowed?watchMember(id,account.uid,setMember):undefined,[id,account?.uid,account?.allowed])
  useEffect(() => {
    const timeout = window.setTimeout(() => setError(true), 10000)
    const stop = watchTrip(id, value => {
      window.clearTimeout(timeout)
      setTrip(value)
      setError(false)
    }, () => {
      window.clearTimeout(timeout)
      setTrip(undefined)
      setError(true)
    })
    return () => {
      window.clearTimeout(timeout)
      stop()
    }
  }, [id, attempt])
  if (!active) return null
  if (!sharedEnabled || error || trip === null) return <>
    <h1>無法開啟旅程</h1>
    <p>{trip === null ? '找不到這趟旅程。請向建立者確認連結。'
      : '請確認網路連線並重試，或請建立者確認旅程仍存在、分享權限已儲存。'}</p>
    <div className="actions">
      {sharedEnabled && <button className="button" type="button" onClick={() => {
        setTrip(undefined)
        setError(false)
        setAttempt(value => value + 1)
      }}>重新載入旅程</button>}
      <a className="map" href="#trips">回我的旅程</a>
    </div>
  </>
  if (!trip) return <div className="trip-loading" role="status"><p>正在載入旅程…</p><div aria-hidden="true" className="trip-loading-cover" />{[1,2,3].map(row => <div aria-hidden="true" className="trip-loading-row" key={row} />)}</div>
  const isOwner = !!account?.allowed && account.uid === trip.owner
  if (!isOwner && account?.allowed && member === undefined) return <p role="status">正在確認旅程權限…</p>
  if (!isOwner && trip.sharing === 'private' && !member) return <><h1>旅程存取權限已撤銷</h1><a className="map" href="#trips">回我的旅程</a></>
  return <TripWorkspace trip={trip} isOwner={isOwner} uid={account?.allowed ? account.uid : null} editMode={editMode} openSettings={openSettings} canEdit={isOwner || (!!account?.allowed && (member ? member.role === 'edit' : member === null && !trip.sharingVersion && trip.sharing === 'edit'))} member={member ?? null} accountControl={accountControl} />
}

function TripWorkspace({ trip, isOwner, uid, editMode, openSettings, canEdit, accountControl, member }: { trip: Trip; member: TripMember | null; isOwner: boolean; uid: string | null; editMode: boolean; openSettings:boolean; canEdit: boolean; accountControl: AccountControl }) {
  const guideKey = `trip-guide:${uid}:${trip.id}`
  const [savedGuide] = useState(() => {
    if (!canEdit || !uid) return null
    try {
      const saved = JSON.parse(sessionStorage.getItem(guideKey) || 'null') as Trip | null
      return saved?.id === trip.id && saved.owner === trip.owner ? saved : null
    } catch { return null }
  })
  const [draft, setDraft] = useState<Trip | null>(null)
  const [recovery, setRecovery] = useState(savedGuide)
  const [saveError, setSaveError] = useState('')
  const [guideUndo, setGuideUndo] = useState<{ days: TripDay[]; places: TripPlace[]; revision: number; resultKey: string; committed: boolean } | null>(null)
  const [savedAt, setSavedAt] = useState('')
  const saveInFlight = useRef(false)
  function clearGuideDraft() {
    try { sessionStorage.removeItem(guideKey) } catch { /* Storage may be disabled. */ }
  }
  const [committed, setCommitted] = useState<Trip | null>(null)
  const lastOwnCommit = useRef<Trip | null>(null)
  const [selected, setSelected] = useState(trip.days[0].id)
  const [saving, setSaving] = useState(false)
  const [pendingDayOrder, setPendingDayOrder] = useState<TripDay[] | null>(null)
  const [dayOrderMessage, setDayOrderMessage] = useState('')
  const [dayOrderUndo, setDayOrderUndo] = useState<{ids:string[]; revision:number} | null>(null)
  const dayOrderRequest = useRef(false)
  const [joinedNotice, setJoinedNotice] = useState(() => {
    try { return sessionStorage.getItem('trip-joined:'+uid+':'+trip.id) === 'edit' }
    catch { return false }
  })
  useEffect(() => {
    try { sessionStorage.removeItem('trip-joined:'+uid+':'+trip.id) } catch { /* Storage may be unavailable. */ }
  }, [uid, trip.id])
  const [notice, setNotice] = useState('')
  const [preparingCover, setPreparingCover] = useState(false)
  const [splitOpen,setSplitOpen]=useState(false)
  const [placeView, setPlaceView] = useState<string | null>(null)
  const [deletingTrip, setDeletingTrip] = useState(false)
  const [deleteTripError, setDeleteTripError] = useState('')
  const [newPlace, setNewPlace] = useState<{ place: TripPlace; stop?: TripStop; baseStop?: TripStop; dayId: string } | null>(null)
  const [newPlaceError, setNewPlaceError] = useState('')
  const [placeEditRequest,setPlaceEditRequest]=useState(0)
  const [guideFocusRequest,setGuideFocusRequest]=useState(0)
  const [editorTool, setEditorTool] = useState<'ai' | 'settings' | null>(openSettings && isOwner ? 'settings' : null)
  const editorDialog = useRef<HTMLDialogElement>(null)
  const editorSheet = useSheetGesture(editorDialog, () => closeDialog(editorDialog.current))
  useEffect(()=>{if(openSettings && isOwner && !recovery){setSplitOpen(false);setPlaceView(null);setEditorTool('settings');const frame=requestAnimationFrame(()=>{if(editorDialog.current&&!editorDialog.current.open)editorDialog.current.showModal()});return()=>cancelAnimationFrame(frame)}},[openSettings,isOwner,recovery])
  const tabScroll = useRef({ itinerary: 0, guide: 0, split: 0 })
  const [lastPlacement, setLastPlacement] = useState<{ dayId: string; stopId: string; createdPlace?: TripPlace; reason: string } | null>(null)
  const current = committed && committed.revision > trip.revision ? committed : trip
  const [nicknames, setNicknames] = useState<TripNicknames | null>(null)
  const [nicknameReadFailed, setNicknameReadFailed] = useState(false)
  const [nicknameRetry, setNicknameRetry] = useState(0)
  const canReadNicknames = !!accountControl.account?.allowed && (isOwner || !!member)
  useEffect(() => {
    if (canReadNicknames) return watchTripNicknames(trip.id, setNicknames, () => setNicknameReadFailed(true))
  }, [trip.id, canReadNicknames, nicknameRetry])
  const splitVisible=splitOpen && !!accountControl.account?.allowed && (isOwner || !!member)
  const isEditing = canEdit
  useEffect(()=>{if(!isOwner&&!member)setSplitOpen(false)},[isOwner,member])
  const activeDraft = isEditing ? draft : null
  const shown = activeDraft ?? (pendingDayOrder ? { ...current, days: pendingDayOrder } : current)
  const dayIndex = Math.max(0, shown.days.findIndex(day => day.id === selected))
  const day = shown.days[dayIndex]
  const conflict = !!activeDraft && activeDraft.revision < current.revision
  const dirty = !!activeDraft
  const canReorderDays = isEditing && !dirty && !saving && shown.days.length > 1
  const canUndoDayOrder = canReorderDays && dayOrderUndo?.revision === current.revision
  useEffect(() => {
    if (!dayOrderMessage || saving) return
    const timer = window.setTimeout(() => { setDayOrderMessage(''); setDayOrderUndo(null) }, 7000)
    return () => window.clearTimeout(timer)
  }, [dayOrderMessage, saving])
  const placedDay = shown.days.find(entry => entry.id === lastPlacement?.dayId)
  const placedStop = placedDay?.stops.find(stop => stop.id === lastPlacement?.stopId)
  useEffect(() => {
    if (!isEditing) {
      setDraft(null)
      setEditorTool(null)
      setLastPlacement(null)
    }
  }, [isEditing])
  useEffect(() => {
    if (!activeDraft) return
    try { sessionStorage.setItem(guideKey, JSON.stringify(activeDraft)) } catch { /* Storage may be disabled. */ }
  }, [activeDraft, guideKey])

  function discardDraft() {
    clearGuideDraft()
    setRecovery(null)
    setDraft(null)
    setLastPlacement(null)
    setSaveError('')
  }

  function canUndoGuide() {
    return !!guideUndo && canEdit && !recovery && !conflict && !saveInFlight.current && !pendingDayOrder &&
      guideUndo.committed === !dirty && current.revision === guideUndo.revision - (dirty ? 1 : 0) &&
      guideSnapshotKey(shown) === guideUndo.resultKey
  }

  function change(changes: Partial<Trip>) {
    if (recovery) return
    if (changes.days || changes.places) setGuideUndo(null)
    setNotice('')
    setSaveError('')
    const ownCommit = lastOwnCommit.current
    const base = ownCommit && ownCommit.revision > current.revision ? ownCommit : current
    setDraft(previous => ({ ...(previous ?? base), ...changes }))
  }
  function swipeDay(offset: number) {
    const target = shown.days[dayIndex + offset]
    if (target) setSelected(target.id)
  }
  function transferStop(stop: TripStop, targetId: string, position: number, copy: boolean) {
    const target = shown.days.find(entry => entry.id === targetId)
    if (!target || target.stops.length >= 40 || !day.stops.some(entry => entry.id === stop.id) || (!copy && targetId === day.id)) return
    const stops = [...target.stops]
    stops.splice(position, 0, copy ? {...stop, id: crypto.randomUUID()} : stop)
    change({days: shown.days.map(entry => entry.id === targetId ? {...entry, stops} : !copy && entry.id === day.id ? {...entry, stops: entry.stops.filter(item => item.id !== stop.id)} : entry)})
    setSelected(targetId)
  }
  function changeDay(next: TripDay) { change({ days: shown.days.map(item => item.id === day.id ? next : item) }) }
  function switchTab(guide: boolean) {
    const currentTab = splitOpen ? 'split' : placeView === null ? 'itinerary' : 'guide'
    const nextTab = guide ? 'guide' : 'itinerary'
    if (currentTab === nextTab) return
    tabScroll.current[currentTab] = window.scrollY
    transitionView(() => {setSplitOpen(false);setPlaceView(guide ? shown.places[0]?.id ?? '' : null)}, undefined, 'content',
      () => window.scrollTo({ top: tabScroll.current[nextTab], behavior: 'instant' }))
  }
  function openSplit() {
    if(splitOpen)return
    tabScroll.current[placeView===null?'itinerary':'guide']=window.scrollY
    transitionView(()=>setSplitOpen(true),undefined,'content',()=>window.scrollTo({top:tabScroll.current.split,behavior:'instant'}))
  }
  function openPlaces(id = shown.places[0]?.id ?? '') {
    if (placeView === null) tabScroll.current.itinerary = window.scrollY
    setSplitOpen(false)
    setPlaceView(id)
    if (id) setGuideFocusRequest(value=>value+1)
  }
  function editPlaceFromStop(id:string) {
    openPlaces(id)
    setPlaceEditRequest(value=>value+1)
  }
  function showGuideStop(dayId: string, stopId?: string) {
    setSelected(dayId)
    setPlaceView(null)
    window.requestAnimationFrame(() => {
      const stop = stopId ? document.getElementById(`trip-view-stop-${stopId}`) ?? document.getElementById(`trip-stop-${stopId}`)
        : document.querySelector<HTMLElement>('.planner-day')
      stop?.focus({ preventScroll: true })
      revealElement(stop ?? null, 'center')
    })
  }
  function addRecommendation(place: TripPlace, dayId: string) {
    const target = shown.days.find(entry => entry.id === dayId)
    if (!target || target.stops.length >= 40 || target.stops.some(stop => stop.placeId === place.id)) return
    const stop = { ...emptyStop(), title: place.name, location: place.address, placeId: place.id }
    change({ days: shown.days.map(entry => entry.id === dayId ? { ...entry, stops: [...entry.stops, stop] } : entry),
      places: shown.places.map(entry => entry.id === place.id ? { ...entry, guideKind: 'scheduled' } : entry) })
    showGuideStop(dayId, stop.id)
    setNotice('已將推薦加入行程。')
  }
  function changePlace(next: TripPlace) {
    change({ places: shown.places.map(place => {
      if (place.id !== next.id) return place
      const changedIdentity = place.name.trim() !== next.name.trim() || place.address.trim() !== next.address.trim()
      return changedIdentity && (place.guideStatus === 'confirmed' || place.researchSourceUrl || place.guideEvidence)
        ? { ...next, guideStatus: 'review', researchSourceUrl: '', guideEvidence: '' } : next
    }) })
  }
  function linkPlace(placeId: string, dayId: string, stopId: string) {
    if (!canEdit || !shown.places.some(place => place.id === placeId)) return
    change({ days: shown.days.map(item => item.id === dayId ? {
      ...item, stops: item.stops.map(stop => stop.id === stopId && !stop.placeId ? { ...stop, placeId } : stop),
    } : item) })
    showGuideStop(dayId, stopId)
  }
  function placeUses(id: string) {
    return shown.days.reduce((count, entry) => count + entry.stops.filter(stop => stop.placeId === id).length, 0)
  }
  function addPlace(stop?: TripStop, baseStop?: TripStop) {
    if (!canEdit || newPlace || shown.places.length >= maxTripPlaces) return
    const original = stop && placeLocation(stop)
    const place = { ...emptyPlace(), name: stop?.title.trim() ?? '', address: original?.address ?? '', mapUrl: original?.mapUrl ?? '' }
    if (stop && !day.stops.some(item => item.id === stop.id) && day.stops.length >= 40) return
    setNewPlaceError('')
    setNewPlace({ place, stop, baseStop, dayId: day.id })
    openPlaces(place.id)
    requestAnimationFrame(() => document.getElementById('guide-place-editor')?.scrollIntoView({ block: 'start' }))
  }
  function cancelNewPlace() {
    setPlaceView(newPlace?.stop ? null : shown.places[0]?.id ?? '')
    setNewPlace(null)
  }
  function saveNewPlace() {
    if (!newPlace || !canEdit || recovery) return
    if (conflict || shown.places.length >= maxTripPlaces) {
      setNewPlaceError(conflict ? '旅程已有更新。請先處理未儲存的修改。' : '旅程最多可新增 100 個地點。')
      return
    }
    const place = { ...newPlace.place, name: newPlace.place.name.trim() }
    if (!place.name || shown.places.some(item => item.id === place.id)) return
    if ((place.mapUrl.trim() && !mapsLink(place.mapUrl.trim())) ||
      (place.imageUrl.trim() && !httpsLink(place.imageUrl.trim())) ||
      (place.websiteUrl?.trim() && !httpsLink(place.websiteUrl.trim()))) {
      setNewPlaceError('請確認地圖連結來自 Google Maps，圖片與相關網址使用 HTTPS。')
      return
    }
    const target = shown.days.find(item => item.id === newPlace.dayId)
    const latestStop = target?.stops.find(item => item.id === newPlace.stop?.id)
    if (newPlace.stop && (!target || (newPlace.baseStop && !latestStop))) {
      setNewPlaceError('這個行程項目已移動或刪除。請取消並從最新行程重新操作。')
      return
    }
    const sourceStop = newPlace.baseStop && latestStop && newPlace.stop
      ? mergeStopForPlace(newPlace.baseStop, newPlace.stop, latestStop, place.id)
      : newPlace.stop
    if (sourceStop === null) {
      setNewPlaceError('旅伴已修改此次編輯的欄位或地點連結。請取消並從最新行程重新操作。')
      return
    }
    const linkedStop = sourceStop && { ...sourceStop, title: sourceStop.title.trim() || place.name, placeId: place.id }
    if (linkedStop && (!target || (target.stops.length >= 40 && !target.stops.some(item => item.id === linkedStop.id)))) return
    const days = linkedStop ? shown.days.map(entry => entry.id !== target?.id ? entry : {
      ...entry, stops: entry.stops.some(item => item.id === linkedStop.id)
        ? entry.stops.map(item => item.id === linkedStop.id ? linkedStop : item) : [...entry.stops, linkedStop],
    }) : shown.days
    change({ places: [...shown.places, place], days })
    setNewPlace(null)
    if (linkedStop && target) showGuideStop(target.id, linkedStop.id)
    else setPlaceView(place.id)
  }
  async function removePlace(place: TripPlace) {
    const uses = placeUses(place.id)
    const impact = uses ? `有 ${uses} 個行程項目使用這個地點，刪除後會保留項目和地址。
` : ''
    if (!await confirmAction(`${impact}刪除「${place.name || '未命名地點'}」？`)) return
    const places = shown.places.filter(entry => entry.id !== place.id)
    const days = shown.days.map(entry => ({ ...entry, stops: entry.stops.map(stop =>
      stop.placeId === place.id ? detachPlace(stop, place) : stop) }))
    change({ places, days })
    setPlaceView(places[0]?.id ?? '')
  }
  function addSuggestedPlace(suggestion: PlaceSuggestion) {
    const target = shown.days[suggestion.day]
    if (!target || target.stops.length >= 40) return
    const mapUrl = mapsLink(suggestion.mapLink)
    const existing = shown.places.find(place => (mapUrl && mapsLink(place.mapUrl) === mapUrl)
      || (place.name.trim().toLowerCase() === suggestion.title.trim().toLowerCase()
        && place.address.trim().toLowerCase() === suggestion.address.trim().toLowerCase()))
    const createdPlace = !existing && shown.places.length < maxTripPlaces
      ? { ...emptyPlace(), name: suggestion.title, address: suggestion.address, mapUrl } : undefined
    const place = existing ?? createdPlace
    const stop: TripStop = {
      ...emptyStop(), title: suggestion.title, time: suggestion.time, location: suggestion.address,
      ...(suggestion.category ? { category: suggestion.category } : {}),
      ...(place ? { placeId: place.id } : mapUrl ? { mapUrl } : {}),
    }
    const stops = [...target.stops]
    stops.splice(suggestion.before, 0, stop)
    change({
      days: shown.days.map(entry => entry.id === target.id ? { ...entry, stops } : entry),
      places: createdPlace ? [...shown.places, createdPlace] : shown.places,
    })
    setSelected(target.id)
    setLastPlacement({ dayId: target.id, stopId: stop.id, createdPlace, reason: suggestion.reason })
  }
  function showPlacement() {
    if (!placedDay) return
    setSelected(placedDay.id)
    const reveal = () => {
      setEditorTool(null)
      window.requestAnimationFrame(() => revealElement(document.getElementById(`trip-stop-${lastPlacement?.stopId}`), 'center'))
    }
    if (editorDialog.current?.open) closeDialog(editorDialog.current, reveal)
    else reveal()
  }
  function undoPlacement() {
    if (!lastPlacement || !placedStop) return
    const days = shown.days.map(entry => ({ ...entry, stops: entry.stops.filter(stop => stop.id !== lastPlacement.stopId) }))
    const created = lastPlacement.createdPlace
    const places = created && !days.some(entry => entry.stops.some(stop => stop.placeId === created.id))
      ? shown.places.filter(place => place.id !== created.id || Object.keys(created).some(key =>
        place[key as keyof TripPlace] !== created[key as keyof TripPlace])) : shown.places
    change({ days, places })
    setLastPlacement(null)
  }
  function addDay(insertAt: number) {
    if (saveInFlight.current || shown.days.length >= maxTripDays) return
    const next = emptyDay()
    const days = [...shown.days]
    days.splice(insertAt, 0, next)
    const endDate = tripDate(shown.startDate, days.length - 1)
    change({ days, ...(isOwner && shown.endDate && endDate > shown.endDate ? { endDate } : {}) })
    setSelected(next.id)
  }
  function moveDay(direction: number) {
    const target = dayIndex + direction
    if (target < 0 || target >= shown.days.length) return
    const days = [...shown.days]
    days.splice(dayIndex, 1)
    days.splice(target, 0, day)
    change({ days })
  }
  async function saveDayOrder(ids: string[], undo = false) {
    if (!canReorderDays || dayOrderRequest.current) return
    const byId = new Map(current.days.map(entry => [entry.id, entry]))
    if (ids.length !== byId.size || new Set(ids).size !== ids.length || ids.some(id => !byId.has(id))) return
    if (ids.every((id, index) => id === current.days[index].id)) return
    if (undo && !canUndoDayOrder) return
    const previousIds = current.days.map(entry => entry.id)
    const days = ids.map(id => byId.get(id)!)
    dayOrderRequest.current = true
    setDayOrderUndo(null)
    setDayOrderMessage('\u6b63\u5728\u5132\u5b58\u65e5\u671f\u9806\u5e8f\u2026')
    setPendingDayOrder(days)
    setSaving(true)
    try {
      const saved = await updateTrip({ ...current, days })
      lastOwnCommit.current = saved
      setCommitted(saved)
      if (!undo) setDayOrderUndo({ ids: previousIds, revision: saved.revision })
      setDayOrderMessage(undo ? '\u5df2\u5fa9\u539f\u884c\u7a0b\u9806\u5e8f' : '\u5df2\u8abf\u6574\u884c\u7a0b\u9806\u5e8f')
    } catch (error) {
      setDayOrderMessage(error instanceof Error && error.message === 'TRIP_CHANGED'
        ? '\u65c5\u7a0b\u5df2\u88ab\u66f4\u65b0\uff0c\u8acb\u91cd\u8a66\u6392\u5e8f\u3002'
        : '\u5132\u5b58\u5931\u6557\uff0c\u5df2\u6062\u5fa9\u539f\u9806\u5e8f\u3002')
    } finally {
      setPendingDayOrder(null)
      setSaving(false)
      dayOrderRequest.current = false
    }
  }
  function undoDayOrder() {
    if (dayOrderUndo && canUndoDayOrder) void saveDayOrder(dayOrderUndo.ids, true)
  }
  async function removeDay() {
    if (shown.days.length <= 1 || !await confirmAction(`刪除 Day ${dayIndex + 1} 和當天內容？`)) return
    const days = shown.days.filter(item => item.id !== day.id)
    setSelected(days[Math.min(dayIndex, days.length - 1)].id)
    change({ days })
  }
  async function removeTrip() {
    if (!isOwner || deletingTrip || !await confirmAction(`永久刪除「${current.title}」及全部行程？分享連結也會失效，這個動作無法復原。`)) return
    setDeletingTrip(true)
    setDeleteTripError('')
    try {
      await deleteTrip(current)
      window.location.hash = '#trips'
    } catch (error) {
      setDeleteTripError(error instanceof Error && error.message === 'TRIP_CHANGED'
        ? '旅程剛有更新，請確認新版後再刪除。' : '刪除失敗，請稍後再試。')
    } finally {
      setDeletingTrip(false)
    }
  }
  const datesChanged = shown.startDate !== current.startDate || shown.endDate !== current.endDate
  const scheduledDayCount = shown.endDate && !tripDateRangeError(shown.startDate, shown.endDate)
    ? tripDateRangeDays(shown.startDate, shown.endDate) : shown.days.length
  const previousDayCount = current.endDate && !tripDateRangeError(current.startDate, current.endDate)
    ? tripDateRangeDays(current.startDate, current.endDate) : current.days.length
  const shrinking = datesChanged && scheduledDayCount < previousDayCount
  const affectedDays = shrinking ? shown.days.slice(scheduledDayCount) : []

  function cancelDateChange() {
    change({ startDate: current.startDate, endDate: current.endDate })
  }

  async function save(confirmShrink = false) {
    if (!activeDraft || saveInFlight.current || conflict || preparingCover || recovery) return
    if (!activeDraft.title.trim() || activeDraft.days.some(entry => entry.stops.some(stop => !stop.title.trim()))) {
      setSaveError('請填寫旅程名稱，以及每個行程項目的名稱。')
      return
    }
    const dateError = tripDateRangeError(activeDraft.startDate, activeDraft.endDate)
    if (dateError) {
      setSaveError(dateError)
      return
    }
    if (datesChanged && scheduledDayCount > maxTripDays) {
      setSaveError('旅程最多可設定 60 天。')
      return
    }
    if (shrinking && !confirmShrink) return
    if (activeDraft.places.some(place => !place.name.trim() || (place.mapUrl.trim() && !mapsLink(place.mapUrl.trim()))
      || (place.imageUrl.trim() && !httpsLink(place.imageUrl.trim()))
      || (place.websiteUrl?.trim() && !httpsLink(place.websiteUrl.trim())))) {
      setSaveError('請填寫地點名稱，並確認地圖連結來自 Google Maps、圖片與相關網址以 HTTPS 開頭。')
      return
    }
    saveInFlight.current = true
    setSaving(true)
    setSaveError('')
    try {
      const places = activeDraft.places.map(place => ({
        ...place, name: place.name.trim(), address: place.address.trim(), mapUrl: place.mapUrl.trim(),
        imageUrl: place.imageUrl.trim(), photoSource: place.photoSource.trim(),
        description: place.description?.trim() ?? '', websiteUrl: place.websiteUrl?.trim() ?? '',
      }))
      const additions = datesChanged
        ? Array.from({ length: Math.max(0, scheduledDayCount - activeDraft.days.length) }, emptyDay)
        : []
      const days = additions.length ? [...activeDraft.days, ...additions] : activeDraft.days
      const persisted = await updateTrip({ ...activeDraft, days, places })
      const saved = parseTrip(persisted.id, persisted)
      setGuideUndo(previous => previous && previous.revision === saved.revision &&
        previous.resultKey === guideSnapshotKey(activeDraft)
        ? {
          ...previous,
          days: [...previous.days, ...additions],
          resultKey: guideSnapshotKey(saved),
          committed: true,
        }
        : previous)
      lastOwnCommit.current = saved
      setCommitted(saved)
      clearGuideDraft()
      setDraft(previous => {
        if (!previous || previous === activeDraft) return null
        const ids = new Set(previous.days.map(item => item.id))
        const generated = additions.filter(item => !ids.has(item.id))
        return {
          ...previous,
          days: generated.length ? [...previous.days, ...generated] : previous.days,
          revision: saved.revision,
        }
      })
      setSavedAt(new Intl.DateTimeFormat('zh-TW', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()))
    } catch (error) {
      setSaveError(error instanceof Error && error.message === 'TRIP_CHANGED'
        ? '有旅伴先儲存了。你可先下載純文字保留草稿，再放棄修改以查看新版。'
        : '儲存失敗，草稿仍保留在畫面上。')
    } finally {
      saveInFlight.current = false
      setSaving(false)
    }
  }
  const runAutosave = useEffectEvent(save)
  useEffect(() => {
    if (!activeDraft || saving || conflict || preparingCover || saveError || recovery || shrinking) return
    const timer = window.setTimeout(() => void runAutosave(), 650)
    return () => window.clearTimeout(timer)
  }, [activeDraft, saving, conflict, preparingCover, saveError, recovery, shrinking])
  function showEditorTool(tool: 'ai' | 'settings', focusSharing = false) {
    if (recovery) return
    setSplitOpen(false)
    setPlaceView(null)
    setEditorTool(tool)
    window.requestAnimationFrame(() => {
      if (editorDialog.current && !editorDialog.current.open) editorDialog.current.showModal()
      if (focusSharing) document.getElementById('trip-sharing')?.focus()
    })
  }
  function runExport(button: HTMLButtonElement, action: () => void) {
    const menu = button.closest('details')
    if (menu) {
      menu.open = false
      menu.querySelector('summary')?.focus()
    }
    action()
  }

  const saveStatus = <div className="trip-autosave">
    {conflict ? <><p role="status">有旅伴已更新，草稿尚未儲存。</p>
      <button className="map" type="button" onClick={discardDraft}>放棄草稿並使用最新版本</button></>
      : saveError ? <><p role="alert">{saveError}</p><button className="map" type="button" onClick={() => void save()}>儲存失敗，點此重試</button></>
      : <p role="status">{dirty ? '儲存中…' : savedAt ? `已儲存 ${savedAt}` : ''}</p>}
  </div>
  return <article className="trip-workspace" data-editing={isEditing}>
    <header className="trip-toolbar">
      <div className="trip-toolbar-inner">
        <a className="trip-tool-icon" href="#trips" aria-label="回我的旅程" title="回我的旅程"><ArrowLeft size={22} aria-hidden="true" /></a>
        <h1 title={shown.title || current.title}>{shown.title || current.title}</h1>
        <div className="trip-toolbar-actions">
          {accountControl.account?.allowed && <TripSharingNotifications key={accountControl.account.uid} uid={accountControl.account.uid}/>} 
          {accountControl.account?.allowed && (isOwner || member) && <TripCompanions trip={current} account={accountControl.account} owner={isOwner} member={member} nicknames={nicknames}
            retryNicknames={nicknameReadFailed ? () => {
              setNicknameReadFailed(false)
              setNicknameRetry(value => value + 1)
            } : undefined}/>}
          <AccountMenu {...accountControl} />
        </div>
      </div>
      <nav className="trip-section-nav" aria-label="旅程內容">
        <button type="button" className="map planner-secondary" aria-label="每日行程" aria-pressed={!splitVisible && placeView === null} onClick={() => switchTab(false)}><CalendarDays size={19} aria-hidden="true" />行程</button>
        <button type="button" className="map planner-secondary" aria-label="旅程背景資料" aria-pressed={!splitVisible && placeView !== null} onClick={() => switchTab(true)}><FileText size={19} aria-hidden="true" />資料</button>
        {accountControl.account?.allowed && (isOwner || member) && <button type="button" className="map planner-secondary split-nav-item" aria-label="分帳" aria-pressed={splitVisible} onClick={openSplit}><ReceiptText size={19} aria-hidden="true"/>分帳</button>}
        <TripToolbarMenu variant="more" label="更多旅程操作" icon={<><Ellipsis size={23} aria-hidden="true" /><span>更多</span></>}>
            {isOwner ? <button type="button" onClick={event=>runExport(event.currentTarget,()=>showEditorTool('settings',true))}><Share2 size={22}/>分享與權限</button> : null}
            <TripExportChoices onText={button => runExport(button, () => downloadTrip(shown))} onPrint={button => runExport(button, () => window.print())}/>
            <p className="trip-menu-meta">{shown.destination && <span>{shown.destination} ·</span>}{current.sharing === 'private' ? <Lock size={15} /> : <Share2 size={15} />}{current.sharingVersion===2?'具名成員與查看連結':sharingLabels[current.sharing]}</p>
            {isEditing && aiImportEnabled && <button type="button" onClick={event=>runExport(event.currentTarget,()=>showEditorTool('ai'))}><Sparkles size={17}/>AI 安排地點</button>}
            {isOwner && (isEditing
              ? <button type="button" onClick={event => runExport(event.currentTarget, () => {
                showEditorTool('settings', true)
              })}><Settings2 size={17} />旅程設定</button>
              : <a href={tripLink(current.id, true)}><Settings2 size={17} />編輯分享權限</a>)}
            {!isOwner && uid && (member || current.sharing !== 'private') && <FavoriteTripButton uid={uid} id={current.id} />}
            {current.id === hanoiTripId && <a href="#trip-info"><FileText size={17} />河內旅遊資料</a>}


        </TripToolbarMenu>
      </nav>
    </header>
    {dayOrderMessage && <div className="gesture-toast day-order-toast" role="status"><span>{dayOrderMessage}</span>{canUndoDayOrder && <button type="button" onClick={undoDayOrder}>復原</button>}</div>}
    {joinedNotice && <div className="panel actions" role="status">
      <span>你已加入「{current.title}」，身分是編輯者。</span>
      <button className="map" type="button" onClick={() => setJoinedNotice(false)}>關閉加入提示</button>
    </div>}
    {!openSettings && canReadNicknames && accountControl.account && (
      <TripNicknameSetup tripId={trip.id} account={accountControl.account} nicknames={nicknames}/>
    )}
    {isEditing && recovery && <section className="panel actions" aria-label="上次的草稿">
      <p>有上次未完成的草稿。</p>
      <button className="button" type="button" onClick={() => { setDraft(recovery); setRecovery(null) }}>繼續編輯</button>
      <button className="map" type="button" onClick={discardDraft}>放棄</button>
    </section>}
    {guideUndo && current.revision <= guideUndo.revision && <div className="gesture-toast" role="status">
      <span>已套用 AI 整理</span>
      <button type="button" disabled={!canUndoGuide()} onClick={() => {
        if (guideUndo && canUndoGuide()) change({ days: guideUndo.days, places: guideUndo.places })
      }}>復原</button>
    </div>}
    {isEditing && editorTool !== 'settings' && saveStatus}
    {notice && !dirty && <p role="status" className="trip-toolbar-notice">{notice}</p>}
    {splitVisible && accountControl.account && <SplitPanel trip={current} account={accountControl.account} canEdit={isOwner || member?.role=== 'edit'} nicknames={nicknames ?? noTripNicknames} dayIndex={dayIndex}/>}
    {!splitVisible && isEditing && <fieldset disabled={!!recovery} className="planner-edit">
      <div hidden={placeView === null}><PlacesPanel focusRequest={guideFocusRequest} editRequest={placeEditRequest} places={shown.places} selected={placeView ?? ''} days={shown.days} showStop={showGuideStop} select={setPlaceView} destination={shown.destination}
        editing={{ add: () => addPlace(), change: changePlace, remove: removePlace, count: placeUses, addRecommendation, linkPlace,
          draft: newPlace?.place, draftError: newPlaceError, changeDraft: place => setNewPlace(previous => previous && { ...previous, place }), cancelDraft: cancelNewPlace, saveDraft: saveNewPlace,
          applyGuide: (days, places, inputKey) => {
            if (!canEdit || recovery || conflict || saveInFlight.current || pendingDayOrder || inputKey !== guideSnapshotKey(shown)) return false
            change({ days, places })
            setGuideUndo({
              ...structuredClone({ days: shown.days, places: shown.places }),
              revision: current.revision + 1,
              resultKey: guideSnapshotKey({ days, places, destination: shown.destination }),
              committed: false,
            })
            return true
          } }} /></div>
      {placeView === null && <>
      <dialog ref={editorDialog} className="trip-edit-dialog motion-dialog trip-editor-tool-dialog" aria-label={editorTool === 'ai' ? 'AI 安排地點' : '旅程設定'} onCancel={event => {
        event.preventDefault()
        closeDialog(editorDialog.current)
      }} onClose={() => {if (shrinking) cancelDateChange();setEditorTool(null);if(openSettings)window.location.replace(tripLink(current.id))}} onClick={event => {
        if (event.target === event.currentTarget) closeDialog(editorDialog.current)
      }}>
      <div className="trip-editor-tools">
      <div className="gesture-tool-handle gesture-sheet-handle" aria-hidden="true" {...editorSheet} />
      <button className="trip-tool-close icon-button" type="button" aria-label="關閉編輯工具" onClick={() => closeDialog(editorDialog.current)}><X size={20} /></button>
      {aiImportEnabled && <div id="trip-editor-ai" hidden={editorTool !== 'ai'}><AiPlaceSchedule trip={shown} saving={saving} add={addSuggestedPlace}
        result={placedStop && lastPlacement && placedDay ? {
          title: placedStop.title, time: placedStop.time, day: shown.days.indexOf(placedDay) + 1,
          reason: lastPlacement.reason, show: showPlacement, undo: undoPlacement,
        } : undefined} /></div>}
      {isOwner && <div id="trip-editor-settings" hidden={editorTool !== 'settings'}><section className="panel trip-settings"><h2 className="trip-editor-tool-heading"><Settings2 size={20} aria-hidden="true" />旅程設定</h2>
      <TripSettingsFields value={shown} change={change} preparingCover={preparingCover} setPreparingCover={setPreparingCover}/>
      {shrinking && <section className="trip-autosave" aria-label="縮短日期影響預覽">
        <p>日期將縮短至 {scheduledDayCount} 天。以下天次保留在行程中，分帳日期維持原值。</p>
        <ul>{affectedDays.map((item, index) => <li key={item.id}>
          Day {scheduledDayCount + index + 1} · {tripDate(shown.startDate, scheduledDayCount + index)} · {item.stops.length} 個行程項目
          {item.lodging.trim() ? ' · 有住宿資料' : ''}{item.notes.trim() ? ' · 有備註' : ''}
        </li>)}</ul>
        <button className="map" type="button" disabled={saving} onClick={cancelDateChange}>取消日期變更</button>
      </section>}
      {saveStatus}
      <button className="button" type="button" disabled={!dirty || saving || conflict || preparingCover} onClick={() => void save(shrinking)}>
        <Save size={17} aria-hidden="true" />{saving ? '儲存中' : shrinking ? '確認縮短並保留資料' : '儲存旅程'}
      </button>
      {accountControl.account && <TripSharingSettings trip={current} account={accountControl.account} nicknames={nicknames ?? noTripNicknames}/>}
      <div className="actions">
        <button className="map planner-card-delete" type="button" disabled={saving || deletingTrip} onClick={() => void removeTrip()}><Trash2 size={17}/>刪除旅程</button>
        {deleteTripError && <p role="alert">{deleteTripError}</p>}
      </div></section></div>}
      </div></dialog>
      <section className="panel planner-day"><DaySwipeStage editable trip={shown} index={dayIndex} choose={swipeDay}>
        <DayCover day={day} index={dayIndex} startDate={shown.startDate} places={shown.places} total={shown.days.length} />
        <DayEditor direct={!editMode} key={day.id} days={shown.days} transfer={transferStop} navigation={<DayNavigation shown={shown} selected={day.id} choose={setSelected} reorder={canReorderDays ? ids => void saveDayOrder(ids) : undefined} editable addDay={() => addDay(shown.days.length)} orderMessage={dayOrderMessage} undoOrder={canUndoDayOrder ? undoDayOrder : undefined} ordering={!!pendingDayOrder} />} day={day} change={changeDay} places={shown.places} addPlace={addPlace} openPlace={openPlaces} editPlace={editPlaceFromStop} dayActions={<div className="actions planner-day-actions">
          <button className="map planner-secondary" type="button" disabled={shown.days.length >= maxTripDays} onClick={() => addDay(shown.days.length)}><Plus size={16} />新增一天</button>
          <button className="map planner-secondary" type="button" disabled={shown.days.length >= maxTripDays} onClick={() => addDay(dayIndex + 1)}>在這天後插入</button>
          <button className="icon-button" type="button" aria-label="將這天往前移" disabled={dayIndex === 0} onClick={() => moveDay(-1)}><ArrowUp size={17} /></button>
          <button className="icon-button" type="button" aria-label="將這天往後移" disabled={dayIndex === shown.days.length - 1} onClick={() => moveDay(1)}><ArrowDown size={17} /></button>
          <button className="icon-button" type="button" aria-label="刪除這天" data-confirm-delete disabled={shown.days.length <= 1} onClick={removeDay}><Trash2 size={17} /></button>
        </div>} />
      </DaySwipeStage></section>
      </>}
    </fieldset>}
    {!splitVisible && !isEditing && <>

      {placeView !== null ? <PlacesPanel focusRequest={guideFocusRequest} places={shown.places} selected={placeView} days={shown.days} showStop={showGuideStop} select={setPlaceView} /> : <>
        <div className="panel planner-day"><DaySwipeStage trip={shown} index={dayIndex} choose={swipeDay}><DayDetails day={day} index={dayIndex} startDate={shown.startDate} places={shown.places} total={shown.days.length} openPlace={openPlaces} navigation={<DayNavigation shown={shown} selected={day.id} choose={setSelected} />} /></DaySwipeStage></div>
      </>}
    </>}
    <div className="trip-print"><h1>{shown.title}</h1><p>{shown.destination}</p>
      {shown.days.map((entry, index) => <DayDetails key={entry.id} day={entry} index={index} startDate={shown.startDate} places={shown.places} />)}
    </div>
  </article>
}

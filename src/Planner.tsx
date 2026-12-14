import { useEffect, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, CalendarDays, ChevronDown, Download, Lock, Pencil, Plus, Printer, Save, Share2, Sparkles, Trash2 } from 'lucide-react'
import { sharedEnabled, signInEditor, signOutEditor, subscribeEditor, type Editor } from './sharedItinerary'
import {
  createTrip, deleteTrip, detachPlace, emptyDay, emptyPlace, emptyStop, hanoiTripId, httpsLink, mapsLink, maxTripPlaces,
  placeLocation, sharingLabels, tripDate, tripLink, tripShareLink, updateTrip, watchOwnedTrips, watchTrip,
  type Sharing, type Trip, type TripDay, type TripPlace, type TripStop,
} from './trips'
import { downloadTrip } from './tripExport'
import AiTripImport from './AiTripImport'
import { aiImportEnabled, type PlaceSuggestion } from './aiImport'
import AiPlaceSchedule from './AiPlaceSchedule'
import { FavoriteTripButton, FavoriteTrips } from './TripFavorites'
import { PlacePhoto, PlacesPanel } from './TripPlaces'
import { MapLink } from './components'
import { splitScheduleNotes } from './splitSchedule'

export default function Planner({ tripId, editMode }: { tripId: string | null; editMode: boolean }) {
  const [account, setAccount] = useState<Editor | null>(null)
  const [authReady, setAuthReady] = useState(!sharedEnabled)
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [hasDraft, setHasDraft] = useState(false)
  useEffect(() => subscribeEditor(editor => {
    setAccount(editor)
    setAuthReady(true)
  }, () => {
    setAuthError('無法確認 Google 帳號的編輯權限。')
    setAuthReady(true)
  }), [])
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [tripId])
  async function changeAccount() {
    if (account && hasDraft && !window.confirm('登出會放棄未儲存的旅程修改。要繼續嗎？')) return
    setAuthBusy(true)
    setAuthError('')
    try {
      if (account) await signOutEditor()
      else await signInEditor()
    } catch {
      setAuthError('Google 登入或登出未完成，請再試一次。')
    } finally {
      setAuthBusy(false)
    }
  }
  return <>
    <header className="site-header planner-header"><div className="shell header-inner">
      <a className="brand" href="#trips">我的旅程</a>
      <div className="actions">
        {account && <span className="planner-email">{account.email}</span>}
        {sharedEnabled && <button className="map" type="button" disabled={authBusy} onClick={() => void changeAccount()}>{account ? '登出' : '使用 Google 登入'}</button>}
      </div>
    </div></header>
    <main className="shell planner-main">
      {authError && <p role="alert">{authError}</p>}
      {!authReady ? <p role="status">正在確認登入狀態…</p> : tripId ? <TripRoute key={tripId + ':' + editMode + ':' + (account?.uid ?? 'guest')} id={tripId} editMode={editMode} account={account} onDirty={setHasDraft} /> : <TripList key={account?.uid ?? 'guest'} account={account} />}
    </main>
  </>
}

function TripList({ account }: { account: Editor | null }) {
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [title, setTitle] = useState('')
  const [panel, setPanel] = useState<'create' | 'import' | null>(null)
  const uid = account?.allowed ? account.uid : null
  useEffect(() => uid ? watchOwnedTrips(uid, setTrips, () => setError('無法讀取旅程。')) : undefined, [uid])
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!uid || !title.trim() || creating) return
    setCreating(true)
    setError('')
    try {
      window.location.hash = tripLink(await createTrip(uid, title), true)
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
      <h1>我的旅程</h1>
      {uid && <div className="actions">
        <button className="button" type="button" aria-expanded={panel === 'create'} aria-controls="new-trip-panel" onClick={() => setPanel(panel === 'create' ? null : 'create')}><Plus size={18} />新增旅程</button>
        {aiImportEnabled && <button className="map planner-secondary" type="button" aria-expanded={panel === 'import'} aria-controls="import-trip-panel" onClick={() => setPanel(panel === 'import' ? null : 'import')}><Sparkles size={17} />AI 匯入行程</button>}
      </div>}
    </div>
    {uid ? <div id="new-trip-panel" hidden={panel !== 'create'}><form className="panel planner-create" onSubmit={create}>
      <label>旅程名稱<input value={title} onChange={event => setTitle(event.target.value)} placeholder="例如：東京自由行" maxLength={100} required /></label>
      <button className="button" disabled={creating || !title.trim()}>{creating ? '建立中' : '建立旅程'}</button>
    </form></div> : <p>{sharedEnabled ? '使用 Google 登入即可建立旅程。' : '目前環境未啟用雲端旅程。'}</p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {uid && aiImportEnabled && <div id="import-trip-panel" hidden={panel !== 'import'}>
      <AiTripImport uid={uid} renderDay={(day, change) => <DayEditor day={day} change={change} />} />
    </div>}
    <div className="planner-list">
      <HanoiCard account={account} deleting={deleting} remove={remove} />
      {uid && (trips ?? []).filter(trip => trip.id !== hanoiTripId).map(trip => <TripCard key={trip.id} trip={trip} editable
        onDelete={() => void remove(trip)} deleting={deleting === trip.id} deleteDisabled={deleting !== null} />)}
    </div>
    {uid && <FavoriteTrips uid={uid} render={trip => <a className="planner-card-view" href={tripLink(trip.id)}>
      <span className="planner-card-icon"><CalendarDays size={24} /></span>
      <span><strong>{trip.title}</strong><small>{[trip.destination, trip.startDate, sharingLabels[trip.sharing]].filter(Boolean).join(' · ')}</small></span>
    </a>} />}
    {uid && !trips && !error && <p role="status">正在載入旅程…</p>}
  </>
}

function TripCard({ trip, editable, onDelete, deleting, deleteDisabled }: {
  trip: Trip; editable: boolean; onDelete?: () => void; deleting?: boolean; deleteDisabled?: boolean
}) {
  return <div className="panel planner-card">
    <a className="planner-card-view" href={tripLink(trip.id)}><span className="planner-card-icon"><CalendarDays size={24} /></span><span><strong>{trip.title}</strong><small>{[trip.destination, trip.startDate, `${trip.days.length} 天`].filter(Boolean).join(' · ')}</small><span className="planner-sharing">{sharingLabels[trip.sharing]}</span></span></a>
    {editable && <div className="planner-card-actions">
      <a className="map planner-secondary planner-card-edit" href={tripLink(trip.id, true)} aria-label={`編輯 ${trip.title}`}><Pencil size={16} />編輯</a>
      {onDelete && <button className="map planner-card-delete" type="button" disabled={deleteDisabled}
        aria-label={`刪除 ${trip.title}`} onClick={onDelete}><Trash2 size={16} />{deleting ? '刪除中' : '刪除'}</button>}
    </div>}
  </div>
}

function HanoiCard({ account, deleting, remove }: {
  account: Editor | null; deleting: string | null; remove: (trip: Trip) => Promise<void>
}) {
  const [trip, setTrip] = useState<Trip | null>(null)
  const uid = account?.uid
  useEffect(() => watchTrip(hanoiTripId, setTrip, () => setTrip(null)), [uid])
  if (trip) {
    const owner = !!account?.allowed && uid === trip.owner
    return <TripCard trip={trip} editable={owner || (!!account?.allowed && trip.sharing === 'edit')}
      onDelete={owner ? () => void remove(trip) : undefined} deleting={deleting === trip.id} deleteDisabled={deleting !== null} />
  }
  if (sharedEnabled) return null
  return <a className="panel planner-card" href="#itinerary"><CalendarDays size={24} /><span><strong>HANOI 2027</strong><small>河內 · 六天</small></span></a>
}

function TripRoute({ id, editMode, account, onDirty }: { id: string; editMode: boolean; account: Editor | null; onDirty: (value: boolean) => void }) {
  const [trip, setTrip] = useState<Trip | null>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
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
  if (!trip) return <p role="status">正在載入旅程…</p>
  const isOwner = !!account?.allowed && account.uid === trip.owner
  return <TripWorkspace trip={trip} isOwner={isOwner} uid={account?.allowed ? account.uid : null} editMode={editMode} canEdit={isOwner || (!!account?.allowed && trip.sharing === 'edit')} onDirty={onDirty} />
}

function TripWorkspace({ trip, isOwner, uid, editMode, canEdit, onDirty }: { trip: Trip; isOwner: boolean; uid: string | null; editMode: boolean; canEdit: boolean; onDirty: (value: boolean) => void }) {
  const [draft, setDraft] = useState<Trip | null>(null)
  const [committed, setCommitted] = useState<Trip | null>(null)
  const [selected, setSelected] = useState(trip.days[0].id)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [shareLink, setShareLink] = useState('')
  const [placeView, setPlaceView] = useState<string | null>(null)
  const [lastPlacement, setLastPlacement] = useState<{ dayId: string; stopId: string; createdPlace?: TripPlace; reason: string } | null>(null)
  const current = committed && committed.revision > trip.revision ? committed : trip
  const isEditing = canEdit && editMode
  const activeDraft = isEditing ? draft : null
  const shown = activeDraft ?? current
  const dayIndex = Math.max(0, shown.days.findIndex(day => day.id === selected))
  const day = shown.days[dayIndex]
  const conflict = !!activeDraft && activeDraft.revision < current.revision
  const dirty = !!activeDraft
  const placedDay = activeDraft?.days.find(entry => entry.id === lastPlacement?.dayId)
  const placedStop = placedDay?.stops.find(stop => stop.id === lastPlacement?.stopId)
  useEffect(() => { onDirty(dirty); return () => onDirty(false) }, [dirty, onDirty])
  useEffect(() => {
    if (!dirty) return
    const prevent = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', prevent)
    function restoreRoute() {
      const expected = tripLink(current.id, true)
      if (window.location.hash !== expected && !window.confirm('放棄未儲存的旅程修改？')) {
        window.history.replaceState(null, '', expected)
      }
    }
    window.addEventListener('hashchange', restoreRoute)
    return () => {
      window.removeEventListener('beforeunload', prevent)
      window.removeEventListener('hashchange', restoreRoute)
    }
  }, [dirty, current.id])

  function change(changes: Partial<Trip>) {
    setNotice('')
    setDraft(previous => ({ ...(previous ?? current), ...changes }))
  }
  function changeDay(next: TripDay) { change({ days: shown.days.map(item => item.id === day.id ? next : item) }) }
  function openPlaces(id = shown.places[0]?.id ?? '') {
    setPlaceView(id)
    if (id) window.requestAnimationFrame(() => {
      const card = document.getElementById(`trip-guide-place-${id}`)
      card?.focus({ preventScroll: true })
      card?.scrollIntoView({ block: 'nearest' })
    })
  }
  function showGuideStop(dayId: string, stopId: string) {
    setSelected(dayId)
    setPlaceView(null)
    window.requestAnimationFrame(() => {
      const stop = document.getElementById(`trip-view-stop-${stopId}`)
      stop?.focus({ preventScroll: true })
      stop?.scrollIntoView({ block: 'center' })
    })
  }
  function changePlace(next: TripPlace) {
    change({ places: shown.places.map(place => place.id === next.id ? next : place) })
  }
  function placeUses(id: string) {
    return shown.days.reduce((count, entry) => count + entry.stops.filter(stop => stop.placeId === id).length, 0)
  }
  function addPlace(stop?: TripStop) {
    if (shown.places.length >= maxTripPlaces) return
    const original = stop && placeLocation(stop)
    const place = { ...emptyPlace(), name: stop?.title.trim() ?? '', address: original?.address ?? '', mapUrl: original?.mapUrl ?? '' }
    const days = stop ? shown.days.map(entry => entry.id === day.id
      ? { ...entry, stops: entry.stops.map(item => item.id === stop.id ? { ...item, placeId: place.id } : item) } : entry) : shown.days
    change({ places: [...shown.places, place], days })
    openPlaces(place.id)
  }
  function removePlace(place: TripPlace) {
    const uses = placeUses(place.id)
    const impact = uses ? `有 ${uses} 個行程項目使用這個地點，刪除後會保留項目和地址。
` : ''
    if (!window.confirm(`${impact}刪除「${place.name || '未命名地點'}」？`)) return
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
    window.requestAnimationFrame(() => document.getElementById(`trip-stop-${lastPlacement?.stopId}`)?.scrollIntoView({ block: 'center' }))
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
    if (shown.days.length >= 60) return
    const next = emptyDay()
    const days = [...shown.days]
    days.splice(insertAt, 0, next)
    change({ days })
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
  function removeDay() {
    if (shown.days.length <= 1 || !window.confirm(`刪除 Day ${dayIndex + 1} 和當天內容？`)) return
    const days = shown.days.filter(item => item.id !== day.id)
    setSelected(days[Math.min(dayIndex, days.length - 1)].id)
    change({ days })
  }
  async function save() {
    if (!activeDraft || saving || conflict) return
    if (!activeDraft.title.trim() || activeDraft.days.some(entry => entry.stops.some(stop => !stop.title.trim()))) {
      setNotice('請填寫旅程名稱，以及每個行程項目的名稱。')
      return
    }
    if (activeDraft.places.some(place => !place.name.trim() || (place.mapUrl.trim() && !mapsLink(place.mapUrl.trim()))
      || (place.imageUrl.trim() && !httpsLink(place.imageUrl.trim()))
      || (place.websiteUrl?.trim() && !httpsLink(place.websiteUrl.trim())))) {
      setNotice('請填寫地點名稱，並確認地圖連結來自 Google Maps、圖片與相關網址以 HTTPS 開頭。')
      return
    }
    setSaving(true)
    setNotice('')
    try {
      const places = activeDraft.places.map(place => ({
        ...place, name: place.name.trim(), address: place.address.trim(), mapUrl: place.mapUrl.trim(),
        imageUrl: place.imageUrl.trim(), photoSource: place.photoSource.trim(),
        description: place.description?.trim() ?? '', websiteUrl: place.websiteUrl?.trim() ?? '',
      }))
      const saved = await updateTrip({ ...activeDraft, places })
      setCommitted(saved)
      setDraft(null)
      setLastPlacement(null)
      setNotice('旅程已儲存。')
    } catch (error) {
      setNotice(error instanceof Error && error.message === 'TRIP_CHANGED'
        ? '有旅伴先儲存了。你可先下載純文字保留草稿，再放棄修改以查看新版。'
        : '儲存失敗，草稿仍保留在畫面上。')
    } finally {
      setSaving(false)
    }
  }
  async function copyLink() {
    const link = tripShareLink(current.id)
    try {
      await navigator.clipboard.writeText(link)
      setShareLink('')
      setNotice('分享連結已複製。')
    } catch {
      setShareLink(link)
    }
  }
  function runExport(button: HTMLButtonElement, action: () => void) {
    const menu = button.closest('details')
    if (menu) {
      menu.open = false
      menu.querySelector('summary')?.focus()
    }
    action()
  }

  const saveStatus = conflict ? '有旅伴已更新，請先保留草稿。'
    : saving ? '正在儲存…' : notice || (dirty ? '有未儲存變更' : '所有變更已儲存')
  const sharingLabel = <>{current.sharing === 'private' ? <Lock size={15} /> : <Share2 size={15} />}{sharingLabels[current.sharing]}</>

  return <article className="trip-workspace" data-editing={isEditing}>
    <a className="map" href="#trips" onClick={event => {
      if (dirty && !window.confirm('放棄未儲存的旅程修改？')) event.preventDefault()
      else if (dirty) setDraft(null)
    }}>回我的旅程</a>
    <div className="trip-heading">
      <div className="trip-heading-title"><h1>{shown.title || current.title}</h1>
        <span className="trip-mode">{isEditing ? '編輯模式' : '查看模式'}</span>
      </div>
      <div className="actions trip-heading-meta">
        {shown.destination && <p>{shown.destination}</p>}
        {isOwner ? isEditing
          ? <button type="button" className="planner-sharing" title="前往分享權限" onClick={() => document.getElementById('trip-sharing')?.focus()}>{sharingLabel}<ChevronDown size={13} /></button>
          : <a className="planner-sharing" href={tripLink(current.id, true)} title="編輯分享權限">{sharingLabel}<ChevronDown size={13} /></a>
          : <span className="planner-sharing">{sharingLabel}</span>}
      </div>
    </div>
    {current.id === hanoiTripId && <a className="map" href="#trip-info">河內旅遊資料</a>}
    <div className="actions trip-export">
      {canEdit && !isEditing && <a className="button" href={tripLink(current.id, true)}><Pencil size={16} />編輯旅程</a>}
      {isEditing && <a className="map planner-secondary" href={tripLink(current.id)}>查看旅程</a>}
      <details className="trip-export-menu" onKeyDown={event => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return
        event.currentTarget.open = false
        event.currentTarget.querySelector('summary')?.focus()
      }}>
        <summary className="map planner-secondary"><Download size={17} />匯出<ChevronDown size={15} /></summary>
        <div className="trip-export-options">
          <button type="button" onClick={event => runExport(event.currentTarget, () => downloadTrip(shown))}><Download size={17} />下載純文字</button>
          <button type="button" onClick={event => runExport(event.currentTarget, () => window.print())}><Printer size={17} />列印或另存 PDF</button>
        </div>
      </details>
      {!isEditing && !isOwner && uid && current.sharing !== 'private' && <FavoriteTripButton uid={uid} id={current.id} />}
      {current.sharing !== 'private' && <button className="map planner-secondary" type="button" onClick={() => void copyLink()}><Share2 size={16} />複製分享連結</button>}
    </div>
    <nav className="trip-section-nav" aria-label="旅程內容">
      <button type="button" className="map planner-secondary" aria-pressed={placeView === null} onClick={() => setPlaceView(null)}>每日行程</button>
      <button type="button" className="map planner-secondary" aria-pressed={placeView !== null} onClick={() => setPlaceView(shown.places[0]?.id ?? '')}>旅程背景資料</button>
    </nav>
    {shareLink && <label className="planner-field">分享連結<input readOnly value={shareLink} onFocus={event => event.target.select()} /></label>}
    {isEditing && <fieldset disabled={saving} className="planner-edit">
      {placeView !== null ? <PlacesPanel places={shown.places} selected={placeView} days={shown.days} showStop={showGuideStop} select={setPlaceView} destination={shown.destination}
        editing={{ add: () => addPlace(), change: changePlace, remove: removePlace, count: placeUses,
          applyGuide: (days, places) => {
            change({ days, places })
            if (!placeView) setPlaceView(places[0]?.id ?? '')
          } }} /> : <>
      {aiImportEnabled && <AiPlaceSchedule trip={shown} saving={saving} add={addSuggestedPlace}
        result={placedStop && lastPlacement && placedDay ? {
          title: placedStop.title, time: placedStop.time, day: shown.days.indexOf(placedDay) + 1,
          reason: lastPlacement.reason, show: showPlacement, undo: undoPlacement,
        } : undefined} />}
      {isOwner && <div className="panel form-grid">
        <label>旅程名稱<input maxLength={100} value={shown.title} onChange={event => change({ title: event.target.value })} /></label>
        <label>目的地<input maxLength={100} value={shown.destination} onChange={event => change({ destination: event.target.value })} /></label>
        <label>出發日期<input type="date" value={shown.startDate} onChange={event => change({ startDate: event.target.value })} /></label>
        <label>分享權限<select id="trip-sharing" value={shown.sharing} onChange={event => change({ sharing: event.target.value as Sharing })}>{Object.entries(sharingLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {shown.sharing !== current.sharing && <p className="wide">儲存後會套用新的分享權限。</p>}
      </div>}
      <DayNavigation shown={shown} selected={day.id} choose={setSelected} />
      <section className="panel planner-day">
        <h2>Day {dayIndex + 1}{tripDate(shown.startDate, dayIndex) && ' · ' + tripDate(shown.startDate, dayIndex)}</h2>
        <div className="actions planner-day-actions">
          <button className="map planner-secondary" type="button" disabled={shown.days.length >= 60} onClick={() => addDay(shown.days.length)}><Plus size={16} />新增一天</button>
          <button className="map planner-secondary" type="button" disabled={shown.days.length >= 60} onClick={() => addDay(dayIndex + 1)}>在這天後插入</button>
          <button className="icon-button" type="button" aria-label="將這天往前移" disabled={dayIndex === 0} onClick={() => moveDay(-1)}><ArrowUp size={17} /></button>
          <button className="icon-button" type="button" aria-label="將這天往後移" disabled={dayIndex === shown.days.length - 1} onClick={() => moveDay(1)}><ArrowDown size={17} /></button>
          <button className="icon-button" type="button" aria-label="刪除這天" disabled={shown.days.length <= 1} onClick={removeDay}><Trash2 size={17} /></button>
        </div>
        <DayEditor day={day} change={changeDay} places={shown.places} addPlace={addPlace} openPlace={openPlaces} />
      </section>
      </>}
      <div className="planner-save-dock">
        <div className="shell planner-save">
          <p role="status" className="planner-save-status" data-dirty={dirty}>{saveStatus}</p>
          <div className="actions">
            {dirty && <button className="map planner-secondary" type="button" onClick={() => {
              if (window.confirm('放棄未儲存的旅程修改？')) { setDraft(null); setLastPlacement(null); setNotice('') }
            }}>放棄修改</button>}
            <button className="button" type="button" disabled={!dirty || conflict} onClick={() => void save()}><Save size={17} />{saving ? '儲存中' : '儲存旅程'}</button>
          </div>
        </div>
      </div>
    </fieldset>}
    {!isEditing && <>
      {current.sharing === 'edit' && !canEdit && <p>使用 Google 登入即可共編。</p>}
      {placeView !== null ? <PlacesPanel places={shown.places} selected={placeView} days={shown.days} showStop={showGuideStop} select={setPlaceView} /> : <>
        <DayNavigation shown={shown} selected={day.id} choose={setSelected} />
        <div className="panel planner-day"><DayDetails day={day} index={dayIndex} startDate={shown.startDate} places={shown.places} openPlace={openPlaces} /></div>
      </>}
    </>}
    {!isEditing && notice && <p role="status">{notice}</p>}
    <div className="trip-print"><h1>{shown.title}</h1><p>{shown.destination}</p>
      {shown.days.map((entry, index) => <DayDetails key={entry.id} day={entry} index={index} startDate={shown.startDate} places={shown.places} />)}
    </div>
  </article>
}

function DayNavigation({ shown, selected, choose }: { shown: Trip; selected: string; choose: (id: string) => void }) {
  const selectedId = shown.days.find(day => day.id === selected)?.id ?? shown.days[0].id
  return <div className="planner-dates" data-compact={shown.days.length <= 6} role="group" aria-label="選擇旅程天數">
    {shown.days.map((day, index) => <button key={day.id} type="button" aria-pressed={selectedId === day.id} onClick={() => {
      choose(day.id)
      if (window.matchMedia('(max-width: 39.999rem)').matches) {
        window.requestAnimationFrame(() => document.querySelector('.planner-day')?.scrollIntoView({ block: 'start' }))
      }
    }}>
      Day {index + 1}<small>{tripDate(shown.startDate, index).slice(5).replace('-', '/')}</small>
    </button>)}
  </div>
}

function DayEditor({ day, change, places, addPlace, openPlace }: {
  day: TripDay; change: (day: TripDay) => void; places?: TripPlace[]
  addPlace?: (stop: TripStop) => void; openPlace?: (id: string) => void
}) {
  const { notes, additions } = splitScheduleNotes(day.notes, day.stops, 40)
  function editStop(id: string, values: Partial<TripStop>) {
    change({ ...day, stops: day.stops.map(stop => stop.id === id ? { ...stop, ...values } : stop) })
  }
  function moveStop(index: number, offset: number) {
    const stops = [...day.stops]
    const [stop] = stops.splice(index, 1)
    stops.splice(index + offset, 0, stop)
    change({ ...day, stops })
  }
  return <>
    <div className="form-grid">
      <label className="wide">當日標題<input maxLength={120} value={day.title} onChange={e => change({ ...day, title: e.target.value })} /></label>
      <label className="wide">住宿<textarea maxLength={1000} value={day.lodging} onChange={e => change({ ...day, lodging: e.target.value })} /></label>
      <label className="wide">備註<textarea maxLength={2000} value={day.notes} onChange={e => change({ ...day, notes: e.target.value })} /></label>
      {additions.length > 0 && <div className="wide"><button className="map" type="button" onClick={() => change({
        ...day,
        notes,
        stops: [...day.stops, ...additions.map(stop => ({ ...stop, id: crypto.randomUUID() }))],
      })}>將備註中的 {additions.length} 個時段轉成行程項目</button></div>}
    </div>
    <h3>行程項目</h3>
    <ol className="edit-stops">{day.stops.map((stop, index) => <li key={stop.id} id={`trip-stop-${stop.id}`}>
      <div className="edit-stop-header"><strong>第 {index + 1} 項</strong><div className="actions">
        <button className="icon-button" type="button" aria-label={`上移項目 ${index + 1}`} disabled={index === 0} onClick={() => moveStop(index, -1)}><ArrowUp size={16} /></button>
        <button className="icon-button" type="button" aria-label={`下移項目 ${index + 1}`} disabled={index === day.stops.length - 1} onClick={() => moveStop(index, 1)}><ArrowDown size={16} /></button>
        <button className="icon-button" type="button" aria-label={`刪除項目 ${index + 1}`} onClick={() => change({ ...day, stops: day.stops.filter(item => item.id !== stop.id) })}><Trash2 size={16} /></button>
      </div></div>
      <div className="form-grid">
        <label>項目名稱<input maxLength={120} value={stop.title} onChange={e => editStop(stop.id, { title: e.target.value })} /></label>
        <label>時間<input maxLength={60} value={stop.time} onChange={e => editStop(stop.id, { time: e.target.value })} /></label>
        {places && <div className="wide actions">
          <label>地點資料<select value={places.some(place => place.id === stop.placeId) ? stop.placeId : ''} onChange={e => {
            const previous = places.find(place => place.id === stop.placeId)
            const next = e.target.value
            change({ ...day, stops: day.stops.map(item => item.id !== stop.id ? item
              : next ? { ...item, placeId: next } : previous ? detachPlace(item, previous) : item) })
          }}>
            <option value="">使用文字地點</option>
            {places.map(place => <option key={place.id} value={place.id}>{place.name || '未命名地點'}</option>)}
          </select></label>
          {stop.placeId && places.some(place => place.id === stop.placeId)
            ? <button type="button" className="map planner-secondary" onClick={() => openPlace?.(stop.placeId!)}>編輯地點資料</button>
            : <button type="button" className="map planner-secondary" onClick={() => addPlace?.(stop)} disabled={places.length >= maxTripPlaces}>新增地點資料</button>}
        </div>}
        {!places?.some(place => place.id === stop.placeId) && <label className="wide">地點<input maxLength={160} value={stop.location} onChange={e => editStop(stop.id, { location: e.target.value })} /></label>}
        <label className="wide">項目備註<textarea maxLength={600} value={stop.note} onChange={e => editStop(stop.id, { note: e.target.value })} /></label>
      </div>
    </li>)}</ol>
    <button className="map planner-secondary" type="button" disabled={day.stops.length >= 40} onClick={() => change({ ...day, stops: [...day.stops, emptyStop()] })}><Plus size={16} />新增行程項目</button>
  </>
}

function DayDetails({ day, index, startDate, places, openPlace }: {
  day: TripDay; index: number; startDate: string; places: TripPlace[]; openPlace?: (id: string) => void
}) {
  return <section className="planner-day-details">
    <h2>{[`Day ${index + 1}`, tripDate(startDate, index), day.title].filter(Boolean).join(' · ')}</h2>
    {day.stops.length ? <ol className="planner-timeline">{day.stops.map(stop => {
      const place = places.find(entry => entry.id === stop.placeId)
      const { address, mapUrl, query } = placeLocation(stop, place)
      return <li key={stop.id} id={openPlace ? `trip-view-stop-${stop.id}` : undefined} tabIndex={openPlace ? -1 : undefined}>
        {stop.time && <span className="planner-stop-time">{stop.time}</span>}
        <div className="planner-stop-content">
          <div className="trip-stop-summary">
            <div><strong>{stop.title}</strong>
              {address && <p>{address}</p>}{stop.note && <p>{stop.note}</p>}
              <div className="actions">
                {place && openPlace && <button className="map" type="button" onClick={() => openPlace(place.id)}>看介紹</button>}
                {(query || mapUrl) && <MapLink query={query} url={mapUrl} />}
              </div>
            </div>
            {place && <PlacePhoto place={place} />}
          </div>
        </div>
      </li>
    })}</ol> : <p>尚未安排活動。</p>}
    {day.lodging && <><h3>住宿</h3><p>{day.lodging}</p></>}
    {day.notes && <><h3>備註</h3><p>{day.notes}</p></>}
  </section>
}

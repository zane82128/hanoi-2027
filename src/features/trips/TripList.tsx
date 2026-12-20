import { useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { sharedEnabled, type Editor } from '../../services/sharedItinerary'
import { createTrip, deleteTrip, hanoiTripId, sharingLabels, tripLink, watchOwnedTrips, watchTrip, type Trip } from './trips'
import { FavoriteTrips } from './TripFavorites'
import AiTripImport from '../ai/AiTripImport'
import { aiImportEnabled } from '../../services/aiImport'
import { DayEditor } from './TripDays'

export default function TripList({ account }: { account: Editor | null }) {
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
    {uid ? <div id="new-trip-panel" className="motion-panel" data-expanded={panel === 'create'} inert={panel !== 'create'} aria-hidden={panel !== 'create'}><div><form className="panel planner-create" onSubmit={create}>
      <label>旅程名稱<input value={title} onChange={event => setTitle(event.target.value)} placeholder="例如：東京自由行" maxLength={100} required /></label>
      <button className="button" disabled={creating || !title.trim()}>{creating ? '建立中' : '建立旅程'}</button>
    </form></div></div> : <p>{sharedEnabled ? '使用 Google 登入即可建立旅程。' : '目前環境未啟用雲端旅程。'}</p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {uid && aiImportEnabled && <div id="import-trip-panel" className="motion-panel" data-expanded={panel === 'import'} inert={panel !== 'import'} aria-hidden={panel !== 'import'}><div>
      <AiTripImport uid={uid} renderDay={(day, change) => <DayEditor key={day.id} day={day} change={change} />} />
    </div></div>}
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


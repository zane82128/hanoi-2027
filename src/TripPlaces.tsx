import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Plus, Sparkles, Trash2 } from 'lucide-react'
import { aiImportEnabled, researchPlace } from './aiImport'
import { MapLink } from './components'
import TripGuideResearch from './TripGuideResearch'
import { httpsLink, mapsLink, maxTripPlaces, placeCategories, type TripDay, type TripPlace } from './trips'

export function PlacePhoto({ place }: { place: TripPlace }) {
  const src = httpsLink(place.imageUrl)
  return src ? <Photo key={src} src={src} place={place} /> : null
}

function Photo({ src, place }: { src: string; place: TripPlace }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <span className="trip-place-photo-missing">照片無法載入</span>
  return <figure className="trip-place-photo">
    <img src={src} alt={place.name || '地點照片'} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      onError={() => setFailed(true)} />
    {place.photoSource && <figcaption>{httpsLink(place.photoCreditUrl)
      ? <a href={httpsLink(place.photoCreditUrl)} target="_blank" rel="noreferrer">{place.photoSource}</a>
      : place.photoSource}</figcaption>}
  </figure>
}

export function PlacesPanel({ places, selected, select, days, showStop, editing, destination = '' }: {
  places: TripPlace[]; selected: string; select: (id: string) => void; destination?: string
  days: TripDay[]; showStop: (dayId: string, stopId: string) => void
  editing?: { add: () => void; change: (place: TripPlace) => void; remove: (place: TripPlace) => void; count: (id: string) => number
    applyGuide: (days: TripDay[], places: TripPlace[]) => void }
}) {
  const place = places.find(entry => entry.id === selected)
  return <section className="panel trip-places" aria-labelledby="trip-guide-heading">
    <div className="actions trip-places-heading">
      <h2 id="trip-guide-heading">旅程背景資料</h2>
      {editing && <button type="button" className="button" onClick={editing.add} disabled={places.length >= maxTripPlaces}><Plus size={17} />新增地點</button>}
    </div>
    {editing && <TripGuideResearch days={days} places={places} destination={destination} apply={editing.applyGuide} />}
    {!places.length && <p>{editing ? '新增景點或餐廳，或從每日行程連結已有的項目。' : '這趟旅程還沒有景點或餐廳介紹。'}</p>}
    {!editing && places.length > 0 && <div className="trip-guide-grid">
      {places.map(entry => <GuideCard key={entry.id} place={entry} days={days} showStop={showStop} />)}
    </div>}
    {editing && places.length > 0 && <ul className="trip-places-list">
      {places.map(entry => <li key={entry.id}>
        <button type="button" className="map planner-secondary" aria-pressed={entry.id === selected}
          onClick={() => select(entry.id)}>{entry.name || '未命名地點'}</button>
      </li>)}
    </ul>}
    {editing && place && <div className="trip-place-detail">
      <PlacePhoto place={place} />
      <div className="form-grid">
        <label>地點名稱<input maxLength={120} value={place.name} onChange={e => editing.change({ ...place, name: e.target.value })} /></label>
        <label>類別<select value={place.category} onChange={e => editing.change({ ...place, category: e.target.value as TripPlace['category'] })}>
          {Object.entries(placeCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        {aiImportEnabled && <PlaceResearch key={place.id} place={place} change={editing.change} />}
        <label className="wide">簡短介紹<textarea maxLength={1200} value={place.description ?? ''}
          onChange={e => editing.change({ ...place, description: e.target.value })} /></label>
        <label className="wide">相關網址<input type="url" maxLength={2048} value={place.websiteUrl ?? ''}
          onChange={e => editing.change({ ...place, websiteUrl: e.target.value })} /></label>
        <label className="wide">地址<input maxLength={160} value={place.address} onChange={e => editing.change({ ...place, address: e.target.value })} /></label>
        <label className="wide">Google Maps 連結<input type="url" maxLength={2048} value={place.mapUrl} onChange={e => editing.change({ ...place, mapUrl: e.target.value })} /></label>
        <label className="wide">圖片網址<input type="url" maxLength={2048} value={place.imageUrl} onChange={e => editing.change({ ...place, imageUrl: e.target.value, photoCreditUrl: '', photoSource: place.photoCreditUrl ? '' : place.photoSource })} /></label>
        <label className="wide">照片來源<input maxLength={160} value={place.photoSource} onChange={e => editing.change({ ...place, photoSource: e.target.value })} /></label>
        <div className="wide actions">
          {(place.name.trim() || mapsLink(place.mapUrl)) && <MapLink query={[place.name, place.address].filter(Boolean).join(' ')} url={place.mapUrl} />}
          <button type="button" className="map planner-card-delete" onClick={() => editing.remove(place)}><Trash2 size={16} />刪除地點</button>
          {editing.count(place.id) > 0 && <span>{editing.count(place.id)} 個行程項目使用此地點</span>}
        </div>
      </div>
    </div>}
  </section>
}

function GuideCard({ place, days, showStop }: { place: TripPlace; days: TripDay[]; showStop: (dayId: string, stopId: string) => void }) {
  const website = httpsLink(place.websiteUrl)
  const researchSource = httpsLink(place.researchSourceUrl)
  return <article id={`trip-guide-place-${place.id}`} className="trip-guide-card" tabIndex={-1}>
    <PlacePhoto place={place} />
    <div className="trip-guide-copy">
      <span className="trip-guide-category">{placeCategories[place.category]}</span>
      <h3>{place.name}</h3>
      {typeof place.description === 'string' && place.description && <p className="trip-guide-description">{place.description}</p>}
      {place.address && <p>{place.address}</p>}
      <div className="actions">
        <MapLink query={[place.name, place.address].filter(Boolean).join(' ')} url={place.mapUrl} />
        {researchSource && researchSource !== website && <a className="map" href={researchSource} target="_blank" rel="noreferrer">介紹來源 ↗</a>}
        {website && <a className="map" href={website} target="_blank" rel="noreferrer">相關網站 <ArrowUpRight size={15} /></a>}
      </div>
      <div className="actions trip-guide-schedule">{days.flatMap((day, index) => day.stops.filter(stop => stop.placeId === place.id).map(stop =>
        <button key={stop.id} className="map planner-secondary" type="button" onClick={() => showStop(day.id, stop.id)}
          aria-label={`前往 Day ${index + 1} ${stop.time} ${stop.title}`}>
          Day {index + 1}{stop.time && ` · ${stop.time}`}
        </button>))}</div>
    </div>
  </article>
}

const researchErrors: Record<string, string> = {
  NO_PLACE_SOURCE: '維基百科找不到能確認是同一個地點的資料，你可以手動補上。',
  SEARCH_UNAVAILABLE: '維基百科搜尋暫時無法使用，請稍後再試。',
  SITE_RATE_LIMITED: '已達網站每分鐘使用上限，請稍後再試。',
  PROVIDER_RATE_LIMITED: 'Groq 目前達到用量上限，請稍後再試。',
  LOGIN_REQUIRED: '請重新登入 Google 後再試。',
}

function PlaceResearch({ place, change }: { place: TripPlace; change: (place: TripPlace) => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [source, setSource] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [place])

  async function fill() {
    if (request.current || !place.name.trim()) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setMessage('')
    setSource('')
    try {
      const findPhoto = !place.imageUrl.trim()
      const result = await researchPlace(place.name.trim(), place.address.trim(), findPhoto, controller.signal)
      if (controller.signal.aborted) return
      const sourceUrl = httpsLink(result.websiteUrl)
      if (!sourceUrl || typeof result.description !== 'string' || !result.description.trim()) throw new Error('INCOMPLETE_RESULT')
      const imageUrl = httpsLink(result.imageUrl)
      const photoCreditUrl = httpsLink(result.photoCreditUrl)
      const photo = findPhoto && imageUrl && photoCreditUrl && result.photoSource
        ? { imageUrl, photoCreditUrl, photoSource: result.photoSource } : {}
      change({ ...place, ...photo, description: place.description?.trim() ? place.description : result.description,
        websiteUrl: place.websiteUrl?.trim() ? place.websiteUrl : sourceUrl,
        researchSourceUrl: place.description?.trim() ? place.researchSourceUrl ?? '' : sourceUrl })
      setSource(sourceUrl)
      setMessage(findPhoto && !photo.imageUrl
        ? '已搜尋介紹與網址。這次沒有找到可使用的照片。請確認資料後儲存。'
        : '已補上空白欄位。確認來源後，按「儲存旅程」。')
    } catch (error) {
      setMessage(controller.signal.aborted ? '地點資料已更新，請重新搜尋。'
        : researchErrors[error instanceof Error ? error.message : ''] ?? 'AI 暫時無法補資料，請稍後再試。')
    } finally {
      request.current = null
      setBusy(false)
    }
  }

  const filled = Boolean(place.description?.trim() && place.websiteUrl?.trim() && place.imageUrl.trim())
  return <div className="wide">
    <button type="button" className="map planner-secondary" disabled={busy || !place.name.trim() || filled} onClick={() => void fill()}>
      <Sparkles size={16} />{busy ? '正在搜尋…' : 'AI 搜尋並補資料'}
    </button>
    {message && <p role="status">{message} {source && <a className="map" href={source} target="_blank" rel="noreferrer">查看維基百科來源 ↗</a>}</p>}
    {!message && <p>{filled ? '介紹、網址和照片已填寫。' : '查找維基百科資料，補上空白的介紹、網址和可使用的照片。'}</p>}
  </div>
}

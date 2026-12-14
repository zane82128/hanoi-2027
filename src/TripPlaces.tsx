import { useState } from 'react'
import { ArrowUpRight, Plus, Trash2 } from 'lucide-react'
import { MapLink } from './components'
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
    {place.photoSource && <figcaption>{place.photoSource}</figcaption>}
  </figure>
}

export function PlacesPanel({ places, selected, select, days, showStop, editing }: {
  places: TripPlace[]; selected: string; select: (id: string) => void
  days: TripDay[]; showStop: (dayId: string, stopId: string) => void
  editing?: { add: () => void; change: (place: TripPlace) => void; remove: (place: TripPlace) => void; count: (id: string) => number }
}) {
  const place = places.find(entry => entry.id === selected)
  return <section className="panel trip-places" aria-labelledby="trip-guide-heading">
    <div className="actions trip-places-heading">
      <h2 id="trip-guide-heading">旅程背景資料</h2>
      {editing && <button type="button" className="button" onClick={editing.add} disabled={places.length >= maxTripPlaces}><Plus size={17} />新增地點</button>}
    </div>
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
        <label className="wide">簡短介紹<textarea maxLength={1200} value={place.description ?? ''}
          onChange={e => editing.change({ ...place, description: e.target.value })} /></label>
        <label className="wide">相關網址<input type="url" maxLength={2048} value={place.websiteUrl ?? ''}
          onChange={e => editing.change({ ...place, websiteUrl: e.target.value })} /></label>
        <label className="wide">地址<input maxLength={160} value={place.address} onChange={e => editing.change({ ...place, address: e.target.value })} /></label>
        <label className="wide">Google Maps 連結<input type="url" maxLength={2048} value={place.mapUrl} onChange={e => editing.change({ ...place, mapUrl: e.target.value })} /></label>
        <label className="wide">圖片網址<input type="url" maxLength={2048} value={place.imageUrl} onChange={e => editing.change({ ...place, imageUrl: e.target.value })} /></label>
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
  return <article id={`trip-guide-place-${place.id}`} className="trip-guide-card" tabIndex={-1}>
    <PlacePhoto place={place} />
    <div className="trip-guide-copy">
      <span className="trip-guide-category">{placeCategories[place.category]}</span>
      <h3>{place.name}</h3>
      {typeof place.description === 'string' && place.description && <p className="trip-guide-description">{place.description}</p>}
      {place.address && <p>{place.address}</p>}
      <div className="actions">
        <MapLink query={[place.name, place.address].filter(Boolean).join(' ')} url={place.mapUrl} />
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

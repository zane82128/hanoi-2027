import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { MapLink } from '../../shared/components'
import { PlacePhoto } from '../guide/TripPlaces'
import { splitScheduleNotes } from '../../shared/splitSchedule'
import { detachPlace, emptyStop, maxTripPlaces, placeLocation, tripDate, type Trip, type TripDay, type TripPlace, type TripStop } from './trips'

export function DayNavigation({ shown, selected, choose }: { shown: Trip; selected: string; choose: (id: string) => void }) {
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

export function DayEditor({ day, change, places, addPlace, openPlace }: {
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

export function DayDetails({ day, index, startDate, places, openPlace }: {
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

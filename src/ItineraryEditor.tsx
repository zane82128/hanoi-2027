import { useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { attractions, pending, type Day, type Stop } from './data/trip'
import { saveSharedDay, type SharedDay, type SharedContent } from './sharedItinerary'

export default function ItineraryEditor({ day, dayNumber, revision, latestRevision, onSaved, onClose }: {
  day: Day; dayNumber: number; revision: number; latestRevision: number
  onSaved: (record: SharedDay) => void; onClose: () => void
}) {
  const [stops, setStops] = useState(() => day.stops.map(stop => ({ ...stop, key: crypto.randomUUID() })))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const changed = revision !== latestRevision
  function changeStop(key: string, field: keyof Stop, value: string) {
    setStops(stops.map(stop => stop.key === key ? { ...stop, [field]: value } : stop))
  }
  function move(index: number, direction: number) {
    const next = [...stops]
    const target = index + direction
    next[index] = stops[target]
    next[target] = stops[index]
    setStops(next)
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || changed) return
    const fields = new FormData(event.currentTarget)
    const read = (key: string) => String(fields.get(key) ?? '').trim()
    const content: SharedContent = {
      destination: read('destination'), summary: read('summary'), notes: read('notes'),
      reservation: read('reservation') || pending,
      stops: stops.map(({ title, time, note, place }) => ({
        title: title.trim(), time: time?.trim() ?? '', note: note?.trim() ?? '', place: place ?? '',
      })),
    }
    if (!content.destination || content.stops.some(stop => !stop.title)) {
      setMessage('請填寫目的地和每個行程項目的名稱。')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const result = await saveSharedDay(dayNumber, revision, content)
      onSaved(result)
    } catch (error) {
      const reason = error instanceof Error ? error.message : ''
      setMessage(reason === 'EDITOR_NOT_ALLOWED' ? '登入已過期或沒有編輯權限。請保留修改，再登出並重新登入。'
        : reason === 'ITINERARY_CONFLICT' ? '這一天已被其他旅伴更新。請先保留你的修改，再關閉編輯查看最新版。'
          : '儲存失敗，請檢查連線後再試。')
    } finally {
      setSaving(false)
    }
  }

  return <form className="itinerary-editor panel" onSubmit={submit}>
    <h3>編輯 Day {dayNumber}</h3>
    <p>儲存後，所有訪客都會看到更新。請勿填寫訂位代碼或個人資料。</p>
    <fieldset disabled={saving}>
      <div className="form-grid">
        <label className="wide">主要目的地<input name="destination" defaultValue={day.destination} required maxLength={120} /></label>
        <label className="wide">行程摘要<textarea name="summary" defaultValue={day.summary} maxLength={2000} /></label>
        <label>預訂狀態<input name="reservation" defaultValue={day.reservation ?? pending} maxLength={120} /></label>
        <label className="wide">備註<textarea name="notes" defaultValue={day.notes} maxLength={2000} /></label>
      </div>
      <ol className="edit-stops">{stops.map((stop, index) => <li key={stop.key}>
        <div className="edit-stop-header"><strong>行程項目 {index + 1}</strong><div>
          <button className="icon-button" type="button" aria-label={`上移項目 ${index + 1}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={17} /></button>
          <button className="icon-button" type="button" aria-label={`下移項目 ${index + 1}`} disabled={index === stops.length - 1} onClick={() => move(index, 1)}><ArrowDown size={17} /></button>
          <button className="icon-button" type="button" aria-label={`刪除項目 ${index + 1}`} onClick={() => setStops(stops.filter(item => item.key !== stop.key))}><Trash2 size={17} /></button>
        </div></div>
        <div className="form-grid">
          <label className="wide">項目名稱<input required value={stop.title} maxLength={120} onChange={event => changeStop(stop.key, 'title', event.target.value)} /></label>
          <label>時間<input value={stop.time ?? ''} maxLength={60} placeholder="待確認" onChange={event => changeStop(stop.key, 'time', event.target.value)} /></label>
          <label>景點<select value={stop.place ?? ''} onChange={event => changeStop(stop.key, 'place', event.target.value)}><option value="">未連結</option>{attractions.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}</select></label>
          <label className="wide">項目備註<textarea value={stop.note ?? ''} maxLength={600} onChange={event => changeStop(stop.key, 'note', event.target.value)} /></label>
        </div>
      </li>)}</ol>
      <button className="map" type="button" disabled={stops.length >= 40} onClick={() => setStops([...stops, { key: crypto.randomUUID(), title: '' }])}><Plus size={18} /> 新增行程項目</button>
      <div className="actions"><button className="button" disabled={changed} type="submit">{saving ? '儲存中' : '儲存行程'}</button><button className="map" type="button" onClick={onClose}>關閉編輯</button></div>
    </fieldset>
    {changed && <p role="alert">有旅伴更新了這一天。請先保留你的修改，再關閉編輯查看最新版。</p>}
    {message && <p role="alert">{message}</p>}
  </form>
}

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Sparkles } from 'lucide-react'
import { importNotes, maxNotesLength } from './aiImport'
import { createTrip, tripDate, tripLink, type TripDay, type TripSeed } from './trips'

export default function AiTripImport({ uid, renderDay }: {
  uid: string; renderDay: (day: TripDay, change: (day: TripDay) => void) => ReactNode
}) {
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<TripSeed | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [dayIndex, setDayIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function convert() {
    if (!text.trim() || loading || saving) return
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    setError('')
    try {
      const result = await importNotes(text.trim(), controller.signal)
      setPreview(result.seed)
      setWarnings(result.warnings)
      setDayIndex(0)
    } catch (error) {
      if (controller.signal.aborted) return
      const code = error instanceof Error ? error.message : ''
      setError(code === 'RATE_LIMITED' ? 'AI 轉換目前達到用量上限，請稍後再試。'
        : code === 'INCOMPLETE_RESULT' ? '沒有取得完整行程。請確認筆記有行程內容，或分成較短的段落再試。'
          : code === 'LOGIN_REQUIRED' ? '登入已過期，請重新登入。'
            : 'AI 暫時無法整理，原文仍留在這裡。')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  async function confirm() {
    if (!preview || saving || loading) return
    if (!preview.title.trim() || preview.days.some(day => day.stops.some(stop => !stop.title.trim()))) {
      setError('請填寫旅程名稱和每個行程項目的名稱。')
      return
    }
    setSaving(true)
    setError('')
    try {
      window.location.hash = tripLink(await createTrip(uid, preview.title, preview), true)
    } catch {
      setError('無法建立旅程，預覽仍保留在畫面上。')
      setSaving(false)
    }
  }

  return <details className="panel ai-import">
    <summary className="map"><Sparkles size={17} />AI 匯入行程</summary>
    <p>文字會送到 Groq AI 整理。貼上前請移除訂位代碼、護照號碼及私人聯絡資料。</p>
    {!preview && <form className="form-grid" onSubmit={event => { event.preventDefault(); void convert() }}>
      <label className="wide">旅遊筆記<textarea maxLength={maxNotesLength} rows={6} value={text} required disabled={loading}
        onChange={event => setText(event.target.value)} placeholder="例如：3/1 下午逛淺草，晚上住上野。3/2 搭車去鎌倉。" /></label>
      <p className="wide">{text.length} / {maxNotesLength} 字元</p>
      <div className="wide"><button className="button" disabled={loading || !text.trim()}>{loading ? 'AI 整理中…' : 'AI 整理'}</button></div>
    </form>}
    {preview && <fieldset disabled={saving}>
      <h2>匯入預覽</h2>
      <p>請核對日期、時間和地點。建立後，這趟旅程預設為私人。</p>
      {warnings.length > 0 && <ul className="ai-warnings" aria-label="待確認事項">{warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
      <div className="form-grid">
        <label>旅程名稱<input value={preview.title} maxLength={100} onChange={event => setPreview({ ...preview, title: event.target.value })} /></label>
        <label>目的地<input value={preview.destination} maxLength={100} onChange={event => setPreview({ ...preview, destination: event.target.value })} /></label>
        <label>出發日期<input type="date" value={preview.startDate} onChange={event => setPreview({ ...preview, startDate: event.target.value })} /></label>
      </div>
      <div className="planner-dates" role="group" aria-label="選擇預覽日期">{preview.days.map((day, index) => <button key={day.id} type="button" aria-pressed={dayIndex === index} onClick={() => setDayIndex(index)}>Day {index + 1}<small>{tripDate(preview.startDate, index)}</small></button>)}</div>
      <section className="panel"><h3>預覽 Day {dayIndex + 1}</h3>{renderDay(preview.days[dayIndex], day => setPreview({
        ...preview, days: preview.days.map((entry, index) => index === dayIndex ? day : entry),
      }))}</section>
      <div className="actions planner-save">
        <button className="button" type="button" onClick={() => void confirm()}>{saving ? '建立中…' : '建立私人旅程'}</button>
        <button className="map" type="button" onClick={() => { setPreview(null); setError('') }}>返回原文</button>
      </div>
    </fieldset>}
    {error && <p role="alert">{error}</p>}
  </details>
}

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { importNotes, maxNotesLength, type TokenQuota } from '../../services/aiImport'
import { localItinerary } from './localItinerary'
import { createTrip, tripDate, tripLink, type TripDay, type TripSeed } from '../trips/trips'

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
  const [notice, setNotice] = useState('')
  const [quota, setQuota] = useState<TokenQuota | null>(null)
  const pending = useRef<AbortController | null>(null)
  const cached = useRef<{ text: string; result: Awaited<ReturnType<typeof importNotes>> } | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  function showPreview(result: { seed: TripSeed; warnings: string[] }) {
    setPreview(result.seed)
    setWarnings(result.warnings)
    setDayIndex(0)
  }

  function convertLocally() {
    setError('')
    setNotice('')
    const result = localItinerary(text)
    if (!result) {
      setError('免 AI 整理需要獨立的日期或 Day 標題，以及至少一行以時間開頭的活動，例如「09:30 逛淺草」。')
      return
    }
    showPreview(result)
  }

  async function convert() {
    if (!text.trim() || loading || saving) return
    const input = text.trim()
    setError('')
    setNotice('')
    if (cached.current?.text === input) {
      showPreview(cached.current.result)
      return
    }
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    try {
      const result = await importNotes(input, controller.signal, setQuota)
      cached.current = { text: input, result }
      showPreview(result)
    } catch (error) {
      if (controller.signal.aborted) return
      const code = error instanceof Error ? error.message : ''
      if (code === 'SITE_RATE_LIMITED' || code === 'PROVIDER_RATE_LIMITED') {
        const reason = code === 'SITE_RATE_LIMITED' ? '連續整理太快，請等約一分鐘再試。' : 'Groq 目前限制用量，請稍後再試。'
        const fallback = localItinerary(input)
        if (fallback) {
          showPreview(fallback)
          setNotice(reason + ' 已改用免 AI 整理。')
        } else {
          setError(reason + ' 原文仍保留在這裡。')
        }
        return
      }
      setError(code === 'INCOMPLETE_RESULT' ? '沒有取得完整行程。請確認筆記有行程內容，或分成較短的段落再試。'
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

  return <section className="panel ai-import" aria-labelledby="ai-import-title">
    <h2 id="ai-import-title">AI 匯入行程</h2>
    <p>選擇 AI 整理才會把文字送到 Groq。請先移除訂位代碼、護照號碼及私人聯絡資料。</p>
    <div className="ai-quota">
      <div><strong>Groq 每分鐘 Token 餘額</strong>
        {quota && <span>{quota.remaining.toLocaleString()} / {quota.limit.toLocaleString()}</span>}
      </div>
      {quota && <progress aria-label="Groq 每分鐘 Token 餘額" max={quota.limit} value={quota.remaining} />}
      <small>{quota
        ? `共用額度 · 上次回應 ${new Date(quota.receivedAt).toLocaleTimeString('zh-TW')}`
        : '共用額度會在 Groq 回應後顯示。'}</small>
    </div>
    {!preview && <form className="form-grid" onSubmit={event => { event.preventDefault(); void convert() }}>
      <label className="wide">旅遊筆記<textarea maxLength={maxNotesLength} rows={6} value={text} required disabled={loading}
        onChange={event => setText(event.target.value)} placeholder="例如：3/1 下午逛淺草，晚上住上野。3/2 搭車去鎌倉。" /></label>
      <p className="wide">{text.length} / {maxNotesLength} 字元</p>
      <div className="wide actions">
        <button className="button" aria-busy={loading} disabled={loading || !text.trim()}>{loading ? 'AI 整理中…' : 'AI 整理'}</button>
        <button className="map planner-secondary" type="button" disabled={loading || !text.trim()} onClick={convertLocally}>直接整理（免 AI）</button>
      </div>
    </form>}
    {preview && <fieldset className="motion-preview" disabled={saving}>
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
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}

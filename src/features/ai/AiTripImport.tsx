import { useEffect, useRef, useState, type ReactNode } from 'react'
import { importNotes, maxNotesLength, type TokenQuota } from '../../services/aiImport'
import { Info, Sparkles, X } from 'lucide-react'
import { AiRateLimitError } from '../../services/aiImport'
import { createTrip, tripDate, tripLink, type TripDay, type TripSeed } from '../trips/trips'

export default function AiTripImport({ uid, renderDay, close }: {
  uid: string; close: () => void; renderDay: (day: TripDay, change: (day: TripDay) => void) => ReactNode
}) {
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<TripSeed | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [dayIndex, setDayIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [quotaState, setQuotaState] = useState<'initial' | 'loading' | 'known' | 'unavailable' | 'limited'>('initial')
  const [retryUntil, setRetryUntil] = useState(0)
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    if (!retryUntil) return
    const timer = window.setTimeout(() => setWaiting(false), Math.max(0, retryUntil - Date.now()))
    return () => clearTimeout(timer)
  }, [retryUntil])
  const [quota, setQuota] = useState<TokenQuota | null>(null)
  const pending = useRef<AbortController | null>(null)
  const cached = useRef<{ text: string; result: Awaited<ReturnType<typeof importNotes>> } | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  function showPreview(result: { seed: TripSeed; warnings: string[] }) {
    setPreview(result.seed)
    setWarnings(result.warnings)
    setDayIndex(0)
  }

  async function convert() {
    if (!text.trim() || loading || saving || waiting) return
    const input = text.trim()
    setError('')
    if (cached.current?.text === input) {
      showPreview(cached.current.result)
      return
    }
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    setQuotaState('loading')
    let received = false
    try {
      const result = await importNotes(input, controller.signal, value => { received = true; setQuota(value); setQuotaState('known') })
      if (!received) setQuotaState('unavailable')
      cached.current = { text: input, result }
      showPreview(result)
    } catch (error) {
      if (controller.signal.aborted) return
      const code = error instanceof Error ? error.message : ''
      if (code === 'SITE_RATE_LIMITED' || code === 'PROVIDER_RATE_LIMITED') {
        const reason = code === 'SITE_RATE_LIMITED' ? '連續整理太快，請等約一分鐘再試。' : 'Groq 目前限制用量，請稍後再試。'
        if (!received) setQuotaState('limited')
        const seconds = error instanceof AiRateLimitError ? error.retryAfter : 0
        if (seconds > 0) { setWaiting(true); setRetryUntil(Date.now() + seconds * 1000) }
        setError(reason + ' 原文仍保留在這裡。')
        return
      }
      if (!received) setQuotaState('unavailable')
      setError(code === 'INCOMPLETE_RESULT' ? '沒有取得完整行程。請確認筆記有行程內容，或分成較短的段落再試。'
          : code === 'LOGIN_REQUIRED' ? '登入已過期，請重新登入。'
            : 'AI 暫時無法整理，原文仍留在這裡。')
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  async function importTrip() {
    if (!preview || saving || loading) return
    if (!preview.title.trim() || preview.days.some(day => day.stops.some(stop => !stop.title.trim()))) {
      setError('請填寫旅程名稱和每個行程項目的名稱。')
      return
    }
    setSaving(true)
    setError('')
    try {
      window.location.hash = tripLink(await createTrip(uid, preview.title, preview))
    } catch {
      setError('無法建立旅程，預覽仍保留在畫面上。')
      setSaving(false)
    }
  }

  return <section className="panel ai-import" aria-labelledby="ai-import-title">
    <header className="ai-import-heading"><h2 id="ai-import-title">AI 匯入行程</h2><button type="button" className="icon-button" aria-label="關閉 AI 匯入" onClick={close}><X size={20}/></button></header>
    <div className="ai-quota" data-low={!!quota && quota.remaining / quota.limit < .2}>
      <div className="ai-quota-heading"><strong>AI 額度</strong><span className="ai-quota-value" role="status">{quota ? (quota.remaining > 0 && quota.remaining / quota.limit < .01 ? '<1%' : Math.floor(quota.remaining / quota.limit * 100) + '%') : quotaState === 'loading' ? '取得中…' : quotaState === 'limited' ? '暫時限流' : quotaState === 'unavailable' ? '無法取得' : '待取得'}</span>
        <details className="ai-quota-info" onKeyDown={event => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus() } }}>
          <summary aria-label="AI 額度詳細資訊" title="AI 額度詳細資訊"><Info size={18}/></summary>
          <div>Groq 共用 Token 額度。{quota ? `剩餘 ${quota.remaining.toLocaleString()} / ${quota.limit.toLocaleString()}。上次回應 ${new Date(quota.receivedAt).toLocaleTimeString('zh-TW')}` : '首次 AI 回應後顯示。'}</div>
        </details>
      </div>
      {quota ? <progress aria-label="AI 剩餘額度" max={quota.limit} value={quota.remaining}/> : <div className="ai-quota-track" aria-hidden="true"/>}
      {quota && <small>{quotaState === 'loading' ? '更新中…' : quotaState !== 'known' ? '上次回應 · 尚未更新' : quota.remaining === 0 ? '額度不足，稍後重試' : quota.remaining / quota.limit < .2 ? '額度偏低 · 上次回應' : '上次回應'}</small>}
    </div>
    {!preview && <form className="form-grid" onSubmit={event => { event.preventDefault(); void convert() }}>
      <label className="wide">旅遊筆記<textarea maxLength={maxNotesLength} rows={6} value={text} required disabled={loading}
        onChange={event => setText(event.target.value)} placeholder="例如：3/1 下午逛淺草，晚上住上野。3/2 搭車去鎌倉。" /></label>
      <div className="wide ai-import-caption"><small>送出至 Groq 前，請移除訂位代碼等私人資料。</small><span>{text.length} / {maxNotesLength}</span></div>
      <div className="wide actions">
        <button className="button ai-import-submit" aria-busy={loading} disabled={loading || waiting || !text.trim()}><Sparkles size={18}/>{loading ? 'AI 整理中…' : waiting ? '稍後重試' : 'AI 整理'}</button>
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
        <button className="button" type="button" onClick={() => void importTrip()}>{saving ? '建立中…' : '建立私人旅程'}</button>
        <button className="map" type="button" onClick={() => { setPreview(null); setError('') }}>返回原文</button>
      </div>
    </fieldset>}
    {error && <p role="alert">{error}</p>}
  </section>
}

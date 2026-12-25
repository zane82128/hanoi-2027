import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Sparkles } from 'lucide-react'
import { AiResponseError, schedulePlace, type PlaceSuggestion } from '../../services/aiImport'
import type { Trip } from '../trips/trips'

const errors: Record<string, string> = {
  INVALID_INPUT: '請貼上 Google Maps 的地點分享連結。',
  PLACE_UNRESOLVED: '無法從連結讀取地點。請從 Google Maps 的地點頁重新複製分享連結。',
  PLACE_OUTSIDE_TRIP: '這個地點與本次旅程的目的地或每日行程距離不合理，請檢查是否貼錯連結。',
  PLACE_UNVERIFIED: 'AI 無法從網路確認地點與行程的地理位置相符，請檢查連結或補充旅程目的地。',
  NETWORK_ERROR: '連不上行程安排服務，請確認網路後再試。',
  AUTH_UNAVAILABLE: '暫時無法驗證 Google 登入，請稍後再試。',
  SEARCH_UNAVAILABLE: '網路搜尋服務暫時無法使用，請稍後再試。',
  AI_UNAVAILABLE: 'Groq 暫時無法處理安排請求，請稍後再試。',
  AI_TIMEOUT: 'AI 回應逾時，請再試一次。',
  LOGIN_REQUIRED: '請重新使用 Google 登入後再試。',
  SITE_RATE_LIMITED: '已達網站每分鐘使用上限，請稍後再試。',
  PROVIDER_RATE_LIMITED: 'Groq 目前達到用量上限，請稍後再試。',
  INCOMPLETE_RESULT: 'AI 沒有找到有效的安排，請再試一次。',
  CONTEXT_LIMIT: '目前行程內容太長，無法一次交給 AI 安排。',
  NO_SPACE: '每天的行程項目都已滿，請先騰出一個位置。',
}

export default function AiPlaceSchedule({ trip, saving, add, result }: {
  trip: Trip; saving: boolean; add: (suggestion: PlaceSuggestion) => void
  result?: { title: string; day: number; time: string; reason: string; show: () => void; undo: () => void }
}) {
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [proposal, setProposal] = useState<{ trip: Trip; suggestion: PlaceSuggestion } | null>(null)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [trip, saving])

  async function arrange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current || !link.trim()) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    setProposal(null)
    try {
      const suggestion = await schedulePlace(link.trim(), trip, controller.signal)
      if (controller.signal.aborted) return
      setProposal({ trip, suggestion })
    } catch (cause) {
      if (controller.signal.aborted) setError('行程已更新，請用最新的行程重新安排。')
      else if (cause instanceof AiResponseError && cause.detail) setError(cause.detail)
      else setError(errors[cause instanceof Error ? cause.message : ''] ?? 'AI 暫時無法安排，請稍後再試。')
    } finally {
      request.current = null
      setBusy(false)
    }
  }

  return <section className="panel ai-place-schedule">
    <h2 className="trip-editor-tool-heading"><Sparkles size={20} aria-hidden="true" />AI 安排地點</h2>
    <form className="planner-create" onSubmit={arrange}>
      <p>AI 會先上網核對地點與旅程區域，提出適合的日期與時間供你確認。請先移除其中的私人資料。</p>
      <label>Google Maps 地點連結
        <input type="url" inputMode="url" maxLength={2048} required value={link} disabled={busy}
          onChange={event => setLink(event.target.value)} placeholder="https://maps.app.goo.gl/…" />
      </label>
      <button className="button" aria-busy={busy} disabled={busy || !link.trim()}>{busy ? '正在安排…' : '安排到行程'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
    {proposal?.trip === trip && <section className="ai-place-result" aria-label="安排建議">
      <p><strong>{proposal.suggestion.title}</strong> · Day {proposal.suggestion.day + 1} · {proposal.suggestion.time}</p>
      <p>{proposal.suggestion.reason}</p>
      <div className="actions">
        <button type="button" className="button" onClick={() => {
          add(proposal.suggestion)
          setLink('')
          setProposal(null)
        }}>加入行程</button>
        <button type="button" className="map" onClick={() => setProposal(null)}>取消建議</button>
      </div>
    </section>}
    {result && <div className="ai-place-result">
      <p role="status"><strong>已加入 Day {result.day}</strong> · {[result.time, result.title].filter(Boolean).join(' · ')}</p>
      <p>{result.reason}</p>
      <div className="actions">
        <button className="map planner-secondary" type="button" onClick={result.show}>查看項目</button>
        <button className="map planner-secondary" type="button" onClick={result.undo}>復原</button>
      </div>
    </div>}
  </section>
}

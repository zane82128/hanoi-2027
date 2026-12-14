import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { AiRateLimitError, aiImportEnabled, inventoryGuideTopics, researchTripPlaces, verifyGuideSources, type GuideMatch } from './aiImport'
import ExternalGuideImport from './ExternalGuideImport'
import { httpsLink, type TripDay, type TripPlace } from './trips'
import { arrangedVenueNames, collectGuideCandidates, guideDayContext, localGuideTopics, mergeGuideMatches, type Candidate } from './guideInventory'

function searchNotice(code: string) {
  if (code === 'GROQ_RATE_LIMITED') return '本輪曾遇到 Groq 核對限流，候選來源會保留。'
  if (code === 'GROQ_INVALID_OUTPUT') return 'Groq 回傳的核對結果格式不完整。'
  if (code === 'TAVILY_HTTP_401' || code === 'TAVILY_HTTP_403') return 'Tavily 拒絕了搜尋請求，請檢查金鑰或帳號權限。'
  if (['TAVILY_HTTP_429', 'TAVILY_HTTP_432', 'TAVILY_HTTP_433'].includes(code)) return 'Tavily 目前達到搜尋用量上限。'
  if (code.startsWith('TAVILY_')) return 'Tavily 搜尋服務暫時無法使用。'
  if (code.startsWith('GROQ_')) return 'Tavily 已找回候選來源，但 Groq 暫時無法核對。'
  return ''
}

export default function TripGuideResearch({ days, places, destination, apply }: {
  days: TripDay[]; places: TripPlace[]; destination: string; apply: (days: TripDay[], places: TripPlace[]) => void
}) {
  const request = useRef<AbortController | null>(null)
  const applied = useRef<{ days: TripDay[]; places: TripPlace[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (applied.current?.days !== days || applied.current?.places !== places) request.current?.abort('itinerary-changed')
  }, [days, places])
  useEffect(() => () => request.current?.abort(), [])

  async function run(retry: boolean, photoOnly = false) {
    if (request.current) return
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    setBusy(true)
    const notices = new Set<string>()
    const tavilyLimit = photoOnly ? 0 : 10
    let tavilySearches = 0
    let inventoryWarning = ''
    let failure = ''
    let workingDays = days
    let workingPlaces = places
    let capped = false
    const matches: { candidate: Candidate; match: GuideMatch }[] = []

    function updateDraft(nextDays: TripDay[], nextPlaces: TripPlace[]) {
      signal.throwIfAborted()
      applied.current = { days: nextDays, places: nextPlaces }
      workingDays = nextDays
      workingPlaces = nextPlaces
      apply(nextDays, nextPlaces)
    }
    function checkpoint(entries: typeof matches) {
      if (photoOnly || !entries.length) return
      const result = mergeGuideMatches(entries, workingDays, workingPlaces)
      capped ||= result.capped
      if (result.count) updateDraft(result.days, result.places)
    }
    function addNotices(codes: string[]) {
      for (const code of codes) {
        const notice = searchNotice(code)
        if (notice) notices.add(notice)
      }
    }
    async function wait(seconds: number, label: string) {
      signal.throwIfAborted()
      setMessage(`${label}，約 ${seconds} 秒後自動接續。已完成的項目可先儲存。`)
      await new Promise<void>((resolve, reject) => {
        function abort() {
          window.clearTimeout(timer)
          reject(signal.reason)
        }
        const timer = window.setTimeout(() => {
          signal.removeEventListener('abort', abort)
          resolve()
        }, seconds * 1000)
        signal.addEventListener('abort', abort, { once: true })
      })
    }
    async function withQuota<T>(send: () => Promise<T>): Promise<T> {
      for (let retryCount = 0; ; retryCount++) {
        try { return await send() }
        catch (error) {
          if (!(error instanceof AiRateLimitError) || retryCount >= 2) throw error
          await wait(error.retryAfter, error.message === 'SITE_RATE_LIMITED' ? '等待網站請求額度' : '等待 Groq 額度')
        }
      }
    }
    async function verify(entries: typeof matches, initialDelay = 0) {
      if (!entries.length) return
      if (initialDelay) await wait(initialDelay, '已保留 Tavily 結果，等待 Groq 核對')
      for (let offset = 0; offset < entries.length; offset += 3) {
        let group = entries.slice(offset, offset + 3)
        for (let pass = 0; group.length && pass < 3; pass++) {
          const sent = group
          const result = await withQuota(() => verifyGuideSources(sent.map(entry => entry.match.evidenceToken!), signal))
          signal.throwIfAborted()
          addNotices(result.notices)
          sent.forEach((entry, index) => {
            const found = result.places.find(place => place.index === index)
            if (found) entry.match = found
            else if (result.unavailable.includes(index)) {
              entry.match = { ...entry.match, evidenceToken: undefined, status: 'review' }
              entry.candidate.evidenceToken = undefined
              notices.add('有候選來源快取已失效，將按剩餘額度重新補查。')
            }
          })
          checkpoint(sent)
          group = sent.filter(entry => entry.match.evidenceToken)
          if (result.notices.includes('GROQ_RATE_LIMITED')) {
            if (pass === 2) throw new AiRateLimitError('PROVIDER_RATE_LIMITED', result.retryAfter)
            await wait(result.retryAfter, '已保留 Tavily 結果，等待 Groq 核對')
          } else if (pass >= 1) break
        }
      }
    }

    try {
      const topics = retry || photoOnly ? [] : localGuideTopics(days, destination)
      if (!retry && !photoOnly) {
        setMessage('正在盤點地區、景點和料理…')
        const context = guideDayContext(days)
        try {
          for (let offset = 0; offset < context.length; offset += 12) {
            const found = await withQuota(() => inventoryGuideTopics(context.slice(offset, offset + 12), destination, signal))
            topics.push(...found.map(topic => ({ ...topic, day: topic.day + offset })))
          }
        } catch {
          signal.throwIfAborted()
          inventoryWarning = 'AI 盤點暫時未完成，已保留可辨識的行程及地區。'
        }
      }

      const candidates = photoOnly
        ? places.filter(place => !place.imageUrl && !place.guidePendingSuggestion && place.category !== 'lodging' && place.name.trim())
          .map((place): Candidate => ({
            name: place.name, address: place.address, destination: place.guideArea || destination, placeId: place.id,
            mapUrl: place.mapUrl, stopIds: [], kind: place.guideKind === 'region' ? 'region' : 'scheduled',
            findPhoto: true, findDescription: false, category: place.category === 'restaurant' ? 'restaurant' : 'attraction',
          }))
        : collectGuideCandidates(days, places, retry, topics)
          .sort((first, second) => Number(first.kind === 'recommendation') - Number(second.kind === 'recommendation'))

      if (!candidates.length) {
        setMessage(photoOnly ? '目前沒有缺照片的地點。' : '目前沒有待整理的項目。')
        return
      }

      for (const candidate of candidates) matches.push({ candidate, match: {
        index: 0, name: candidate.name, category: candidate.category || (candidate.kind === 'recommendation' ? 'restaurant' : 'other'),
        status: candidate.evidenceToken ? 'verifying' : 'pending', evidenceToken: candidate.evidenceToken,
      } })
      const resume = matches.filter(entry => entry.match.evidenceToken)
      if (resume.length) await verify(resume)
      const fresh = matches.filter(entry => !entry.candidate.evidenceToken)
      const excludeNames = arrangedVenueNames(days, places)
      const recommendationReserve = Math.min(2, fresh.filter(entry => entry.candidate.kind === 'recommendation').length)
      let skipped = 0

      async function search(batch: typeof matches, reserve: number): Promise<void> {
        let result
        try {
          result = await withQuota(() => researchTripPlaces(batch.map(({ candidate }) => {
            const { name, address, findPhoto, findDescription, destination: area, kind, category } = candidate
            return { name, address, findPhoto, findDescription, destination: area || destination, kind, category,
              ...(kind === 'recommendation' && excludeNames.length ? { excludeNames } : {}) }
          }), Math.max(0, tavilyLimit - reserve - tavilySearches), signal))
        } catch (error) {
          if (!(error instanceof Error) || error.message !== 'INCOMPLETE_RESULT') throw error
          if (batch.length > 1) {
            const midpoint = Math.ceil(batch.length / 2)
            await search(batch.slice(0, midpoint), reserve)
            await search(batch.slice(midpoint), reserve)
          } else {
            batch[0].match.status = 'failed'
            checkpoint(batch)
            skipped += 1
          }
          return
        }
        tavilySearches += result.tavilySearches
        addNotices(result.notices)
        signal.throwIfAborted()
        batch.forEach((entry, index) => {
          const found = result.places.find(match => match.index === index)
          entry.match = photoOnly
            ? { ...entry.match, ...found, status: found?.imageUrl ? 'confirmed' : 'missing' }
            : found ?? { ...entry.match, status: 'review' }
        })
        checkpoint(batch)
        if (!photoOnly) await verify(batch.filter(entry => entry.match.evidenceToken),
          result.notices.includes('GROQ_RATE_LIMITED') ? result.retryAfter : 0)
        if (result.notices.some(code => ['TAVILY_HTTP_401', 'TAVILY_HTTP_403', 'TAVILY_HTTP_429', 'TAVILY_HTTP_432', 'TAVILY_HTTP_433'].includes(code))) {
          throw new Error('TAVILY_STOPPED')
        }
      }

      const scheduled = fresh.filter(entry => entry.candidate.kind !== 'recommendation')
      const recommended = fresh.filter(entry => entry.candidate.kind === 'recommendation')
      for (const [group, reserve] of [[scheduled, recommendationReserve], [recommended, 0]] as const) {
        for (let offset = 0; offset < group.length; offset += 4) {
          const processed = group === scheduled ? offset : scheduled.length + offset
          setMessage(`已處理 ${processed} / ${fresh.length} 個待查項目，Tavily 已補搜 ${tavilySearches} 次…`)
          await search(group.slice(offset, offset + 4), reserve)
        }
      }
      if (skipped) failure = `有 ${skipped} 筆回覆格式不完整，已保留待重試狀態。`

    } catch (error) {
      if (signal.aborted) {
        if (signal.reason === 'itinerary-changed') setMessage('行程已更新，整理已暫停。可重試未完成項目。')
        return
      }
      const code = error instanceof Error ? error.message : ''
      failure = code === 'SITE_RATE_LIMITED' || code === 'PROVIDER_RATE_LIMITED'
        ? '仍在等待額度，已保留可繼續核對的來源。'
        : code === 'TAVILY_STOPPED' ? '本輪已停止補搜，未處理的項目可稍後重試。'
        : '搜尋暫時中斷。稍後可重試未完成項目。'
    } finally {
      request.current = null
      setBusy(false)
    }
    if (signal.aborted) return
    if (photoOnly) {
      const photos = new Map(matches.filter(entry => entry.match.status !== 'pending').map(entry => [entry.candidate.placeId, entry.match]))
      let added = 0
      const updated = places.map(place => {
        const photo = photos.get(place.id)
        if (!photo || place.imageUrl) return place
        const imageUrl = httpsLink(photo.imageUrl)
        const photoCreditUrl = httpsLink(photo.photoCreditUrl)
        if (!imageUrl || !photoCreditUrl || !photo.photoSource) return { ...place, guidePhotoStatus: photo.status || 'missing' }
        added += 1
        return { ...place, imageUrl, photoCreditUrl, photoSource: photo.photoSource, guidePhotoStatus: 'confirmed' as const }
      })
      if (photos.size) updateDraft(days, updated)
      setMessage([`找到 ${added} 張可用照片。`, '本次使用 Tavily 補搜 0 次。', failure].filter(Boolean).join(' '))
      return
    }
    checkpoint(matches.filter(entry => entry.match.status === 'pending'))
    setMessage([
      `已盤點 ${matches.length} 個項目到草稿。請確認後儲存旅程。`,
      `本次使用 Tavily 補搜 ${tavilySearches} 次。`,
      tavilySearches >= tavilyLimit ? '已達本次補搜上限，未處理的項目會保留。' : '',
      capped ? '已達地點數量上限。' : '',
      inventoryWarning,
      ...notices,
      failure,
    ].filter(Boolean).join(' '))
  }

  const importCandidates = collectGuideCandidates(days, places, true)
  const candidateId = (candidate: Candidate) => candidate.placeId ?? candidate.stopIds[0] ?? candidate.key ?? ''
  const targets = importCandidates.map(candidate => ({
    id: candidateId(candidate), name: candidate.name, address: candidate.address,
  }))

  return <div>
    {aiImportEnabled && <div className="actions">
      <button type="button" className="map planner-secondary" disabled={busy || !days.some(day => day.stops.length || day.title || day.notes)}
        onClick={() => void run(false)}><Sparkles size={17} />{busy ? 'AI 正在整理…' : 'AI 一鍵整理旅程背景資料'}</button>
      {busy && <button type="button" className="map planner-secondary" onClick={() => {
        request.current?.abort()
        setMessage('已暫停。已保留目前草稿中的結果，請儲存旅程。')
      }}>暫停整理</button>}
      {places.some(place => place.guideStatus && place.guideStatus !== 'confirmed') &&
        <button type="button" className="map planner-secondary" disabled={busy} onClick={() => void run(true)}>重試未完成項目</button>}
      {places.some(place => !place.imageUrl && !place.guidePendingSuggestion) &&
        <button type="button" className="map planner-secondary" disabled={busy} onClick={() => void run(true, true)}>只補照片</button>}
    </div>}
    <ExternalGuideImport targets={targets} destination={destination} disabled={busy} apply={entries => {
      const matches = entries.flatMap(entry => {
        const candidate = importCandidates.find(item => candidateId(item) === entry.id)
        return candidate ? [{ candidate, match: { ...entry, name: candidate.kind === 'recommendation' && entry.name ? entry.name : candidate.name, index: 0 } }] : []
      })
      const result = mergeGuideMatches(matches, days, places)
      if (result.count) apply(result.days, result.places)
      return result
    }} />
    {message && <p role="status">{message}</p>}
  </div>
}

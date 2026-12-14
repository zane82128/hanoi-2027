import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { aiImportEnabled, inventoryGuideTopics, researchTripPlaces, type GuideMatch } from './aiImport'
import ExternalGuideImport from './ExternalGuideImport'
import { httpsLink, type TripDay, type TripPlace } from './trips'
import { collectGuideCandidates, guideDayContext, localGuideTopics, mergeGuideMatches, type Candidate } from './guideInventory'

function searchNotice(code: string) {
  if (code === 'GROQ_RATE_LIMITED') return 'Tavily 已找回候選來源，但 Groq 核對時達到用量上限。'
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
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => () => request.current?.abort(), [days, places])

  async function run(retry: boolean, photoOnly = false) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    let failure = ''
    let inventoryWarning = ''
    const tavilyLimit = photoOnly ? 0 : 10
    let tavilySearches = 0
    const notices = new Set<string>()
    let matches: { candidate: Candidate; match: GuideMatch }[] = []
    try {
      const topics = retry || photoOnly ? [] : localGuideTopics(days, destination)
      if (!retry && !photoOnly) {
        setMessage('正在盤點地區、景點和料理…')
        const context = guideDayContext(days)
        try {
          for (let offset = 0; offset < context.length; offset += 12) {
            const found = await inventoryGuideTopics(context.slice(offset, offset + 12), destination, controller.signal)
            topics.push(...found.map(topic => ({ ...topic, day: topic.day + offset })))
          }
        } catch {
          if (controller.signal.aborted) return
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

      const pendingFor = (candidate: Candidate): GuideMatch => ({
        index: 0, name: candidate.name, category: candidate.category || (candidate.kind === 'recommendation' ? 'restaurant' : 'attraction'), status: 'pending',
      })
      matches = candidates.map(candidate => ({ candidate, match: pendingFor(candidate) }))

      for (let offset = 0; offset < candidates.length; offset += 8) {
        setMessage(`已檢查 ${offset} / ${candidates.length} 個項目…`)
        const batch = candidates.slice(offset, offset + 8)
        try {
          const result = await researchTripPlaces(batch.map(({ name, address, findPhoto, findDescription, destination: area, kind, category }) =>
            ({ name, address, findPhoto, findDescription, destination: area || destination, kind, category })), tavilyLimit - tavilySearches, controller.signal)
          tavilySearches += result.tavilySearches
          for (const code of result.notices) {
            const notice = searchNotice(code)
            if (notice) notices.add(notice)
          }
          if (controller.signal.aborted) return
          batch.forEach((candidate, index) => {
            const found = result.places.find(match => match.index === index)
            if (photoOnly) {
              matches[offset + index].match = { ...pendingFor(candidate), ...found, description: undefined, websiteUrl: undefined,
                status: found?.imageUrl ? 'confirmed' : 'missing' }
            } else {
              matches[offset + index].match = found ?? { ...pendingFor(candidate), status: 'review' }
            }
          })
          if (result.notices.some(code => code === 'GROQ_RATE_LIMITED'
            || ['TAVILY_HTTP_401', 'TAVILY_HTTP_403', 'TAVILY_HTTP_429', 'TAVILY_HTTP_432', 'TAVILY_HTTP_433'].includes(code))) {
            failure = '本輪已停止補搜，未處理的項目可稍後重試。'
            break
          }
        } catch (error) {
          if (controller.signal.aborted) return
          const code = error instanceof Error ? error.message : ''
          failure = code === 'SITE_RATE_LIMITED' ? '已達網站每分鐘請求上限。稍後可重試未完成項目。'
            : code === 'PROVIDER_RATE_LIMITED' ? '已達 Groq 用量上限。稍後可重試未完成項目。'
            : '搜尋暫時中斷。稍後可重試未完成項目。'
          batch.forEach((_, index) => { matches[offset + index].match.status = 'failed' })
          break
        }
      }
    } finally {
      request.current = null
      setBusy(false)
    }
    if (controller.signal.aborted) return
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
      if (photos.size) apply(days, updated)
      setMessage([`找到 ${added} 張可用照片。`, '本次使用 Tavily 補搜 0 次。', failure].filter(Boolean).join(' '))
      return
    }
    const checked = matches.filter(entry => entry.match.status !== 'review' || entry.candidate.kind !== 'scheduled' || entry.candidate.stopIds.length || entry.candidate.category)
    const result = mergeGuideMatches(checked, days, places)
    if (result.count) apply(result.days, result.places)
    setMessage([
      `已盤點 ${result.count} 個項目到草稿。`,
      result.count ? '請確認後儲存旅程。' : '',
      `本次使用 Tavily 補搜 ${tavilySearches} 次。`,
      tavilySearches >= tavilyLimit ? '已達本次補搜上限，未處理的項目會保留。' : '',
      result.capped ? '已達地點數量上限。' : '',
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

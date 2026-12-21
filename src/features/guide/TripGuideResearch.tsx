import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { Sparkles, Ellipsis, ImagePlus, RefreshCw, Pause, Play } from 'lucide-react'
import { AiRateLimitError, aiImportEnabled, researchTripPlaces, verifyGuideSources, type GuideMatch } from '../../services/aiImport'
import TripToolbarMenu from '../trips/TripToolbarMenu'
import ExternalGuideImport from './ExternalGuideImport'
import { httpsLink, type TripDay, type TripPlace } from '../trips/trips'
import { collectGuideCandidates, localGuideTopics, mergeGuideMatches, type Candidate } from './guideInventory'

export default function TripGuideResearch({ days, places, destination, apply, running, heading, addButton }: {
  heading: ReactNode; addButton: ReactNode
  running: { active: boolean; retryAt: number; set: (active: boolean, retryAt?: number) => void }
  days: TripDay[]; places: TripPlace[]; destination: string; apply: (days: TripDay[], places: TripPlace[]) => void
}) {
  const request = useRef<AbortController | null>(null)
  const applied = useRef<{ days: TripDay[]; places: TripPlace[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [externalOpen,setExternalOpen]=useState(false)
  useEffect(() => {
    if (applied.current?.days !== days || applied.current?.places !== places) request.current?.abort('itinerary-changed')
  }, [days, places])
  useEffect(() => () => request.current?.abort(), [])

  const resume = useEffectEvent(() => {
    if (running.active && aiImportEnabled) void run(true, false, running.retryAt)
  })
  useEffect(() => {
    const timer = window.setTimeout(() => resume(), 0)
    return () => window.clearTimeout(timer)
  }, [])

  async function run(retry: boolean, photoOnly = false, resumeAt = 0) {
    if (request.current) return
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    setBusy(true)
    if (!photoOnly) running.set(true, resumeAt)
    let workingDays = days
    let workingPlaces = places
    let keepRunning = false
    let capped = false
    const entries: { candidate: Candidate; match: GuideMatch }[] = []

    function updateDraft(nextDays: TripDay[], nextPlaces: TripPlace[]) {
      signal.throwIfAborted()
      applied.current = { days: nextDays, places: nextPlaces }
      workingDays = nextDays
      workingPlaces = nextPlaces
      apply(nextDays, nextPlaces)
    }

    function checkpoint(batch: typeof entries) {
      if (!batch.length) return
      const result = mergeGuideMatches(batch, workingDays, workingPlaces)
      capped ||= result.capped
      if (result.count) updateDraft(result.days, result.places)
    }

    function progress(detail = '') {
      const confirmed = workingPlaces.filter(place => place.guideStatus === 'confirmed').length
      const pending = workingPlaces.filter(place => ['pending', 'verifying'].includes(place.guideStatus || '')).length
      const review = workingPlaces.filter(place => ['review', 'missing', 'failed'].includes(place.guideStatus || '')).length
      setMessage(`已補齊 ${confirmed} 筆 · 待處理 ${pending} 筆 · 待補查 ${review} 筆。${detail}`)
    }

    async function wait(seconds: number) {
      signal.throwIfAborted()
      if (!photoOnly) running.set(true, Date.now() + seconds * 1000)
      progress(`額度恢復後會自動續跑，約 ${seconds} 秒。`)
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
      if (!photoOnly) running.set(true)
    }

    async function withQuota<T>(send: () => Promise<T>): Promise<T> {
      for (let attempt = 0; ; attempt++) {
        try { return await send() }
        catch (error) {
          if (!(error instanceof AiRateLimitError) || attempt >= 3) throw error
          await wait(error.retryAfter)
        }
      }
    }

    try {
      const remainingWait = Math.ceil((resumeAt - Date.now()) / 1000)
      if (remainingWait > 0) await wait(remainingWait)
      const topics = localGuideTopics(days, destination)
      const candidates = photoOnly
        ? places.filter(place => !place.imageUrl && !place.guidePendingSuggestion && place.category !== 'lodging' && place.name.trim())
          .map((place): Candidate => ({
            name: place.name, address: place.address, destination: place.guideArea || destination, placeId: place.id,
            mapUrl: place.mapUrl, stopIds: [], kind: place.guideKind === 'region' ? 'region' : 'scheduled',
            findPhoto: true, findDescription: false, photoArticle: place.researchSourceUrl || place.websiteUrl, category: place.category === 'restaurant' ? 'restaurant' : 'attraction',
          }))
        : collectGuideCandidates(days, places, false, topics)

      for (const candidate of candidates) entries.push({ candidate, match: {
        index: 0, name: candidate.name, category: candidate.category || (candidate.kind === 'recommendation' ? 'restaurant' : 'other'),
        status: candidate.evidenceToken ? 'verifying' : candidate.kind === 'recommendation' ? 'review' : 'pending',
        evidenceToken: candidate.evidenceToken,
      } })
      if (!photoOnly) checkpoint(entries)
      const fresh = entries.filter(entry => entry.match.status === 'pending' && (photoOnly || !entry.candidate.key || workingPlaces.some(place => place.guideKey === entry.candidate.key || place.id === entry.candidate.placeId)))
      progress(photoOnly ? '正在補照片。' : '正在查找資料來源。')
      for (let offset = 0; offset < fresh.length; offset += 6) {
        const batch = fresh.slice(offset, offset + 6)
        const { places: results } = await withQuota(() => researchTripPlaces(batch.map(({ candidate }) => {
          const { name, address, findPhoto, findDescription, photoArticle, destination: area, kind, category } = candidate
          return { name, address, findPhoto, findDescription, photoArticle, destination: area || destination, kind, category }
        }), 0, signal, true))
        batch.forEach((entry, index) => {
          entry.match = results.find(result => result.index === index) ?? { ...entry.match, status: 'failed' }
        })
        if (photoOnly) {
          const found = new Map(batch.map(({ candidate, match }) => [candidate.placeId, match]))
          updateDraft(workingDays, workingPlaces.map(place => {
            const match = found.get(place.id)
            const imageUrl = httpsLink(match?.imageUrl)
            const photoCreditUrl = httpsLink(match?.photoCreditUrl)
            return imageUrl && photoCreditUrl && match?.photoSource
              ? { ...place, imageUrl, photoCreditUrl, photoSource: match.photoSource, guidePhotoStatus: 'confirmed' } : match ? { ...place, guidePhotoStatus: 'missing' } : place
          }))
        } else checkpoint(batch)
        progress()
      }
      const pending = entries.filter(entry => entry.match.evidenceToken)
      while (pending.length) {
        const batch = pending.splice(0, 10)
        // Encoded evidence size is a conservative ceiling for article text and batch overhead.
        while (batch.length > 1 && batch.reduce((sum, entry) => sum + entry.match.evidenceToken!.length, 0) > 21000) {
          pending.unshift(batch.pop()!)
        }
        let remaining = batch
        for (let attempt = 0; remaining.length; attempt++) {
          const sent = remaining
          const result = await withQuota(() => verifyGuideSources(sent.map(entry => entry.match.evidenceToken!), signal))
          sent.forEach((entry, index) => {
            const match = result.places.find(place => place.index === index)
            if (match) entry.match = match
            else if (result.unavailable.includes(index)) entry.match = { ...entry.match, evidenceToken: undefined, status: 'failed' }
          })
          checkpoint(sent)
          remaining = sent.filter(entry => entry.match.evidenceToken)
          if (!remaining.length) break
          if (result.notices.includes('GROQ_RATE_LIMITED')) {
            if (attempt >= 3) throw new AiRateLimitError('PROVIDER_RATE_LIMITED', result.retryAfter)
            await wait(result.retryAfter)
          } else if (attempt >= 1) {
            remaining.forEach(entry => { entry.match = { ...entry.match, status: 'review' } })
            checkpoint(remaining)
            break
          }
        }
        progress()
      }
      progress(capped ? '已達地點數量上限。請確認後儲存旅程。' : '請確認後儲存旅程。')
    } catch {
      if (signal.aborted) {
        keepRunning = signal.reason instanceof DOMException
        if (signal.reason === 'itinerary-changed') progress('行程已更新，請重新整理。')
      } else {
        progress(retry ? '整理暫停，可按繼續整理接著處理。' : '整理暫停，已保留草稿，可接著處理。')
      }
    } finally {
      if (!photoOnly && !keepRunning) running.set(false)
      request.current = null
      setBusy(false)
    }
  }

  const importCandidates = collectGuideCandidates(days, places, true, localGuideTopics(days, destination))
  const candidateId = (candidate: Candidate) => candidate.placeId ?? candidate.stopIds[0] ?? candidate.key ?? ''
  const targets = importCandidates.filter(candidate => candidate.kind === 'recommendation' || !places.find(place => place.id === candidate.placeId)?.description).map(candidate => ({
    id: candidateId(candidate), name: candidate.name, address: candidate.address,
    area: candidate.destination, kind: candidate.kind,
  }))

  return <div className="guide-research">
    <div className="trip-places-heading">{heading}<div className="guide-toolbar">
      {aiImportEnabled && (busy ? <button className="map planner-secondary guide-icon-button" type="button" aria-label="暫停整理" title="暫停整理" onClick={()=>{request.current?.abort('paused');setMessage('已暫停。已保留目前草稿中的結果，請儲存旅程。')}}><Pause size={21}/></button> : <button className="map planner-secondary guide-icon-button" type="button" aria-label="整理旅程資料" title="整理旅程資料" disabled={!days.some(day=>day.stops.length||day.title||day.notes)} onClick={()=>void run(false)}><Sparkles size={21}/></button>)}
      {addButton}
      <TripToolbarMenu label="更多資料操作" icon={<Ellipsis size={22}/>}>
        {aiImportEnabled && places.some(place=>['pending','verifying'].includes(place.guideStatus||'')) && <button type="button" disabled={busy} onClick={event=>{event.currentTarget.closest('details')!.open=false;void run(true)}}><Play size={17}/>繼續整理</button>}
        {aiImportEnabled && places.some(place=>!place.imageUrl&&!place.guidePendingSuggestion) && <button type="button" disabled={busy} onClick={event=>{event.currentTarget.closest('details')!.open=false;void run(true,true)}}><ImagePlus size={18}/>只補照片</button>}
        <button type="button" onClick={event=>{event.currentTarget.closest('details')!.open=false;setExternalOpen(true)}}><RefreshCw size={18}/>補查缺少的資料</button>
      </TripToolbarMenu>
    </div></div>
    <ExternalGuideImport expanded={externalOpen} close={()=>setExternalOpen(false)} targets={targets} destination={destination} disabled={busy} apply={entries => {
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

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Sparkles, Ellipsis, ImagePlus, RefreshCw, X } from 'lucide-react'
import { AiRateLimitError, aiImportEnabled, researchTripPlaces, verifyGuideSources, type GuideMatch } from '../../services/aiImport'
import TripToolbarMenu from '../trips/TripToolbarMenu'
import ExternalGuideImport from './ExternalGuideImport'
import { guideSnapshotKey, httpsLink, type TripDay, type TripPlace } from '../trips/trips'
import { collectGuideCandidates, localGuideTopics, mergeGuideMatches, type Candidate } from './guideInventory'

const genericFood = /^(河粉|越南河粉|咖啡|越南咖啡|蛋咖啡|奶茶|春捲|法國麵包|pho|phở|coffee|egg coffee|banh mi|bánh mì)$/iu

function selectGuideChanges(preview: { days: TripDay[]; places: TripPlace[] }, days: TripDay[], places: TripPlace[], excluded: ReadonlySet<string>) {
  const proposed = new Map(preview.places.map(place => [place.id, place]))
  const original = new Map(places.map(place => [place.id, place]))
  const accepted = [...preview.places.filter(place => !excluded.has(place.id) || original.has(place.id))
    .map(place => excluded.has(place.id) ? original.get(place.id)! : place),
  ...places.filter(place => !proposed.has(place.id) && excluded.has(place.id))]
  const selectedDays = days.map(day => {
      const next = preview.days.find(item => item.id === day.id)
      return { ...day, stops: day.stops.map(stop => {
        const proposedStop = next?.stops.find(item => item.id === stop.id)
        if (!proposedStop || (proposedStop.placeId && excluded.has(proposedStop.placeId))
          || (stop.placeId && excluded.has(stop.placeId))) return stop
        return proposedStop
      }) }
  })
  const acceptedIds = new Set(accepted.map(place => place.id))
  const linkedIds = new Set(selectedDays.flatMap(day => day.stops.map(stop => stop.placeId)))
  return { days: selectedDays, places: [...accepted, ...places.filter(place => !acceptedIds.has(place.id) && linkedIds.has(place.id))] }
}

export default function TripGuideResearch({ days, places, destination, apply, heading, addButton }: {
  heading: ReactNode; addButton: ReactNode
  days: TripDay[]; places: TripPlace[]; destination: string; apply: (days: TripDay[], places: TripPlace[], inputKey: string) => boolean
}) {
  const request = useRef<AbortController | null>(null)
  const [mode, setMode] = useState<'organize' | 'photos' | null>(null)
  const [preview, setPreview] = useState<{ days: TripDay[]; places: TripPlace[]; inputKey: string } | null>(null)
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [externalOpen,setExternalOpen]=useState(false)
  const guideInput = guideSnapshotKey({ days, places, destination })
  const stalePreview = preview !== null && preview.inputKey !== guideInput
  useEffect(() => {
    request.current?.abort('itinerary-changed')
  }, [guideInput])
  useEffect(() => () => request.current?.abort(), [])

  async function run(photoOnly: boolean) {
    if (request.current) return
    const controller = new AbortController()
    const { signal } = controller
    request.current = controller
    setBusy(true)
    let workingDays = days
    let workingPlaces = places
    let capped = false
    const entries: { candidate: Candidate; match: GuideMatch }[] = []

    function updateDraft(nextDays: TripDay[], nextPlaces: TripPlace[]) {
      signal.throwIfAborted()
      workingDays = nextDays
      workingPlaces = nextPlaces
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
      signal.throwIfAborted()
      if (workingDays !== days || workingPlaces !== places) {
        const destinationName = destination.trim().toLocaleLowerCase()
        const existing = new Set(places.map(place => place.id))
        setExcluded(new Set(workingPlaces.filter(place => !existing.has(place.id) &&
          (place.name.trim().toLocaleLowerCase() === destinationName || genericFood.test(place.name.trim())))
          .map(place => place.id)))
        setPreview({ days: workingDays, places: workingPlaces, inputKey: guideInput })
      }
      progress(capped ? '已達地點數量上限。請確認預覽。' : '整理完成，請確認預覽。')
    } catch {
      if (!signal.aborted) setMessage('無法完成整理，請稍後再試。')
      else if (signal.reason === 'itinerary-changed') setMessage('行程已更新，請重新整理。')
    } finally {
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
      {aiImportEnabled && (busy
        ? <button className="map planner-secondary" type="button" onClick={() => {
          request.current?.abort('cancelled')
          setMessage('已取消整理。')
        }}><X size={18}/>取消整理</button>
        : <button className="map planner-secondary" type="button" disabled={!days.some(day => day.stops.length || day.title || day.notes)}
          onClick={() => { setPreview(null); setMode('organize') }}><Sparkles size={18}/>AI 整理資料</button>)}
      {addButton}
      <TripToolbarMenu label="更多資料操作" icon={<Ellipsis size={22}/>}>
        {aiImportEnabled && places.some(place=>!place.imageUrl&&!place.guidePendingSuggestion) && <button type="button" disabled={busy} onClick={event=>{event.currentTarget.closest('details')!.open=false;setPreview(null);setMode('photos')}}><ImagePlus size={18}/>只補照片</button>}
        <button type="button" onClick={event=>{event.currentTarget.closest('details')!.open=false;setExternalOpen(true)}}><RefreshCw size={18}/>補查缺少的資料</button>
      </TripToolbarMenu>
    </div></div>
    {mode && <section className="panel" aria-label="確認 AI 整理">
      <h3>{mode === 'photos' ? 'AI 補齊照片' : 'AI 整理資料'}</h3>
      <p>AI 會根據行程查找地點資料及圖片。結果會先顯示預覽，套用後仍可復原。</p>
      <div className="actions">
        <button className="button" type="button" onClick={() => { setMode(null); void run(mode === 'photos') }}>開始整理</button>
        <button className="map" type="button" onClick={() => setMode(null)}>取消</button>
      </div>
    </section>}
    {preview && <section className="panel" aria-label="AI 整理預覽">
      <h3>AI 整理預覽</h3>
      {stalePreview && <p role="alert">行程或地點已有更新，請重新整理後再套用。</p>}
      <p>套用前，原本的行程和地點資料會保留。</p>
      {preview.days.some((day, index) => JSON.stringify(day.stops) !== JSON.stringify(days[index]?.stops)) &&
        <p>套用時也會更新行程項目與地點資料的關聯。</p>}
      {(() => {
        const before = new Map(places.map(place => [place.id, place]))
        const after = new Map(preview.places.map(place => [place.id, place]))
        const groups = [
          { name: '新增', entries: preview.places.filter(place => !before.has(place.id)) },
          { name: '修改', entries: preview.places.filter(place => before.has(place.id) && JSON.stringify(before.get(place.id)) !== JSON.stringify(place)) },
          { name: '刪除', entries: places.filter(place => !after.has(place.id)) },
        ]
        return groups.map(group => <div key={group.name}><h4>{group.name}（{group.entries.length}）</h4>
          {group.entries.length > 0 && <ul>{group.entries.map(place => {
            const sources = preview.days.flatMap(day => day.stops.filter(stop => stop.placeId === place.id).map(stop => stop.title))
            return <li key={place.id}><label>
              <input type="checkbox" checked={!excluded.has(place.id)} onChange={event => {
                const checked = event.target.checked
                setExcluded(previous => {
                  const next = new Set(previous)
                  if (checked) next.delete(place.id)
                  else next.add(place.id)
                  return next
                })
              }}/>
              {place.name} · {place.guideStatus === 'confirmed' ? '來源已核對' : '待確認'}
              {sources.length > 0 && <small> · {sources.join('、')}</small>}
            </label></li>
          })}</ul>}</div>)
      })()}
      <div className="actions">
        <button className="button" type="button" disabled={stalePreview} onClick={() => {
          if (preview.inputKey !== guideInput) return
          const selected = selectGuideChanges(preview, days, places, excluded)
          if (JSON.stringify([selected.days, selected.places]) !== JSON.stringify([days, places])) {
            if (!apply(selected.days, selected.places, preview.inputKey)) {
              setMessage('旅程目前無法套用，請確認最新資料後重試。')
              return
            }
            setMessage('已套用整理結果。')
          }
          setPreview(null)
        }}>套用</button>
        <button className="map" type="button" onClick={() => { setPreview(null); setMessage('已取消整理。') }}>取消預覽</button>
      </div>
    </section>}
    <ExternalGuideImport expanded={externalOpen} close={()=>setExternalOpen(false)} targets={targets} destination={destination} disabled={busy} apply={entries => {
      const matches = entries.flatMap(entry => {
        const candidate = importCandidates.find(item => candidateId(item) === entry.id)
        return candidate ? [{ candidate, match: { ...entry, name: candidate.kind === 'recommendation' && entry.name ? entry.name : candidate.name, index: 0 } }] : []
      })
      const result = mergeGuideMatches(matches, days, places)
      if (result.count && !apply(result.days, result.places, guideInput)) return { ...result, count: 0 }
      return result
    }} />
    {message && <p role="status">{message}</p>}
  </div>
}

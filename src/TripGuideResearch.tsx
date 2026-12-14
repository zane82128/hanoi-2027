import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { aiImportEnabled, researchTripPlaces, type GuideCandidate, type GuideMatch } from './aiImport'
import ExternalGuideImport from './ExternalGuideImport'
import { emptyPlace, httpsLink, mapsLink, maxTripPlaces, placeLocation, type TripDay, type TripPlace } from './trips'

interface Candidate extends GuideCandidate {
  stopIds: string[]; placeId?: string; mapUrl: string
}

const normalized = (text: string) => text.normalize('NFKC').trim().toLowerCase()
const logistics = /^(?:(?:抵達|前往)?[^，。]{0,22}機場(?:第.{1,8}航廈)?$|搭(?:乘|機)|航班|前往飯店|返回飯店|飯店入住|寄放行李|退房|接機|送機|airport\b|flight\b|check[ -]?(?:in|out)\b)/iu

function collect(days: TripDay[], places: TripPlace[], done: Set<string>) {
  const grouped = new Map<string, Candidate>()
  for (const day of days) {
    for (const stop of day.stops) {
      if (done.has(stop.id)) continue
      const place = places.find(entry => entry.id === stop.placeId)
      if (place?.category === 'lodging' || (place?.description && (place.researchSourceUrl || place.websiteUrl))) continue
      const name = (place?.name || stop.title).trim()
        .replace(/^(?:早餐|午餐|晚餐|下午茶|宵夜|點心|參觀|造訪|遊覽)[：:\s·・-]+/u, '').slice(0, 120)
      if (!name || (!place && logistics.test(name))) continue
      const { address, mapUrl } = placeLocation(stop, place)
      const existing = place ?? places.find(entry => (mapUrl && mapsLink(entry.mapUrl) === mapUrl)
        || (normalized(entry.name) === normalized(name) && normalized(entry.address) === normalized(address)))
      if (existing?.category === 'lodging') continue
      const key = existing?.id || mapUrl || JSON.stringify([normalized(name), normalized(address)])
      const group = grouped.get(key)
      if (group) group.stopIds.push(stop.id)
      else grouped.set(key, {
        name, address: address.trim().slice(0, 160), mapUrl, placeId: existing?.id,
        findPhoto: !existing?.imageUrl, findDescription: !existing?.description, stopIds: [stop.id],
      })
    }
  }
  return [...grouped.values()]
}

function merge(matches: { candidate: Candidate; match: GuideMatch }[], days: TripDay[], places: TripPlace[]) {
  const updated = [...places]
  const links = new Map<string, string>()
  const touched = new Set<string>()
  const needsReview = new Set<string>()
  let capped = false
  for (const { candidate, match } of matches) {
    const index = updated.findIndex(entry => entry.id === candidate.placeId || (candidate.mapUrl && mapsLink(entry.mapUrl) === candidate.mapUrl)
      || (normalized(entry.name) === normalized(match.name) && normalized(entry.address) === normalized(candidate.address)))
    if (index < 0 && updated.length >= maxTripPlaces) { capped = true; continue }
    const place = updated[index] ?? { ...emptyPlace(), name: match.name, address: candidate.address, mapUrl: candidate.mapUrl }
    const website = httpsLink(match.websiteUrl)
    const imageUrl = httpsLink(match.imageUrl)
    const credit = httpsLink(match.photoCreditUrl)
    const photo = !place.imageUrl && imageUrl && credit && match.photoSource
      ? { imageUrl, photoSource: match.photoSource, photoCreditUrl: credit } : {}
    const next: TripPlace = {
      ...place, ...photo, category: place.category === 'other' ? match.category : place.category,
      address: place.address || match.address || '',
      description: place.description || match.description || '',
      websiteUrl: place.websiteUrl || website,
      researchSourceUrl: place.description ? place.researchSourceUrl ?? '' : website,
    }
    if (index < 0) updated.push(next)
    else updated[index] = next
    touched.add(next.id)
    if (!next.description) needsReview.add(next.id)
    for (const id of candidate.stopIds) links.set(id, next.id)
  }
  return {
    places: updated, count: touched.size, missing: needsReview.size, capped,
    days: days.map(day => ({ ...day, stops: day.stops.map(stop => {
      const placeId = links.get(stop.id)
      return placeId && !stop.placeId ? { ...stop, placeId } : stop
    }) })),
  }
}

export default function TripGuideResearch({ days, places, destination, apply }: {
  days: TripDay[]; places: TripPlace[]; destination: string; apply: (days: TripDay[], places: TripPlace[]) => void
}) {
  const request = useRef<AbortController | null>(null)
  const completed = useRef(new Set<string>())
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => () => request.current?.abort(), [days, places])

  async function run() {
    if (request.current) return
    const candidates = collect(days, places, completed.current)
    if (!candidates.length) {
      completed.current.clear()
      setMessage('沒有可整理的行程項目。')
      return
    }

    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    const matches: { candidate: Candidate; match: GuideMatch }[] = []
    const done = new Set(completed.current)
    let failure = ''
    try {
      for (let offset = 0; offset < candidates.length; offset += 8) {
        setMessage(`已檢查 ${offset} / ${candidates.length} 個項目…`)
        const batch = candidates.slice(offset, offset + 8)
        const found = await researchTripPlaces(batch.map(({ name, address, findPhoto, findDescription }) => ({ name, address, findPhoto, findDescription, destination })), controller.signal)
        if (controller.signal.aborted) return
        for (const match of found) {
          const candidate = batch[match.index]
          if (candidate) matches.push({ candidate, match })
        }
        for (const candidate of batch) candidate.stopIds.forEach(id => done.add(id))
      }
    } catch (error) {
      failure = error instanceof Error && ['SITE_RATE_LIMITED', 'PROVIDER_RATE_LIMITED'].includes(error.message)
        ? '已達 AI 用量上限。稍後可按同一按鈕繼續。'
        : '搜尋暫時中斷。稍後可按同一按鈕繼續。'
    } finally {
      request.current = null
      setBusy(false)
    }
    if (controller.signal.aborted) {
      setMessage('行程已變更，請重新整理。')
      return
    }
    completed.current = failure ? done : new Set()
    const result = merge(matches, days, places)
    if (result.count) apply(result.days, result.places)
    setMessage([
      result.count ? `已整理 ${result.count} 個餐廳或景點到草稿。請確認後儲存旅程。` : failure ? '' : '沒有找到可加入的餐廳或景點。',
      result.missing ? `有 ${result.missing} 個地點缺少可確認的介紹來源。` : '',
      result.capped ? '已達地點數量上限。' : '',
      failure,
    ].filter(Boolean).join(' '))
  }

  const importCandidates = collect(days, places, new Set())
  for (const place of places) {
    if (!['restaurant', 'attraction'].includes(place.category) || (place.description && (place.researchSourceUrl || place.websiteUrl))
      || importCandidates.some(candidate => candidate.placeId === place.id) || !place.name.trim()) continue
    importCandidates.push({
      name: place.name, address: place.address, mapUrl: place.mapUrl, placeId: place.id, findPhoto: false, stopIds: [],
    })
  }
  const targets = importCandidates.map(candidate => ({
    id: candidate.placeId ?? candidate.stopIds[0], name: candidate.name, address: candidate.address,
  }))

  return <div>
    {aiImportEnabled && <button type="button" className="map planner-secondary" disabled={busy || !days.some(day => day.stops.length)}
      onClick={() => void run()}><Sparkles size={17} />{busy ? 'AI 正在整理…' : 'AI 一鍵整理餐廳與景點'}</button>}
    <ExternalGuideImport targets={targets} destination={destination} disabled={busy} apply={entries => {
      const matches = entries.flatMap(entry => {
        const candidate = importCandidates.find(item => (item.placeId ?? item.stopIds[0]) === entry.id)
        return candidate ? [{ candidate, match: { ...entry, name: candidate.name, index: 0 } }] : []
      })
      const result = merge(matches, days, places)
      if (result.count) apply(result.days, result.places)
      return result
    }} />
    {message && <p role="status">{message}</p>}
  </div>
}

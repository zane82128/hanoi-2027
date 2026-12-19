import { venueNameKey } from '../../shared/guideNames'
import { splitScheduleNotes } from '../../shared/splitSchedule'
import type { GuideCandidate, GuideDayContext, GuideMatch, GuideTopic } from '../../services/aiImport'
import { emptyPlace, httpsLink, mapsLink, maxTripPlaces, placeLocation, type GuideKind, type TripDay, type TripPlace } from '../trips/trips'

export interface Candidate extends GuideCandidate {
  stopIds: string[]; placeId?: string; mapUrl: string
  evidenceToken?: string; key?: string; dayIds?: string[]; kind?: GuideKind
}

const normalized = (text: string) => text.normalize('NFKC').trim().toLowerCase()
const logistics = /^(?:(?:抵達|前往)?[^，。]{0,22}機場(?:第.{1,8}航廈)?$|搭(?:乘|機|車)|航班|(?:[一二三四五六七八九十\d]+人)?包車|前往飯店|返回飯店|返回河[內内](?:[，、, ]|$)|飯店(?:入住|退房)|寄放行李|退房|接機|送機|airport\b|flight\b|check[ -]?(?:in|out)\b)/iu

const publicTerms = [
  ['河內', /河[內内]|hà nội|hanoi/iu, 'region'],
  ['寧平', /[寧宁]平|ninh bình|ninh binh/iu, 'region'],
  ['下龍灣', /下[龍龙][灣湾]|hạ long|ha long/iu, 'region'],
  ['蛋咖啡', /蛋咖啡|cà phê trứng|egg coffee/iu, 'recommendation'],
  ['河粉', /河粉|phở|\bpho\b/iu, 'recommendation'],
  ['越南烤肉米線', /烤肉米[線线]|bún chả/iu, 'recommendation'],
  ['越南法國麵包', /法[國国][麵面]包|bánh mì/iu, 'recommendation'],
] as const

const blocked = /(?:@|https?:\/\/|訂位代碼|護照|預訂編號|booking (?:code|reference)|passport|\d[\d -]{7,}\d)/iu
const transfer = /(?:機場|航廈|\bairport\b|\bEVA\s+[A-Z]*\d+|搭機|登船、午餐|遊輪早餐|船上晚餐|飯店退房)/iu
const optionalActivity = /^(?:午餐|晚餐|市區咖啡廳|河內美食|啤酒街或返回飯店)(?:[、，,（(]|$)/u
const vague = /^(?:早餐|午餐|晚餐|自由行|自由活動|市區自由活動|休息|買東西|晚餐與自由活動)$/u
const areaKey = (value: string) => publicTerms.find(([, pattern, kind]) => kind === 'region' && pattern.test(value))?.[0] ?? normalized(value)
function topicKey(kind: GuideKind, name: string, area: string) {
  const alias = publicTerms.find(([, pattern, type]) => kind === type && pattern.test(name))?.[0]
  return `${kind}:${alias || normalized(name)}:${kind === 'region' ? '' : areaKey(area)}`
}

function placeNameKey(name: string) {
  if (/(?:河[內内]大教堂|聖若瑟主教座堂|st\.? joseph.{0,4}cathedral)/iu.test(name)) return 'hanoi-cathedral'
  if (/(?:三十六古街|三十六行街|old quarter.{0,4}hanoi|phố cổ hà nội)/iu.test(name)) return 'hanoi-old-quarter'
  return normalized(name)
}

function categoryHint(name: string): GuideCandidate['category'] {
  if (/大教堂|寺廟|寺庙|教堂|博物館|博物馆|玉山祠|三十六古街|長安名勝群|舞洞|碧洞寺|還劍湖|夜市|火車街|陶瓷村|西湖|鎮國寺|cathedral|museum|pagoda/iu.test(name)) return 'attraction'
  if (/餐廳|餐厅|餐館|restaurant|quán|nhà hàng|phở\s*\d+|bánh mì\s*\d+|bánh cuốn\s+bà|bún chả\s+[a-zà-ỹ]/iu.test(name)) return 'restaurant'
  return undefined
}

export function arrangedVenueNames(days: TripDay[], places: TripPlace[]) {
  const known = new Map<string, string>()
  for (const stop of days.flatMap(day => day.stops)) {
    const place = places.find(entry => entry.id === stop.placeId)
    const name = cleanName(place?.name || stop.title)
    if (!publicName(name) || (place?.category !== 'restaurant' && categoryHint(name) !== 'restaurant')) continue
    known.set(venueNameKey(name), name.slice(0, 90))
  }
  return [...known.values()].slice(0, 10)
}

function cleanName(title: string) {
  return title.trim().replace(/^(?:早餐|午餐|晚餐|下午茶|宵夜|點心|參觀|造訪|遊覽)[：:\s·・-]+/u, '').slice(0, 120)
}

function publicName(name: string) {
  return Boolean(name && !blocked.test(name) && !logistics.test(name) && !transfer.test(name) && !optionalActivity.test(name) && !vague.test(name))
}

export function guideDayContext(days: TripDay[]): GuideDayContext[] {
  return days.map(day => {
    const travelText = [day.title, day.notes, ...day.stops.map(stop => stop.title)].join(' ')
    return {
      title: blocked.test(day.title) ? '' : day.title.replace(/\s+/g, ' ').slice(0, 100),
      stops: day.stops.map(stop => cleanName(stop.title)).filter(publicName).slice(0, 5).map(title => title.replace(/\s+/g, ' ').slice(0, 55)),
      terms: publicTerms.filter(([, pattern]) => pattern.test(travelText)).map(([name]) => name),
    }
  })
}

export function localGuideTopics(days: TripDay[], destination: string): GuideTopic[] {
  return days.flatMap((day, index) => {
    const titleArea = publicTerms.find(([, pattern, kind]) => kind === 'region' && pattern.test(day.title))?.[0]
    const area = titleArea || publicTerms.find(([, pattern, kind]) => kind === 'region' && pattern.test(day.notes))?.[0] || destination
    const text = [day.title, day.notes, ...day.stops.map(stop => stop.title)].join(' ')
    return publicTerms.flatMap(([name, pattern, kind]) => pattern.test(kind === 'region' ? day.title || day.notes : text)
      ? [{ day: index, name, area, kind }] : [])
  })
}

export function collectGuideCandidates(days: TripDay[], places: TripPlace[], retry = false, topics: GuideTopic[] = []) {
  const grouped = new Map<string, Candidate>()
  const isDone = (place?: TripPlace) => {
    if (place?.guideStatus === 'review' && !place.guideEvidence) return !retry
    return Boolean(place && ((place.description && (place.researchSourceUrl || place.websiteUrl))
      || place.guideStatus === 'confirmed' || (!retry && place.guideStatus === 'missing')))
  }
  function add(candidate: Candidate, existing?: TripPlace) {
    if (isDone(existing) || existing?.category === 'lodging') return
    const key = existing?.id || candidate.key || candidate.mapUrl || JSON.stringify([placeNameKey(candidate.name), normalized(candidate.address)])
    const group = grouped.get(key)
    if (group) {
      group.stopIds.push(...candidate.stopIds)
      group.dayIds = [...new Set([...(group.dayIds ?? []), ...(candidate.dayIds ?? [])])]
    } else grouped.set(key, { ...candidate, placeId: existing?.id, evidenceToken: existing?.guideEvidence, key })
  }
  const areas = new Map(topics.filter(topic => topic.kind === 'region').map(topic => [topic.day, topic.name]))
  days.forEach((day, index) => {
    for (const note of splitScheduleNotes(day.notes, day.stops, 40).additions) {
      const name = cleanName(note.title)
      const category = categoryHint(name)
      if (!category || !publicName(name) || day.stops.some(stop => placeNameKey(cleanName(stop.title)) === placeNameKey(name))) continue
      const existing = places.find(place => placeNameKey(place.name) === placeNameKey(name))
      add({ name, address: '', mapUrl: '', kind: 'scheduled', category, destination: areas.get(index),
        dayIds: [day.id], findPhoto: !existing?.imageUrl, findDescription: !existing?.description, stopIds: [] }, existing)
    }
    for (const stop of day.stops) {
      const place = places.find(entry => entry.id === stop.placeId)
      const name = cleanName(place?.name || stop.title)
        .replace(/^(?:飯店入住[、，,]\s*)/u, '')
        .replace(/[，,]\s*(?:搭船遊覽|登高欣賞山水).*$/u, '')
        .replace(/[（(](?:建議|視[^）)]*|依[^）)]*|可選)[）)]$/u, '').trim()
      if (!publicName(name) || (!place && /^(?:蛋咖啡(?: cà phê trứng)?|咖啡|河粉|越南烤肉米[線线](?: bún chả)?|bún chả|phở|cà phê trứng|越南法[國国][麵面]包|bánh mì)$/iu.test(name)
        && !mapsLink(stop.location) && !mapsLink(stop.mapUrl))) continue
      const { address, mapUrl } = placeLocation(stop, place)
      const existing = place ?? places.find(entry => (mapUrl && mapsLink(entry.mapUrl) === mapUrl)
        || (placeNameKey(entry.name) === placeNameKey(name) && normalized(entry.address) === normalized(address)))
      const hint = categoryHint(name) || (place?.category === 'restaurant' ? 'restaurant' : undefined)
      const knownCategory = ['restaurant', 'attraction'].includes(existing?.category ?? '') ? existing?.category as GuideCandidate['category'] : undefined
      add({
        name, address: blocked.test(address) ? '' : address.trim().slice(0, 160), mapUrl,
        kind: 'scheduled', category: !existing?.description ? hint || knownCategory : knownCategory || hint,
        destination: areas.get(index), dayIds: [day.id],
        findPhoto: !existing?.imageUrl, findDescription: existing?.guideStatus === 'review' || !(existing?.description && (existing.researchSourceUrl || existing.websiteUrl)), stopIds: [stop.id],
      }, existing)
    }
  })
  for (const topic of topics) {
    const day = days[topic.day]
    if (!day || !publicName(topic.name) || (topic.kind === 'region' && categoryHint(topic.name))) continue
    const key = topicKey(topic.kind, topic.name, topic.area)
    const existing = places.find(place => place.guideKey === key)
    add({ name: topic.name, address: '', mapUrl: '', destination: topic.area, kind: topic.kind,
      category: topic.kind === 'region' ? 'attraction' : undefined, key, dayIds: [day.id],
      findPhoto: topic.kind === 'region' && !existing?.imageUrl, findDescription: true, stopIds: [] }, existing)
  }
  for (const place of places) {
    if (!publicName(place.name) || (!place.guideKind && !['restaurant', 'attraction'].includes(place.category))
      || grouped.has(place.id) || (place.guideKind === 'recommendation' && !place.guidePendingSuggestion)) continue
    add({ name: place.guideTarget || place.name, address: blocked.test(place.address) ? '' : place.address,
      mapUrl: place.mapUrl, destination: place.guideArea, kind: place.guideKind || 'scheduled',
      category: ['restaurant', 'attraction'].includes(place.category) ? place.category as GuideCandidate['category'] : undefined,
      dayIds: place.guideDayIds, findPhoto: !place.imageUrl, findDescription: true, stopIds: [] }, place)
  }
  return [...grouped.values()]
}

export function mergeGuideMatches(matches: { candidate: Candidate; match: GuideMatch }[], days: TripDay[], places: TripPlace[]) {
  const updated = [...places]
  const links = new Map<string, string>()
  const touched = new Set<string>()
  const arranged = new Set(arrangedVenueNames(days, places).map(venueNameKey))
  const needsReview = new Set<string>()
  let capped = false
  for (const { candidate, match } of matches) {
    const index = updated.findIndex(entry => entry.id === candidate.placeId || (candidate.key && candidate.key === entry.guideKey) || (candidate.mapUrl && mapsLink(entry.mapUrl) === candidate.mapUrl)
      || (normalized(entry.name) === normalized(match.name) && normalized(entry.address) === normalized(candidate.address)))
    if (index < 0 && updated.length >= maxTripPlaces) { capped = true; continue }
    const place = updated[index] ?? { ...emptyPlace(), name: match.name, address: candidate.address, mapUrl: candidate.mapUrl }
    const website = httpsLink(match.websiteUrl)
    const imageUrl = httpsLink(match.imageUrl)
    const credit = httpsLink(match.photoCreditUrl)
    const photo = !place.imageUrl && imageUrl && credit && match.photoSource
      ? { imageUrl, photoSource: match.photoSource, photoCreditUrl: credit } : {}
    const kind = place.guideKind || candidate.kind || 'scheduled'
    const next: TripPlace = {
      ...place, ...photo,
      ...(kind === 'recommendation' && match.description && place.guidePendingSuggestion && match.name !== candidate.name ? { name: match.name } : {}), category: place.category === 'other' || (place.guideKey && !place.description && match.description) ? match.category : place.category,
      guideKind: kind, guideKey: place.guideKey || candidate.key || '',
      guideStatus: (match.description && website) || (place.guideStatus !== 'review' && place.description && (place.researchSourceUrl || place.websiteUrl))
        ? 'confirmed' : match.status || (place.guideStatus === 'review' ? 'review' : 'missing'),
      guideEvidence: match.evidenceToken || '',
      guideDayIds: [...new Set([...(place.guideDayIds ?? []), ...(candidate.dayIds ?? [])])],
      guideArea: candidate.destination || place.guideArea || '',
      ...(candidate.kind === 'recommendation' ? { guideTarget: candidate.name, guidePendingSuggestion: !match.description } : {}),
      ...(imageUrl && credit && match.photoSource ? { guidePhotoStatus: 'confirmed' } : {}),
      address: place.address || match.address || '',
      description: place.description || match.description || '',
      websiteUrl: place.websiteUrl || website,
      researchSourceUrl: place.researchSourceUrl || website,
    }
    if (index < 0) updated.push(next)
    else updated[index] = next
    touched.add(next.id)
    let acceptedSuggestion = false
    for (const suggestion of match.suggestions ?? []) {
      if (arranged.has(venueNameKey(suggestion.name))) continue
      const key = `suggested:${normalized(suggestion.name)}:${areaKey(suggestion.address || candidate.destination || '')}`
      if (updated.some(entry => entry.guideKey === key)) {
        acceptedSuggestion = true
        continue
      }
      if (updated.length >= maxTripPlaces) { capped = true; break }
      acceptedSuggestion = true
      updated.push({ ...emptyPlace(), name: suggestion.name, category: suggestion.category, address: suggestion.address,
        description: suggestion.description, websiteUrl: suggestion.websiteUrl, researchSourceUrl: suggestion.websiteUrl,
        guideKind: 'recommendation', guideKey: key, guideStatus: 'confirmed', guideDayIds: candidate.dayIds ?? [],
        guideArea: candidate.destination || '', guideTarget: candidate.name, guidePendingSuggestion: false })
    }
    if (acceptedSuggestion) {
      const target = updated.findIndex(entry => entry.id === next.id)
      updated[target] = { ...next, guideStatus: 'confirmed', guidePendingSuggestion: true }
    }
    if (!next.description && !acceptedSuggestion) needsReview.add(next.id)
    if (match.status !== 'review' || candidate.category) for (const id of candidate.stopIds) links.set(id, next.id)
  }
  return {
    places: updated, count: touched.size, missing: needsReview.size, capped,
    days: days.map(day => ({ ...day, stops: day.stops.map(stop => {
      const placeId = links.get(stop.id)
      return placeId && !stop.placeId ? { ...stop, placeId } : stop
    }) })),
  }
}


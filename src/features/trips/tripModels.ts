import type { StopCategory } from '../../shared/stopCategories'

export const sharingLabels = {
  private: '私人',
  view: '持連結可查看',
  edit: '持連結且登入 Google 可共編',
} as const
export const hanoiTripId = 'Hanoi2027PublicTrip1'
export const tripLink = (id: string, edit = false) => '#trip/' + id + (edit ? '/edit' : '')

export function tripShareLink(id: string) {
  const url = new URL(window.location.pathname, window.location.origin)
  url.searchParams.set('trip', id)
  return url.href
}

export type Sharing = keyof typeof sharingLabels
export interface TripStop {
  id: string; title: string; time: string; location: string; note: string
  placeId?: string; mapUrl?: string; category?: StopCategory
}

export function mergeStopForPlace(base: TripStop, edited: TripStop, latest: TripStop, placeId: string) {
  if (latest.placeId !== base.placeId) return null
  const merged = { ...latest, placeId }
  const fields = ['title', 'time', 'location', 'note', 'mapUrl', 'category'] as const
  for (const field of fields) {
    if (edited[field] === base[field]) continue
    if (latest[field] !== base[field] && latest[field] !== edited[field]) return null
    if (edited[field] === undefined) Reflect.deleteProperty(merged, field)
    else Object.assign(merged, { [field]: edited[field] })
  }
  return merged
}
export const placeCategories = {
  restaurant: '餐廳', attraction: '景點', lodging: '住宿', other: '其他',
} as const
export const guideStatuses = {
  pending: '待查', verifying: '待核對來源', confirmed: '已找到來源', review: '待確認', missing: '找不到可靠來源', failed: '搜尋失敗',
} as const
export type GuideStatus = keyof typeof guideStatuses
export type GuideKind = 'region' | 'scheduled' | 'recommendation'
export interface TripPlace {
  id: string; name: string; category: keyof typeof placeCategories
  address: string; mapUrl: string; imageUrl: string; photoSource: string
  description?: string; websiteUrl?: string; photoCreditUrl?: string; researchSourceUrl?: string
  guideKind?: GuideKind; guideStatus?: GuideStatus; guidePhotoStatus?: GuideStatus; guideKey?: string; guideDayIds?: string[]; guideArea?: string
  guideEvidence?: string
  guideTarget?: string; guidePendingSuggestion?: boolean
}
export const maxTripPlaces = 100
export function emptyPlace(): TripPlace {
  return { id: crypto.randomUUID(), name: '', category: 'other', address: '', mapUrl: '', imageUrl: '', photoSource: '' }
}

export function httpsLink(value: string | undefined) {
  if (!value || value.length > 2048) return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''
  } catch { return '' }
}

export function mapsLink(value: string | undefined) {
  const safe = httpsLink(value)
  if (!safe) return ''
  const url = new URL(safe)
  if (url.port) return ''
  if (url.hostname === 'maps.app.goo.gl' && /^\/[A-Za-z0-9]{5,40}\/?$/.test(url.pathname)) return safe
  return url.hostname === 'www.google.com' && /^\/maps(?:\/|$)/.test(url.pathname) ? safe : ''
}

export function placeLocation(stop: Pick<TripStop, 'location' | 'mapUrl'>, place?: TripPlace) {
  const legacyLink = mapsLink(stop.location)
  return {
    address: place?.address || (legacyLink ? '' : stop.location),
    mapUrl: mapsLink(place?.mapUrl) || mapsLink(stop.mapUrl) || legacyLink,
    query: place ? [place.name, place.address].filter(Boolean).join(' ') : stop.location,
  }
}

export function detachPlace(stop: TripStop, place: TripPlace): TripStop {
  const next = { ...stop }
  delete next.placeId
  const location = placeLocation(stop, place)
  next.location = location.address || place.name
  if (location.mapUrl) next.mapUrl = location.mapUrl
  return next
}
export interface TripDay { id: string; title: string; lodging: string; notes: string; stops: TripStop[]; stopOrder?: 'time' | 'manual' }

export function parseStopTime(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?:\s*[-–—~～]\s*((?:[01]\d|2[0-3]):[0-5]\d))?$/.exec(value.trim())
  if (!match) return null
  const start = `${match[1]}:${match[2]}`
  return { start, end: match[3] ?? '' }
}

export function orderedStops(day: TripDay) {
  if (day.stopOrder === 'manual') return day.stops
  return day.stops.map(stop => ({ stop, start: parseStopTime(stop.time)?.start ?? '99:99' }))
    .sort((a, b) => a.start.localeCompare(b.start)).map(({ stop }) => stop)
}
export interface Trip {
  id: string; owner: string; title: string; destination: string; startDate: string; endDate?: string; coverUrl?: string; coverImage?: string
  sharing: Sharing; sharingVersion?: 2; days: TripDay[]; places: TripPlace[]; revision: number
}

export function guideSnapshotKey({ days, places, destination }: Pick<Trip, 'days' | 'places' | 'destination'>) {
  return JSON.stringify([days, places, destination], (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value)
}
export function tripCoverSource(trip: Pick<Trip, 'coverImage' | 'coverUrl'>) {
  return typeof trip.coverImage === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(trip.coverImage)
    ? trip.coverImage
    : httpsLink(trip.coverUrl)
}

export type TripSeed = Pick<Trip, 'title' | 'destination' | 'startDate' | 'endDate' | 'days' | 'coverImage'>

export const emptyDay = (): TripDay => ({ id: crypto.randomUUID(), title: '', lodging: '', notes: '', stops: [] })
export const emptyStop = (): TripStop => ({ id: crypto.randomUUID(), title: '', time: '', location: '', note: '' })

export function parseTrip(id: string, data: unknown): Trip {
  const trip = data as Omit<Trip, 'id'> | undefined
  if (!trip || ![trip.owner, trip.title, trip.destination, trip.startDate].every(value => typeof value === 'string')
    || !Object.hasOwn(sharingLabels, trip.sharing) || !Number.isSafeInteger(trip.revision)
    || !Array.isArray(trip.days) || trip.days.length === 0
    || trip.days.some(day => !day || ![day.id, day.title, day.lodging, day.notes].every(value => typeof value === 'string')
      || !Array.isArray(day.stops) || day.stops.some(stop => !stop
        || ![stop.id, stop.title, stop.time, stop.location, stop.note].every(value => typeof value === 'string')))) {
    throw new Error('INVALID_TRIP')
  }
  const places = Array.isArray(trip.places) ? trip.places.slice(0, maxTripPlaces).filter(place =>
    place && [place.id, place.name, place.address, place.mapUrl, place.imageUrl, place.photoSource].every(value => typeof value === 'string')
    && Object.hasOwn(placeCategories, place.category)) : []
  return { ...trip, places: places.map(place => ({
    ...place,
    description: typeof place.description === 'string' ? place.description.slice(0, 1200) : '',
    websiteUrl: typeof place.websiteUrl === 'string' ? place.websiteUrl.slice(0, 2048) : '',
    photoCreditUrl: httpsLink(place.photoCreditUrl),
    researchSourceUrl: httpsLink(place.researchSourceUrl),
    ...(Array.isArray(place.guideDayIds) ? { guideDayIds: place.guideDayIds.filter(id => typeof id === 'string').slice(0, 60) } : {}),
  })), id }
}

export const maxTripDays = 60

export function tripDateRangeError(startDate: string, endDate?: string) {
  if (startDate && tripDate(startDate, 0) !== startDate) return '請輸入有效的旅程日期。'
  if (!endDate) return ''
  if (!startDate) return '請先設定出發日期。'
  if (tripDate(startDate, 0) !== startDate || tripDate(endDate, 0) !== endDate) return '請輸入有效的旅程日期。'
  return endDate < startDate ? '結束日期不能早於出發日期。' : ''
}

export function tripDateRangeDays(startDate: string, endDate?: string) {
  if (!endDate || tripDateRangeError(startDate, endDate)) return 1
  return (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000 + 1
}

export function tripDate(startDate: string, offset: number) {
  if (!startDate) return ''
  const date = new Date(startDate + 'T00:00:00Z')
  if (!Number.isFinite(date.valueOf())) return ''
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function tripEndDate(trip: Trip) {
  return trip.endDate && !tripDateRangeError(trip.startDate, trip.endDate)
    ? trip.endDate
    : tripDate(trip.startDate, trip.days.length - 1)
}

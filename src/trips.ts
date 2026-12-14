import { connection } from './sharedItinerary'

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
  placeId?: string; mapUrl?: string
}
export const placeCategories = {
  restaurant: '餐廳', attraction: '景點', lodging: '住宿', other: '其他',
} as const
export interface TripPlace {
  id: string; name: string; category: keyof typeof placeCategories
  address: string; mapUrl: string; imageUrl: string; photoSource: string
  description?: string; websiteUrl?: string; photoCreditUrl?: string; researchSourceUrl?: string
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
export interface TripDay { id: string; title: string; lodging: string; notes: string; stops: TripStop[] }
export interface Trip {
  id: string; owner: string; title: string; destination: string; startDate: string
  sharing: Sharing; days: TripDay[]; places: TripPlace[]; revision: number
}
export type TripSeed = Pick<Trip, 'title' | 'destination' | 'startDate' | 'days'>

export const emptyDay = (): TripDay => ({ id: crypto.randomUUID(), title: '', lodging: '', notes: '', stops: [] })
export const emptyStop = (): TripStop => ({ id: crypto.randomUUID(), title: '', time: '', location: '', note: '' })

function parseTrip(id: string, data: unknown): Trip {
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
  })), id }
}

export function watchTrip(id: string, loaded: (trip: Trip | null) => void, failed: () => void) {
  let active = true
  let unsubscribe: (() => void) | undefined
  void connection?.then(({ firestore, db }) => {
    if (!active) return
    unsubscribe = firestore.onSnapshot(firestore.doc(db, 'trips', id), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
      try {
        loaded(snapshot.exists() ? parseTrip(id, snapshot.data()) : null)
      } catch {
        failed()
      }
    }, failed)
  }).catch(failed)
  return () => { active = false; unsubscribe?.() }
}

export function watchOwnedTrips(uid: string, loaded: (trips: Trip[]) => void, failed: () => void) {
  let active = true
  let unsubscribe: (() => void) | undefined
  void connection?.then(({ firestore, db }) => {
    if (!active) return
    const query = firestore.query(firestore.collection(db, 'trips'), firestore.where('owner', '==', uid))
    unsubscribe = firestore.onSnapshot(query, { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache) return
      try {
        loaded(snapshot.docs.map(doc => parseTrip(doc.id, doc.data()))
          .sort((first, second) => first.title.localeCompare(second.title, 'zh-TW')))
      } catch {
        failed()
      }
    }, failed)
  }).catch(failed)
  return () => { active = false; unsubscribe?.() }
}

export function watchFavoriteIds(uid: string, loaded: (ids: string[]) => void, failed: () => void) {
  let active = true
  let stop: (() => void) | undefined
  void connection?.then(({ firestore, db }) => {
    if (!active) return
    stop = firestore.onSnapshot(firestore.collection(db, 'tripFavorites', uid, 'trips'),
      snapshot => loaded(snapshot.docs.map(doc => doc.id)), failed)
  }).catch(failed)
  return () => { active = false; stop?.() }
}

export async function setTripFavorite(uid: string, id: string, favorite: boolean) {
  const client = await connection
  if (!client) throw new Error('UNAVAILABLE')
  const { firestore, db } = client
  const ref = firestore.doc(db, 'tripFavorites', uid, 'trips', id)
  if (favorite) await firestore.setDoc(ref, { addedAt: firestore.serverTimestamp() })
  else await firestore.deleteDoc(ref)
}

export async function createTrip(owner: string, title: string, seed?: TripSeed) {
  const client = await connection
  if (!client) throw new Error('UNAVAILABLE')
  const { firestore, db } = client
  const ref = await firestore.addDoc(firestore.collection(db, 'trips'), {
    owner, title: title.trim(), destination: seed?.destination.trim() ?? '',
    startDate: seed?.startDate ?? '', sharing: 'private',
    days: seed?.days ?? [emptyDay()], revision: 1, updatedAt: firestore.serverTimestamp(),
  })
  return ref.id
}

export async function updateTrip(trip: Trip): Promise<Trip> {
  const client = await connection
  if (!client) throw new Error('UNAVAILABLE')
  const { firestore, db } = client
  const ref = firestore.doc(db, 'trips', trip.id)
  return firestore.runTransaction(db, async transaction => {
    const before = await transaction.get(ref)
    if (before.data()?.revision !== trip.revision) throw new Error('TRIP_CHANGED')
    const next = { ...trip, title: trip.title.trim(), destination: trip.destination.trim(), revision: trip.revision + 1 }
    const { title, destination, startDate, sharing, days, places, revision } = next
    const fields = { title, destination, startDate, sharing, days, revision, updatedAt: firestore.serverTimestamp() }
    transaction.update(ref, places.length || before.data()?.places ? { ...fields, places } : fields)
    return next
  })
}

export async function deleteTrip(trip: Trip) {
  const client = await connection
  if (!client) throw new Error('UNAVAILABLE')
  const { firestore, db } = client
  const ref = firestore.doc(db, 'trips', trip.id)
  await firestore.runTransaction(db, async transaction => {
    const current = await transaction.get(ref)
    if (!current.exists()) return
    if (current.data().revision !== trip.revision) throw new Error('TRIP_CHANGED')
    transaction.set(firestore.doc(db, 'deletedTrips', trip.id), {
      owner: current.data().owner, deletedAt: firestore.serverTimestamp(),
    })
    transaction.delete(ref)
  })
}

export function tripDate(startDate: string, offset: number) {
  if (!startDate) return ''
  const date = new Date(startDate + 'T00:00:00Z')
  if (!Number.isFinite(date.valueOf())) return ''
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

import { inviteOwnerName, newShareToken, viewProjection } from './tripSharingModels'
import { connection } from '../../services/sharedItinerary'
import { activitySummary } from './tripCompanions'
import { emptyDay, parseTrip, type Trip, type TripSeed } from './tripModels'

export * from './tripModels'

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
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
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
  const { firestore, db, auth } = client
  const ref = firestore.doc(firestore.collection(db, 'trips'))
  const token = newShareToken()
  const batch = firestore.writeBatch(db)
  batch.set(ref, {
    owner, title: title.trim(), destination: seed?.destination.trim() ?? '',
    startDate: seed?.startDate ?? '', sharing: 'private', sharingVersion: 2,
    days: seed?.days ?? [emptyDay()], revision: 1, updatedAt: firestore.serverTimestamp(),
    ...(seed?.endDate ? { endDate: seed.endDate } : {}),
    ...(seed?.coverImage ? { coverImage: seed.coverImage } : {}),
  })
  batch.set(firestore.doc(db, 'tripShareSettings', ref.id), { viewLinkToken: null, editLinkToken: token, revision: 1, updatedAt: firestore.serverTimestamp(), migrationNoticeSeenAt: firestore.serverTimestamp() })
  batch.set(firestore.doc(db, 'tripEditLinks', token), { tripId: ref.id, ownerUid: owner, createdAt: firestore.serverTimestamp() })
  batch.set(firestore.doc(db, 'tripInvitePreviews', token), {
    tripId: ref.id, title: title.trim(), inviter: inviteOwnerName(auth.currentUser?.displayName),
  })
  await batch.commit()
  return ref.id
}

export async function updateTrip(trip: Trip): Promise<Trip> {
  const client = await connection
  if (!client) throw new Error('UNAVAILABLE')
  const { firestore, db, auth } = client
  const ref = firestore.doc(db, 'trips', trip.id)
  const saved = await firestore.runTransaction(db, async transaction => {
    const before = await transaction.get(ref)
    if (before.data()?.revision !== trip.revision) throw new Error('TRIP_CHANGED')
    const current = before.data()!
    const next = { ...trip, ...(current.sharingVersion === 2 ? { sharing: 'private' as const, sharingVersion: 2 as const } : {}), title: trip.title.trim(), destination: trip.destination.trim(), revision: trip.revision + 1 }
    const { title, destination, startDate, sharing, days, places, revision } = next
    const settings = current.owner === auth.currentUser?.uid && current.sharingVersion === 2
      ? (await transaction.get(firestore.doc(db, 'tripShareSettings', trip.id))).data()
      : undefined
    if (settings?.editLinkToken && title !== current.title) {
      transaction.set(firestore.doc(db, 'tripInvitePreviews', settings.editLinkToken), {
        tripId: trip.id, title, inviter: inviteOwnerName(auth.currentUser?.displayName),
      })
    }
    const fields = { title, destination, startDate, sharing, days, revision, updatedAt: firestore.serverTimestamp() }
    transaction.update(ref, {
      ...fields,
      ...(Object.hasOwn(current, 'activeViewToken') ? { activeViewToken: firestore.deleteField() } : {}),
      ...(places.length || current.places ? { places } : {}),
      ...(next.endDate !== current.endDate ? { endDate: next.endDate || firestore.deleteField() } : {}),
      ...(next.coverImage !== current.coverImage ? { coverImage: next.coverImage || firestore.deleteField() } : {}),
      ...(next.coverUrl !== current.coverUrl ? { coverUrl: next.coverUrl || firestore.deleteField() } : {}),
    })
    if (settings?.viewLinkToken) {
      transaction.set(firestore.doc(db, 'tripViewLinks', settings.viewLinkToken), viewProjection(next, trip.id))
    }
    const actor = auth.currentUser
    if (!actor) throw new Error('SIGN_IN')
    transaction.set(firestore.doc(db, 'tripActivities', trip.id, 'entries', String(revision)), {
      actor: actor.uid, name: (actor.displayName || '旅伴').slice(0, 254),
      summary: activitySummary(parseTrip(trip.id, before.data()), next), revision, at: firestore.serverTimestamp(),
    })
    if (current.owner !== actor.uid) {
      transaction.set(firestore.doc(db, 'tripViewSyncQueue', trip.id), { revision })
    }
    return { next, queuesSync: current.owner !== actor.uid }
  })
  const endpoint = import.meta.env.VITE_AI_IMPORT_URL
  if (saved.queuesSync && endpoint && auth.currentUser) {
    void auth.currentUser.getIdToken().then(token => fetch(new URL('/sync-trip-view/' + trip.id, endpoint), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
    })).catch(() => { /* The scheduled relay retries pending saves. */ })
  }
  return saved.next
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
    if (current.data().sharingVersion === 2) {
      const settingsRef = firestore.doc(db, 'tripShareSettings', trip.id)
      const settings = (await transaction.get(settingsRef)).data()
      if (!settings) throw new Error('INVALID_TRIP')
      if (settings.viewLinkToken) transaction.delete(firestore.doc(db, 'tripViewLinks', settings.viewLinkToken))
      transaction.delete(firestore.doc(db, 'tripEditLinks', settings.editLinkToken))
      transaction.delete(settingsRef)
    }
    transaction.set(firestore.doc(db, 'deletedTrips', trip.id), {
      owner: current.data().owner, deletedAt: firestore.serverTimestamp(),
    })
    transaction.delete(ref)
  })
}

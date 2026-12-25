import { connection } from '../../services/sharedItinerary'
import { newShareToken, viewProjection, type TripShareSettings } from './tripSharingModels'
import type { Trip } from './tripModels'

export function watchShareSettings(id: string, loaded: (settings: TripShareSettings | null) => void, failed: () => void) {
  let active = true
  let stop: (() => void) | undefined
  void connection?.then(({ firestore, db }) => {
    if (!active) return
    stop = firestore.onSnapshot(firestore.doc(db, 'tripShareSettings', id), { includeMetadataChanges: true }, snapshot => {
      if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
        loaded(snapshot.exists() ? snapshot.data() as TripShareSettings : null)
      }
    }, failed)
  }).catch(failed)
  return () => { active = false; stop?.() }
}

export async function changeShareSettings(id: string, action: 'enableView' | 'disableView' | 'rotateEdit' | 'dismissNotice') {
  const client = await connection
  if (!client) throw new Error('UNAVAILABLE')
  const { firestore, db, auth } = client
  const settingsRef = firestore.doc(db, 'tripShareSettings', id)
  const tripRef = firestore.doc(db, 'trips', id)
  const token = newShareToken()
  await firestore.runTransaction(db, async tx => {
    const trip = (await tx.get(tripRef)).data() as Trip | undefined
    const prior = (await tx.get(settingsRef)).data() as TripShareSettings | undefined
    if (!trip || trip.sharingVersion !== 2 || !prior) throw new Error('INVALID_TRIP')
    const next = { ...prior, revision: prior.revision + 1, updatedAt: firestore.serverTimestamp() }
    if (action === 'enableView' && !prior.viewLinkToken) {
      next.viewLinkToken = token
      tx.set(firestore.doc(db, 'tripViewLinks', token), viewProjection(trip, id))
    }
    if (action === 'disableView' && prior.viewLinkToken) {
      next.viewLinkToken = null
      tx.delete(firestore.doc(db, 'tripViewLinks', prior.viewLinkToken))
    }
    if (next.viewLinkToken !== prior.viewLinkToken) tx.update(tripRef, { activeViewToken: next.viewLinkToken })
    if (action === 'rotateEdit') {
      next.editLinkToken = token
      tx.set(firestore.doc(db, 'tripEditLinks', token), { tripId: id, ownerUid: trip.owner, createdAt: firestore.serverTimestamp() })
      tx.set(firestore.doc(db, 'tripInvitePreviews', token), {
        tripId: id, title: trip.title, inviter: (auth.currentUser?.displayName?.trim() || '旅程建立者').slice(0, 254),
      })
      tx.delete(firestore.doc(db, 'tripEditLinks', prior.editLinkToken))
    }
    if (action === 'dismissNotice') tx.update(settingsRef, { migrationNoticeSeenAt: firestore.serverTimestamp(), revision: next.revision, updatedAt: next.updatedAt })
    else tx.set(settingsRef, next)
  })
}

export async function readInvitePreview(id: string, token: string) {
  const client = await connection
  if (!client) return null
  const { firestore, db } = client
  const snapshot = await firestore.getDocFromServer(firestore.doc(db, 'tripInvitePreviews', token))
  const data = snapshot.data()
  return data?.tripId === id ? { title: String(data.title), inviter: String(data.inviter) } : null
}

export async function backfillInvitePreview(trip: Trip, token: string) {
  const client = await connection
  if (!client || client.auth.currentUser?.uid !== trip.owner) return
  const { firestore, db, auth } = client
  const ref = firestore.doc(db, 'tripInvitePreviews', token)
  const existing = await readInvitePreview(trip.id, token).catch(() => null)
  if (existing) return
  await firestore.setDoc(ref, {
    tripId: trip.id,
    title: trip.title,
    inviter: (auth.currentUser?.displayName?.trim() || '旅程建立者').slice(0, 254),
  })
}

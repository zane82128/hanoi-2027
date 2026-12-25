import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { onDocumentCreated } from 'firebase-functions/v2/firestore'

initializeApp()

export const syncTripView = onDocumentCreated({
  document: 'tripActivities/{tripId}/entries/{entryId}', retry: true,
}, async ({ data, params: { tripId } }) => {
  // Saves atomically create a bounded activity entry. Triggering on that
  // entry also supports trips whose full document would exceed event limits.
  if (!(data?.get('revision') > 0)) return
  const db = getFirestore()
  await db.runTransaction(async transaction => {
    const [tripSnapshot, settingsSnapshot] = await transaction.getAll(
      db.doc('trips/' + tripId),
      db.doc('tripShareSettings/' + tripId),
    )
    const trip = tripSnapshot.data()
    const token = settingsSnapshot.get('viewLinkToken')
    if (trip?.sharingVersion !== 2 || !token) return

    // Read both current documents inside the transaction. A retired token or
    // an older event must never recreate a link or publish obsolete content.
    const projectionRef = db.doc('tripViewLinks/' + token)
    const existing = await transaction.get(projectionRef)
    if (!existing.exists || existing.get('tripId') !== tripId || existing.get('sourceRevision') >= trip.revision) return
    transaction.set(projectionRef, {
      tripId,
      title: trip.title,
      destination: trip.destination,
      startDate: trip.startDate,
      days: trip.days,
      places: trip.places ?? [],
      sourceRevision: trip.revision,
    })
  })
})

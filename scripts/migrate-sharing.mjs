import { randomBytes } from 'node:crypto'
import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const projectId = process.argv.find(arg => arg.startsWith('--project='))?.slice(10)
const execute = process.argv.includes('--execute')
if (!projectId || (process.env.FIRESTORE_EMULATOR_HOST && !projectId.startsWith('demo-'))) {
  throw new Error('Specify --project=<projectId>; emulator migrations require a demo project')
}
const app = initializeApp({
  projectId,
  ...(process.env.FIRESTORE_EMULATOR_HOST ? {} : { credential: applicationDefault() }),
})
const db = getFirestore(app)
const count = { private: 0, view: 0, edit: 0, migrated: 0, missing: 0 }
for (const ref of await db.collection('trips').listDocuments()) {
  const result = await db.runTransaction(async tx => {
    const snapshot = await tx.get(ref)
    if (!snapshot.exists) return 'missing'
    const trip = snapshot.data()
    if (trip.sharingVersion === 2) return 'migrated'
    const mode = trip.sharing
    if (!['private', 'view', 'edit'].includes(mode)) throw new Error('Unknown sharing mode')
    const settingsRef = db.collection('tripShareSettings').doc(ref.id)
    if ((await tx.get(settingsRef)).exists) throw new Error('Unexpected existing sharing settings')
    if (!execute) return mode
    const viewLinkToken = mode === 'private' ? null : ref.id
    const editLinkToken = randomBytes(32).toString('base64url')
    tx.create(settingsRef, { viewLinkToken, editLinkToken, revision: 1, updatedAt: FieldValue.serverTimestamp(), migrationNoticeSeenAt: null })
    tx.create(db.collection('tripEditLinks').doc(editLinkToken), { tripId: ref.id, ownerUid: trip.owner, createdAt: FieldValue.serverTimestamp() })
    if (viewLinkToken) {
      const { title, destination, startDate, days, places = [], revision } = trip
      tx.create(db.collection('tripViewLinks').doc(viewLinkToken), { tripId: ref.id, title, destination, startDate, days, places, sourceRevision: revision })
    }
    tx.update(ref, { sharing: 'private', sharingVersion: 2, activeViewToken: viewLinkToken })
    return mode
  })
  count[result]++
}
console.log(JSON.stringify({ projectId, execute, count }))

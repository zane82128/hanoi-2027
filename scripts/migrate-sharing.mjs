import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const projectId = process.argv.find(arg => arg.startsWith('--project='))?.slice(10)
const execute = process.argv.includes('--execute')
const isolateViewTokens = process.argv.includes('--isolate-view-tokens')
let deleteField = FieldValue.delete
let timestamp = FieldValue.serverTimestamp
if (!projectId || (process.env.FIRESTORE_EMULATOR_HOST && !projectId.startsWith('demo-'))) {
  throw new Error('Specify --project=<projectId>; emulator migrations require a demo project')
}
const app = initializeApp({
  projectId,
  ...(process.env.FIRESTORE_EMULATOR_HOST ? {} : { credential: applicationDefault() }),
})
const cliPath = process.argv.find(arg => arg.startsWith('--firebase-cli='))?.slice(15)
let db
if (cliPath && !process.env.FIRESTORE_EMULATOR_HOST) {
  const require = createRequire(import.meta.url)
  const cliAuth = require(resolve(cliPath, 'auth.js'))
  const cliApi = require(resolve(cliPath, 'api.js'))
  const account = cliAuth.getGlobalDefaultAccount()
  if (!account?.tokens?.refresh_token) throw Error('Firebase CLI session unavailable')
  const { Firestore, FieldValue: CliFieldValue } = require('@google-cloud/firestore')
  deleteField = CliFieldValue.delete
  timestamp = CliFieldValue.serverTimestamp
  db = new Firestore({projectId,credentials:{type:'authorized_user',client_id:cliApi.clientId(),client_secret:cliApi.clientSecret(),refresh_token:account.tokens.refresh_token}})
} else db = getFirestore(app)
const count = { private: 0, view: 0, edit: 0, migrated: 0, missing: 0, isolated: 0 }
for (const ref of await db.collection('trips').listDocuments()) {
  const result = await db.runTransaction(async tx => {
    const snapshot = await tx.get(ref)
    if (!snapshot.exists) return 'missing'
    const trip = snapshot.data()
    if (isolateViewTokens) {
      if (trip.sharingVersion !== 2) return 'migrated'
      const hasLegacyField = Object.hasOwn(trip, 'activeViewToken')
      const settingsRef = db.collection('tripShareSettings').doc(ref.id)
      const settings = await tx.get(settingsRef)
      const oldToken = settings.get('viewLinkToken')
      if (!settings.exists || (hasLegacyField && oldToken !== trip.activeViewToken)) {
        throw new Error('Sharing settings disagree with the legacy trip record: ' + ref.id)
      }
      if (!hasLegacyField && oldToken !== ref.id) return 'migrated'
      if (execute) {
        if (hasLegacyField) tx.update(ref, { activeViewToken: deleteField() })
        if (oldToken === ref.id) {
          const viewLinkToken = randomBytes(32).toString('base64url')
          const { title, destination, startDate, days, places = [], revision } = trip
          tx.create(db.collection('tripViewLinks').doc(viewLinkToken), { tripId: ref.id, title, destination, startDate, days, places, sourceRevision: revision })
          tx.update(settingsRef, { viewLinkToken, revision: settings.get('revision') + 1, updatedAt: timestamp() })
          tx.delete(db.collection('tripViewLinks').doc(oldToken))
        }
      }
      return 'isolated'
    }
    if (trip.sharingVersion === 2) return 'migrated'
    const mode = trip.sharing
    if (!['private', 'view', 'edit'].includes(mode)) throw new Error('Unknown sharing mode')
    const settingsRef = db.collection('tripShareSettings').doc(ref.id)
    if ((await tx.get(settingsRef)).exists) throw new Error('Unexpected existing sharing settings')
    if (!execute) return mode
    const viewLinkToken = mode === 'private' ? null : randomBytes(32).toString('base64url')
    const editLinkToken = randomBytes(32).toString('base64url')
    tx.create(settingsRef, { viewLinkToken, editLinkToken, revision: 1, updatedAt: timestamp(), migrationNoticeSeenAt: null })
    tx.create(db.collection('tripEditLinks').doc(editLinkToken), { tripId: ref.id, ownerUid: trip.owner, createdAt: timestamp() })
    if (viewLinkToken) {
      const { title, destination, startDate, days, places = [], revision } = trip
      tx.create(db.collection('tripViewLinks').doc(viewLinkToken), { tripId: ref.id, title, destination, startDate, days, places, sourceRevision: revision })
    }
    tx.update(ref, { sharing: 'private', sharingVersion: 2 })
    return mode
  })
  count[result]++
}
console.log(JSON.stringify({ projectId, execute, isolateViewTokens, count }))

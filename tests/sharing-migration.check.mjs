import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') throw new Error('Emulator only')
const projectId = 'demo-hanoi'
const app = initializeApp({ projectId })
const db = getFirestore(app)
const fixtures = []
try {
  for (const sharing of ['private', 'view', 'edit']) {
    const ref = db.collection('trips').doc(randomBytes(10).toString('hex'))
    const trip = { owner: 'migration-fixture', title: 'Migration fixture', destination: '', startDate: '', sharing, days: [{ id: 'd', title: '', lodging: '', notes: '', stops: [] }], revision: 3 }
    await ref.create(trip)
    fixtures.push({ ref, trip })
  }
  const migrate = (...args) => JSON.parse(execFileSync(process.execPath, ['scripts/migrate-sharing.mjs', '--project=demo-hanoi', ...args], { encoding: 'utf8' }))
  const dry = migrate()
  assert.equal(dry.execute, false)
  for (const { ref } of fixtures) assert.equal((await ref.get()).data().sharingVersion, undefined)
  migrate('--execute')
  const settings = []
  for (const { ref, trip } of fixtures) {
    const migrated = (await ref.get()).data()
    const setting = (await db.collection('tripShareSettings').doc(ref.id).get()).data()
    settings.push(setting)
    assert.equal(migrated.sharingVersion, 2)
    assert.equal(migrated.revision, trip.revision)
    assert.equal(migrated.sharing, 'private')
    assert.equal(setting.viewLinkToken, trip.sharing === 'private' ? null : ref.id)
    assert.match(setting.editLinkToken, /^[A-Za-z0-9_-]{43}$/)
    if (setting.viewLinkToken) {
      const view = (await db.collection('tripViewLinks').doc(ref.id).get()).data()
      assert.equal(view.sourceRevision, trip.revision)
      assert.equal(view.title, trip.title)
      assert.equal(view.owner, undefined)
      assert.equal(view.editLinkToken, undefined)
    }
  }
  migrate('--execute')
  for (const [index, { ref }] of fixtures.entries()) {
    assert.deepEqual((await db.collection('tripShareSettings').doc(ref.id).get()).data(), settings[index])
  }
  console.log('PASS dry-run, three sharing modes, public projection, idempotent migration')
} finally {
  for (const { ref } of fixtures) {
    const settingRef = db.collection('tripShareSettings').doc(ref.id)
    const settings = (await settingRef.get()).data()
    if (settings) {
      await db.collection('tripEditLinks').doc(settings.editLinkToken).delete()
      if (settings.viewLinkToken) await db.collection('tripViewLinks').doc(settings.viewLinkToken).delete()
    }
    await settingRef.delete()
    await ref.delete()
  }
  await deleteApp(app)
}

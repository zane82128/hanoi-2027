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
    assert.equal(Object.hasOwn(migrated, 'activeViewToken'), false)
    if (trip.sharing === 'private') assert.equal(setting.viewLinkToken, null)
    else assert.match(setting.viewLinkToken, /^[A-Za-z0-9_-]{43}$/)
    assert.match(setting.editLinkToken, /^[A-Za-z0-9_-]{43}$/)
    if (setting.viewLinkToken) {
      const view = (await db.collection('tripViewLinks').doc(setting.viewLinkToken).get()).data()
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
  const legacy = fixtures[1].ref
  const legacySettings = db.collection('tripShareSettings').doc(legacy.id)
  await legacy.update({ activeViewToken: legacy.id })
  await legacySettings.update({ viewLinkToken: legacy.id })
  const existingRandomToken = settings[2].viewLinkToken
  await fixtures[2].ref.update({ activeViewToken: existingRandomToken })
  await db.collection('tripViewLinks').doc(legacy.id).set({ tripId: legacy.id })
  assert.equal(migrate('--isolate-view-tokens').count.isolated, 2)
  assert.equal((await legacy.get()).get('activeViewToken'), legacy.id)
  assert.equal(migrate('--isolate-view-tokens', '--execute').count.isolated, 2)
  assert.equal((await legacy.get()).get('activeViewToken'), undefined)
  const replacement = (await legacySettings.get()).get('viewLinkToken')
  assert.match(replacement, /^[A-Za-z0-9_-]{43}$/)
  assert.equal((await db.collection('tripViewLinks').doc(legacy.id).get()).exists, false)
  assert.equal((await db.collection('tripViewLinks').doc(replacement).get()).get('sourceRevision'), 3)
  const randomFixture = fixtures[2].ref
  assert.equal((await randomFixture.get()).get('activeViewToken'), undefined)
  assert.equal((await db.collection('tripShareSettings').doc(randomFixture.id).get()).get('viewLinkToken'), existingRandomToken)
  assert.equal((await db.collection('tripViewLinks').doc(existingRandomToken).get()).exists, true)
  assert.equal(migrate('--isolate-view-tokens', '--execute').count.isolated, 0)
  await db.collection('tripViewLinks').doc(settings[1].viewLinkToken).delete()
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

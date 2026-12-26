import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { initializeApp as adminApp, deleteApp as deleteAdminApp } from 'firebase-admin/app'
import { getAuth as adminAuth } from 'firebase-admin/auth'
import { syncTripView, viewStore } from '../worker/tripViewSync.mjs'
import { FieldValue, getFirestore as adminFirestore } from 'firebase-admin/firestore'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential, signInWithCustomToken } from 'firebase/auth'
import { connectFirestoreEmulator, doc, getFirestore, getDocFromServer, getDocs, collection, writeBatch, serverTimestamp, setDoc, updateDoc, deleteDoc, onSnapshot } from 'firebase/firestore'

const projectId = 'demo-hanoi'
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') throw Error('Emulator only')
const admin = adminApp({ projectId })
const apps = []
async function account(name, signedIn = true) {
  const app = initializeApp({ projectId, apiKey: 'demo-key' }, name)
  apps.push(app)
  const auth = getAuth(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099')
  const db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1',8080)
  if (signedIn) {
    const sub = randomBytes(16).toString('hex')
    await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({sub, email: sub+'@example.com', email_verified:true, name})))
  }
  return { auth, db, uid: auth.currentUser?.uid }
}
const owner = await account('Owner')
const guest = await account('Guest', false)
const outsider = await account('Outsider')
const relay = await account('Relay', false)
await signInWithCustomToken(relay.auth, await adminAuth(admin).createCustomToken('trip-view-relay-v1'))
const relayStore = viewStore({ FIREBASE_PROJECT: projectId, FIRESTORE_REST_ORIGIN: 'http://127.0.0.1:8080' }, await relay.auth.currentUser.getIdToken())
const tripId = randomBytes(10).toString('hex')
const editToken = randomBytes(32).toString('base64url')
const viewToken = randomBytes(32).toString('base64url')
const data = { owner: owner.uid, title: 'Sharing fixture', destination:'', startDate:'', days:[{id:'d',title:'',lodging:'',notes:'',stops:[]}], sharing:'private', sharingVersion:2,revision:1,updatedAt:serverTimestamp() }
const projection = {tripId,title:data.title,destination:'',startDate:'',days:data.days,places:[],sourceRevision:1}
const ref = (actor, path, id) => doc(actor.db,path,id)
const denied = promise => assert.rejects(promise, {code:'permission-denied'})
try {
  const batch=writeBatch(owner.db)
  batch.set(ref(owner,'trips',tripId),data)
  batch.set(ref(owner,'tripShareSettings',tripId),{viewLinkToken:null,editLinkToken:editToken,revision:1,updatedAt:serverTimestamp(),migrationNoticeSeenAt:null})
  batch.set(ref(owner,'tripEditLinks',editToken),{tripId,ownerUid:owner.uid,createdAt:serverTimestamp()})
  await batch.commit()
  await denied(getDocFromServer(ref(guest,'trips',tripId)))
  await denied(getDocFromServer(ref(outsider,'tripShareSettings',tripId)))
  await denied(getDocFromServer(ref(guest,'tripEditLinks',editToken)))
  assert.equal((await getDocFromServer(ref(outsider,'tripEditLinks',editToken))).data().tripId,tripId)
  const enable=writeBatch(owner.db)
  enable.update(ref(owner,'tripShareSettings',tripId),{viewLinkToken:viewToken,revision:2,updatedAt:serverTimestamp()})
  enable.set(ref(owner,'tripViewLinks',viewToken),projection)
  await enable.commit()
  assert.deepEqual((await getDocFromServer(ref(guest,'tripViewLinks',viewToken))).data(),projection)
  await denied(getDocFromServer(ref(guest,'trips',tripId)))
  await denied(getDocs(collection(guest.db,'tripViewLinks')))
  await denied(getDocs(collection(outsider.db,'tripEditLinks')))
  await denied(setDoc(ref(outsider,'tripViewLinks',viewToken),{...projection,title:'tampered'}))
  await denied(updateDoc(ref(owner,'trips',tripId),{activeViewToken:viewToken,revision:2,updatedAt:serverTimestamp()}))
  const attackerTrip=randomBytes(10).toString('hex')
  const attackerToken=randomBytes(32).toString('base64url')
  const attackerCreate=writeBatch(outsider.db)
  attackerCreate.set(ref(outsider,'trips',attackerTrip),{...data,owner:outsider.uid})
  attackerCreate.set(ref(outsider,'tripShareSettings',attackerTrip),{viewLinkToken:null,editLinkToken:attackerToken,revision:1,updatedAt:serverTimestamp(),migrationNoticeSeenAt:null})
  attackerCreate.set(ref(outsider,'tripEditLinks',attackerToken),{tripId:attackerTrip,ownerUid:outsider.uid,createdAt:serverTimestamp()})
  await attackerCreate.commit()
  const hijack=writeBatch(outsider.db)
  hijack.update(ref(outsider,'tripShareSettings',attackerTrip),{viewLinkToken:viewToken,revision:2,updatedAt:serverTimestamp()})
  hijack.set(ref(outsider,'tripViewLinks',viewToken),{...projection,tripId:attackerTrip})
  await denied(hijack.commit())
  assert.equal((await getDocFromServer(ref(guest,'tripViewLinks',viewToken))).data().tripId,tripId)
  const event = randomBytes(10).toString('hex')
  const actor = outsider.uid
  const memberRef = doc(outsider.db,'tripMembers',tripId+'_'+actor)
  const email = (await import('firebase/auth')).getAuth(apps[2]).currentUser.email
  const join = writeBatch(outsider.db)
  const at = serverTimestamp()
  join.set(memberRef,{tripId,uid:actor,role:'edit',name:'Outsider',photo:'',joinedVia:'edit_link',joinEventId:event,joinedAt:at})
  join.set(doc(outsider.db,'tripMemberContacts',tripId,'members',actor),{email,joinEventId:event,token:editToken})
  join.set(doc(outsider.db,'tripNotifications',owner.uid,'entries',event),{type:'member_joined',tripId,actorUserId:actor,actorName:'Outsider',actorEmail:email,actorPhoto:'',joinedVia:'edit_link',createdAt:at,readAt:null,handledAt:null,joinEventId:event})
  join.set(doc(outsider.db,'tripActivities',tripId,'entries',event),{actor,name:'Outsider',summary:'加入旅程',revision:0,at})
  await join.commit()
  assert.equal((await getDocFromServer(ref(outsider,'trips',tripId))).data().owner,owner.uid)
  assert.equal((await getDocFromServer(doc(owner.db,'tripNotifications',owner.uid,'entries',event))).data().actorEmail,email)
  await denied(getDocFromServer(doc(outsider.db,'tripNotifications',owner.uid,'entries',event)))
  const contactRef = doc(outsider.db, 'tripMemberContacts', tripId, 'members', actor)
  await denied(getDocFromServer(contactRef))
  await denied(getDocFromServer(ref(outsider, 'tripShareSettings', tripId)))
  await denied(updateDoc(ref(outsider, 'tripShareSettings', tripId), {
    editLinkToken: randomBytes(32).toString('base64url'), revision: 3, updatedAt: serverTimestamp(),
  }))
  await denied(deleteDoc(memberRef))
  const ownerSettings = (await getDocFromServer(ref(owner, 'tripShareSettings', tripId))).data()
  assert.equal(ownerSettings.viewLinkToken, viewToken)
  const memberTrip = (await getDocFromServer(ref(outsider, 'trips', tripId))).data()
  assert.equal(Object.hasOwn(memberTrip, 'activeViewToken'), false)
  assert.equal(JSON.stringify(memberTrip).includes(viewToken), false)
  const legacyTripRef = adminFirestore(admin).doc('trips/' + tripId)
  await legacyTripRef.update({ activeViewToken: viewToken })
  await denied(getDocFromServer(ref(outsider, 'trips', tripId)))
  await legacyTripRef.update({ activeViewToken: FieldValue.delete() })
  await denied(getDocs(collection(outsider.db, 'tripViewLinks')))
  await denied(getDocFromServer(ref(outsider, 'tripViewLinks', tripId)))
  await denied(updateDoc(ref(outsider, 'tripShareSettings', tripId), { viewLinkToken: null, revision: 3, updatedAt: serverTimestamp() }))
  const editedDays = [{ ...data.days[0], title: 'Edited by collaborator' }]
  const waitForProjection = revision => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { stop(); reject(Error('Anonymous listener did not synchronize')) }, 20000)
    const stop = onSnapshot(ref(guest, 'tripViewLinks', viewToken), event => {
      if (event.data()?.sourceRevision !== revision) return
      clearTimeout(timer)
      stop()
      resolve(event.data())
    }, error => { clearTimeout(timer); reject(error) })
  })
  const anonymousUpdate = waitForProjection(2)
  const editTrip = writeBatch(outsider.db)
  editTrip.update(ref(outsider, 'trips', tripId), { days: editedDays, revision: 2, updatedAt: serverTimestamp() })
  editTrip.set(doc(outsider.db, 'tripActivities', tripId, 'entries', '2'), {
    actor, name: 'Outsider', summary: 'Updated itinerary', revision: 2, at: serverTimestamp(),
  })
  await denied(setDoc(ref(outsider, 'tripViewSyncQueue', tripId), { revision: 2 }))
  await denied(getDocFromServer(ref(relay, 'tripShareSettings', tripId)))
  editTrip.set(ref(outsider, 'tripViewSyncQueue', tripId), { revision: 2 })
  await editTrip.commit()
  await denied(getDocFromServer(ref(outsider, 'tripViewSyncQueue', tripId)))
  await syncTripView(relayStore, tripId)
  assert.deepEqual(await anonymousUpdate, { ...projection, days: editedDays, sourceRevision: 2 })
  await denied(updateDoc(ref(owner, 'trips', tripId), { title: 'Missing activity', revision: 3, updatedAt: serverTimestamp() }))
  const largeDays = Array.from({ length: 27 }, (_, day) => ({
    id: 'd' + day, title: 'Day ' + (day + 1), lodging: '', notes: '',
    stops: Array.from({ length: 38 }, (_, stop) => ({
      id: 's' + day + '-' + stop, title: 'Stop ' + stop, location: '', time: '', note: 'x'.repeat(580),
    })),
  }))
  assert.ok(Buffer.byteLength(JSON.stringify(largeDays)) > 512 * 1024)
  const largeUpdate = waitForProjection(3)
  const largeEdit = writeBatch(outsider.db)
  largeEdit.update(ref(outsider, 'trips', tripId), { days: largeDays, revision: 3, updatedAt: serverTimestamp() })
  largeEdit.set(doc(outsider.db, 'tripActivities', tripId, 'entries', '3'), {
    actor, name: 'Outsider', summary: 'Updated itinerary', revision: 3, at: serverTimestamp(),
  })
  largeEdit.set(ref(outsider, 'tripViewSyncQueue', tripId), { revision: 3 })
  await largeEdit.commit()
  await syncTripView(relayStore, tripId)
  assert.deepEqual((await largeUpdate).days, largeDays)

  await updateDoc(doc(owner.db,'tripMembers',tripId+'_'+actor),{role:'view'})
  await denied(updateDoc(memberRef,{role:'edit'}))
  assert.equal(Object.hasOwn((await getDocFromServer(ref(outsider, 'trips', tripId))).data(), 'activeViewToken'), false)
  await denied(getDocFromServer(ref(outsider, 'tripShareSettings', tripId)))
  const nickname = (account, uid, id = tripId) => doc(account.db, 'tripNicknames', id, 'users', uid)
  await setDoc(nickname(owner, owner.uid), { nickname: 'Owner nickname' })
  await setDoc(nickname(outsider, actor), { nickname: 'Member nickname' })
  assert.equal((await getDocFromServer(nickname(owner, actor))).data().nickname, 'Member nickname')
  assert.equal((await getDocFromServer(nickname(outsider, owner.uid))).data().nickname, 'Owner nickname')
  await denied(setDoc(nickname(outsider, owner.uid), { nickname: 'Another user' }))
  await denied(setDoc(nickname(owner, actor), { nickname: 'Another user' }))
  await denied(setDoc(nickname(outsider, actor), { nickname: 'x'.repeat(41) }))
  await denied(setDoc(nickname(outsider, actor), { nickname: '   ' }))
  await denied(getDocFromServer(nickname(guest, owner.uid)))
  assert.equal((await getDocFromServer(nickname(outsider, actor, attackerTrip))).exists(), false)
  await denied(getDocFromServer(nickname(owner, actor, attackerTrip)))
  await denied(updateDoc(ref(outsider,'trips',tripId),{days:data.days,revision:4,updatedAt:serverTimestamp()}))
  const close=writeBatch(owner.db)
  close.update(ref(owner,'tripShareSettings',tripId),{viewLinkToken:null,revision:3,updatedAt:serverTimestamp()})
  close.delete(ref(owner,'tripViewLinks',viewToken))
  await close.commit()
  await denied(getDocFromServer(ref(guest,'tripViewLinks',viewToken)))
  await updateDoc(ref(owner,'tripShareSettings',tripId),{migrationNoticeSeenAt:serverTimestamp(),revision:4,updatedAt:serverTimestamp()})
  const seen=(await getDocFromServer(ref(owner,'tripShareSettings',tripId))).data().migrationNoticeSeenAt
  const rotate=writeBatch(owner.db)
  const rotatedToken=randomBytes(32).toString('base64url')
  rotate.update(ref(owner,'tripShareSettings',tripId),{editLinkToken:rotatedToken,revision:5,updatedAt:serverTimestamp()})
  rotate.set(ref(owner,'tripEditLinks',rotatedToken),{tripId,ownerUid:owner.uid,createdAt:serverTimestamp()})
  rotate.delete(ref(owner,'tripEditLinks',editToken))
  await rotate.commit()
  await denied(getDocFromServer(ref(outsider,'tripEditLinks',editToken)))
  assert.deepEqual((await getDocFromServer(ref(owner,'tripShareSettings',tripId))).data().migrationNoticeSeenAt,seen)
  console.log('PASS owner-only view credential, legacy fail-closed, anonymous live editor sync, role isolation and atomic revoke')
} finally {
  await Promise.all([...apps.map(deleteApp), deleteAdminApp(admin)])
}

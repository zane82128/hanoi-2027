import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from 'firebase/auth'
import { connectFirestoreEmulator, doc, getFirestore, getDocFromServer, getDocs, collection, writeBatch, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'

const projectId = 'demo-hanoi'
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
  return { db, uid: auth.currentUser?.uid }
}
const owner = await account('Owner')
const guest = await account('Guest', false)
const outsider = await account('Outsider')
const tripId = randomBytes(10).toString('hex')
const editToken = randomBytes(32).toString('base64url')
const viewToken = randomBytes(32).toString('base64url')
const data = { owner: owner.uid, title: 'Sharing fixture', destination:'', startDate:'', days:[{id:'d',title:'',lodging:'',notes:'',stops:[]}], sharing:'private', sharingVersion:2,activeViewToken:null,revision:1,updatedAt:serverTimestamp() }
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
  enable.update(ref(owner,'trips',tripId),{activeViewToken:viewToken})
  enable.update(ref(owner,'tripShareSettings',tripId),{viewLinkToken:viewToken,revision:2,updatedAt:serverTimestamp()})
  enable.set(ref(owner,'tripViewLinks',viewToken),projection)
  await enable.commit()
  assert.deepEqual((await getDocFromServer(ref(guest,'tripViewLinks',viewToken))).data(),projection)
  await denied(getDocFromServer(ref(guest,'trips',tripId)))
  await denied(getDocs(collection(guest.db,'tripViewLinks')))
  await denied(getDocs(collection(outsider.db,'tripEditLinks')))
  await denied(setDoc(ref(outsider,'tripViewLinks',viewToken),{...projection,title:'tampered'}))
  await denied(updateDoc(ref(owner,'trips',tripId),{title:'unsynced',revision:2,updatedAt:serverTimestamp()}))
  const attackerTrip=randomBytes(10).toString('hex')
  const attackerToken=randomBytes(32).toString('base64url')
  const attackerCreate=writeBatch(outsider.db)
  attackerCreate.set(ref(outsider,'trips',attackerTrip),{...data,owner:outsider.uid})
  attackerCreate.set(ref(outsider,'tripShareSettings',attackerTrip),{viewLinkToken:null,editLinkToken:attackerToken,revision:1,updatedAt:serverTimestamp(),migrationNoticeSeenAt:null})
  attackerCreate.set(ref(outsider,'tripEditLinks',attackerToken),{tripId:attackerTrip,ownerUid:outsider.uid,createdAt:serverTimestamp()})
  await attackerCreate.commit()
  const hijack=writeBatch(outsider.db)
  hijack.update(ref(outsider,'trips',attackerTrip),{activeViewToken:viewToken})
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
  await updateDoc(doc(owner.db,'tripMembers',tripId+'_'+actor),{role:'view'})
  await denied(updateDoc(memberRef,{role:'edit'}))
  await denied(updateDoc(ref(outsider,'trips',tripId),{days:data.days,revision:2,updatedAt:serverTimestamp()}))
  const close=writeBatch(owner.db)
  close.update(ref(owner,'trips',tripId),{activeViewToken:null})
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
  console.log('PASS v2 owner settings, anonymous projection, private root, token lists, cross-trip tampering, atomic revoke, rotation and persisted migration notice')
} finally {
  await Promise.all(apps.map(deleteApp))
}

import { validShareToken, validTripId } from './tripSharingModels'
import { connection } from '../../services/sharedItinerary'
import type { Trip } from './tripModels'

export type MemberRole = 'view' | 'edit'
export interface TripMember { tripId: string; uid: string; role: MemberRole; name: string; photo: string; inviteId?: string; joinedVia?: 'edit_link'; joinEventId?: string; joinedAt?: { toMillis(): number } }
export interface TripInvite { tripId: string; title: string; role: MemberRole; email: string; acceptedBy: string; expiresAt: number }
export interface TripActivity { id: string; actor: string; name: string; summary: string; revision: number; at?: { toMillis(): number } }
export interface TripPresence { uid: string; name: string; photo: string; at?: { toMillis(): number } }
export const memberKey = (tripId: string, uid: string) => `${tripId}_${uid}`

async function client() {
  const value = await connection
  if (!value) throw new Error('UNAVAILABLE')
  return value
}

export function watchMember(tripId: string, uid: string, loaded: (member: TripMember | null | undefined) => void) {
  let active = true, off: (() => void) | undefined
  void client().then(({firestore, db}) => {
    if (!active) return
    off = firestore.onSnapshot(firestore.doc(db, 'tripMembers', memberKey(tripId, uid)), {includeMetadataChanges:true}, snapshot => { if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) loaded(snapshot.exists() ? snapshot.data() as TripMember : null) }, () => loaded(undefined))
  }).catch(() => loaded(undefined))
  return () => { active = false; off?.() }
}

export function watchMemberships(uid: string, loaded: (members: TripMember[]) => void) {
  let active = true, off: (() => void) | undefined
  void client().then(({firestore, db}) => {
    if (!active) return
    off = firestore.onSnapshot(firestore.query(firestore.collection(db, 'tripMembers'), firestore.where('uid', '==', uid)), snapshot => loaded(snapshot.docs.map(doc => doc.data() as TripMember)), () => loaded([]))
  }).catch(() => loaded([]))
  return () => { active = false; off?.() }
}

export function watchCompanions(tripId: string, loaded: (members: TripMember[]) => void, failed: () => void) {
  let active = true, off: (() => void) | undefined
  void client().then(({firestore, db}) => {
    if (!active) return
    off = firestore.onSnapshot(firestore.query(firestore.collection(db, 'tripMembers'), firestore.where('tripId', '==', tripId)), snapshot => loaded(snapshot.docs.map(doc => doc.data() as TripMember)), failed)
  }).catch(failed)
  return () => { active = false; off?.() }
}

export type TripNicknames = ReadonlyMap<string, string>
export const noTripNicknames: TripNicknames = new Map()

export function watchTripNicknames(tripId: string, loaded: (nicknames: TripNicknames) => void, failed: () => void) {
  let active = true
  let stop: (() => void) | undefined
  const fallback = () => { if (active) failed() }
  void client().then(({ firestore, db }) => {
    if (!active) return
    stop = firestore.onSnapshot(firestore.collection(db, 'tripNicknames', tripId, 'users'), { includeMetadataChanges: true }, snapshot => {
      if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
        loaded(new Map(snapshot.docs.map(doc => [doc.id, String(doc.data().nickname ?? "").trim()])))
      }
    }, fallback)
  }).catch(fallback)
  return () => { active = false; stop?.() }
}

export async function saveTripNickname(tripId: string, uid: string, value: string) {
  const { firestore, db, auth } = await client()
  const nickname = value.trim()
  if (auth.currentUser?.uid !== uid || nickname.length > 40) throw new Error('INVALID_NICKNAME')
  const ref = firestore.doc(db, 'tripNicknames', tripId, 'users', uid)
  await firestore.setDoc(ref, { nickname })
}

export async function createInvite(trip: Trip, role: MemberRole, email: string) {
  const {firestore, db} = await client()
  const ref = firestore.doc(firestore.collection(db, 'tripInvites'))
  await firestore.setDoc(ref, {tripId: trip.id, title: trip.title, role, email: email.trim().toLowerCase(), acceptedBy: '', expiresAt: Date.now() + 7 * 86400000})
  const url = new URL(window.location.pathname, window.location.origin)
  url.hash = `invite/${ref.id}`
  return url.href
}

export async function readInvite(id: string) {
  const {firestore, db} = await client()
  const snapshot = await firestore.getDoc(firestore.doc(db, 'tripInvites', id))
  if (!snapshot.exists()) throw new Error('INVALID_INVITE')
  return snapshot.data() as TripInvite
}

export async function acceptInvite(id: string) {
  const {firestore, db, auth} = await client()
  const user = auth.currentUser
  if (!user) throw new Error('SIGN_IN')
  return firestore.runTransaction(db, async tx => {
    const ref = firestore.doc(db, 'tripInvites', id)
    const invite = (await tx.get(ref)).data() as TripInvite | undefined
    if (!invite || invite.expiresAt < Date.now() || (invite.acceptedBy && invite.acceptedBy !== user.uid)) throw new Error('INVALID_INVITE')
    const member = firestore.doc(db, 'tripMembers', memberKey(invite.tripId, user.uid))
    const existing = await tx.get(member)
    if (invite.acceptedBy === user.uid) {
      if (!existing.exists()) throw new Error('INVALID_INVITE')
      return invite.tripId
    }
    if (existing.exists()) throw new Error('ALREADY_MEMBER')
    tx.set(member, {tripId: invite.tripId, uid: user.uid, role: invite.role, name: user.displayName || '旅伴', photo: user.photoURL || '', inviteId: id, joinedAt: firestore.serverTimestamp()})
    tx.update(ref, {acceptedBy: user.uid})
    tx.set(firestore.doc(db, 'tripActivities', invite.tripId, 'entries', id), {actor:user.uid, name:(user.displayName || '旅伴').slice(0,254), summary:'加入旅程', revision:0, at:firestore.serverTimestamp()})
    return invite.tripId
  })
}

export async function changeMember(member: TripMember, role: MemberRole | null) {
  const {firestore, db} = await client()
  const ref = firestore.doc(db, 'tripMembers', memberKey(member.tripId, member.uid))
  if (role) await firestore.updateDoc(ref, {role})
  else {
    const batch=firestore.writeBatch(db)
    batch.delete(ref)
    batch.delete(firestore.doc(db,'tripMemberContacts',member.tripId,'members',member.uid))
    await batch.commit()
  }
}

export function watchActivities(tripId: string, loaded: (items: TripActivity[]) => void, failed: () => void) {
  let active = true, off: (() => void) | undefined
  void client().then(({firestore, db}) => {
    if (!active) return
    off = firestore.onSnapshot(firestore.query(firestore.collection(db, 'tripActivities', tripId, 'entries'), firestore.orderBy('at', 'desc'), firestore.limit(50)), snapshot => loaded(snapshot.docs.map(doc => ({...doc.data(),id:doc.id}) as TripActivity)), failed)
  }).catch(failed)
  return () => { active = false; off?.() }
}

export function watchPresence(tripId: string, loaded: (items: TripPresence[]) => void) {
  let active = true, off: (() => void) | undefined
  void client().then(({firestore, db}) => {
    if (!active) return
    off = firestore.onSnapshot(firestore.collection(db, 'tripPresence', tripId, 'users'), snapshot => loaded(snapshot.docs.map(doc => doc.data() as TripPresence)), () => loaded([]))
  }).catch(() => loaded([]))
  return () => { active = false; off?.() }
}

export async function heartbeat(tripId: string) {
  const {firestore, db, auth} = await client()
  const user = auth.currentUser
  if (!user || document.visibilityState !== 'visible') return
  await firestore.setDoc(firestore.doc(db, 'tripPresence', tripId, 'users', user.uid), {uid: user.uid, name: user.displayName || '旅伴', photo: user.photoURL || '', at: firestore.serverTimestamp()})
}

export function activitySummary(before: Trip, after: Trip) {
  const changes: string[] = []
  if (before.title !== after.title) changes.push('修改旅程名稱')
  if (before.startDate !== after.startDate || before.endDate !== after.endDate ||
    before.days.map(day => day.id).join() !== after.days.map(day => day.id).join()) changes.push('調整日期或順序')
  for (const day of after.days) {
    const previous = before.days.find(item => item.id === day.id)
    if (!previous) continue
    for (const stop of day.stops) {
      const old = previous.stops.find(item => item.id === stop.id)
      if (!old) changes.push(`新增 ${stop.title}`)
    }
    for (const stop of previous.stops) if (!day.stops.some(item => item.id === stop.id)) changes.push(`移除 ${stop.title}`)
    if (previous.stopOrder !== day.stopOrder ||
      (previous.stops.map(stop => stop.id).join() !== day.stops.map(stop => stop.id).join() &&
        previous.stops.length === day.stops.length)) {
      if (!changes.includes('調整行程順序')) changes.push('調整行程順序')
    }
  }
  if (JSON.stringify(before.places) !== JSON.stringify(after.places)) changes.push('更新地點資料')
  if (before.sharing !== after.sharing) changes.push('修改分享權限')
  return (changes.join('、') || '更新旅程內容').slice(0, 500)
}


export async function acceptEditLink(tripId: string, token: string) {
  if (!validTripId(tripId) || !validShareToken(token)) throw new Error('INVALID_LINK')
  const { firestore, db, auth } = await client()
  const user = auth.currentUser
  if (!user?.email || !user.emailVerified) throw new Error('SIGN_IN')
  const event = firestore.doc(firestore.collection(db, 'tripActivities', tripId, 'entries')).id
  const name = (user.displayName || '旅伴').slice(0, 254)
  const photo = user.photoURL || ''
  const email = user.email
  const join = () => firestore.runTransaction(db, async tx => {
    const link = (await tx.get(firestore.doc(db, 'tripEditLinks', token))).data()
    if (!link || link.tripId !== tripId) throw new Error('INVALID_LINK')
    const member = firestore.doc(db, 'tripMembers', memberKey(tripId, user.uid))
    const existing = await tx.get(member)
    if (link.ownerUid === user.uid || existing.exists()) return false
    const at = firestore.serverTimestamp()
    tx.set(member, {tripId, uid:user.uid, role:'edit', name, photo, joinedVia:'edit_link', joinEventId:event, joinedAt:at})
    tx.set(firestore.doc(db,'tripMemberContacts',tripId,'members',user.uid),{email, joinEventId:event, token})
    tx.set(firestore.doc(db,'tripNotifications',link.ownerUid,'entries',event),{type:'member_joined',tripId,actorUserId:user.uid,actorName:name,actorEmail:email,actorPhoto:photo,joinedVia:'edit_link',createdAt:at,readAt:null,handledAt:null,joinEventId:event})
    tx.set(firestore.doc(db,'tripActivities',tripId,'entries',event),{actor:user.uid,name,summary:'加入旅程',revision:0,at})
    return true
  })
  try {
    return await join()
  } catch (error) {
    // A concurrent successful join can make the create rules reject this write
    // before Firestore reports a transaction conflict. Recheck the live link
    // and membership once; an invalid or rotated link still fails.
    if (error && typeof error === 'object' && 'code' in error && error.code === 'permission-denied') return join()
    throw error
  }
}


export async function backfillMemberContact(tripId:string,uid:string) {
  const {firestore,db,auth}=await client()
  const user=auth.currentUser
  if(!user?.email || !user.emailVerified || user.uid!==uid)return
  const ref=firestore.doc(db,'tripMemberContacts',tripId,'members',uid)
  await firestore.setDoc(ref, { email: user.email }, { merge: true })
}

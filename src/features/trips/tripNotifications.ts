import { connection } from '../../services/sharedItinerary'
import type { Timestamp } from 'firebase/firestore'

export interface TripNotification {
  id:string; tripId:string; type:'member_joined'; actorUserId:string; actorName:string; actorEmail:string; actorPhoto:string
  joinedVia:'edit_link'; createdAt:Timestamp; readAt:Timestamp|null; handledAt:Timestamp|null; joinEventId:string
}
export function watchNotifications(uid:string, loaded:(items:TripNotification[])=>void, failed:()=>void) {
  let active=true,stop:(()=>void)|undefined
  void connection?.then(({firestore,db})=>{
    if(!active)return
    stop=firestore.onSnapshot(firestore.query(firestore.collection(db,'tripNotifications',uid,'entries'),firestore.orderBy('createdAt','desc')), {includeMetadataChanges:true}, snapshot=>{
      if(!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites)loaded(snapshot.docs.map(document=>({...document.data(),id:document.id}) as TripNotification))
    },failed)
  }).catch(failed)
  return()=>{active=false;stop?.()}
}
export async function markNotificationsRead(uid:string, items:TripNotification[]) {
  const client=await connection
  if(!client)throw Error('UNAVAILABLE')
  const {firestore,db}=client
  for (const item of items.filter(item=>!item.readAt)) {
    const ref=firestore.doc(db,'tripNotifications',uid,'entries',item.id)
    await firestore.runTransaction(db,async tx=>{
      const current=(await tx.get(ref)).data()
      if(current && !current.readAt)tx.update(ref,{readAt:firestore.serverTimestamp()})
    })
  }
}
export async function removeNotifiedMember(uid:string,item:TripNotification) {
  const client=await connection
  if(!client)throw Error('UNAVAILABLE')
  const {firestore,db}=client
  await firestore.runTransaction(db,async tx=>{
    const notification=firestore.doc(db,'tripNotifications',uid,'entries',item.id)
    const latest=(await tx.get(notification)).data() as TripNotification|undefined
    if(!latest||latest.handledAt)return
    const member=firestore.doc(db,'tripMembers',latest.tripId+'_'+latest.actorUserId)
    let current
    try { current=(await tx.get(member)).data() }
    catch (error) {
      const tombstone=await tx.get(firestore.doc(db,'deletedTrips',latest.tripId))
      if(!tombstone.exists()||tombstone.data().owner!==uid)throw error
    }
    if(current?.joinEventId===latest.joinEventId){
      tx.delete(member)
      tx.delete(firestore.doc(db,'tripMemberContacts',latest.tripId,'members',latest.actorUserId))
    }
    tx.update(notification,{handledAt:firestore.serverTimestamp(),...(latest.readAt?{}:{readAt:firestore.serverTimestamp()})})
  })
}

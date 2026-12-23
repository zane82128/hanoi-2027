import { useEffect, useState } from 'react'
import { connection } from '../../services/sharedItinerary'
import { parseTrip, type Trip } from './tripModels'
import { DayDetails, DayNavigation, DaySwipeStage } from './TripDays'
import { PlacesPanel } from '../guide/TripPlaces'
import { watchTrip } from './trips'
import TripToolbarMenu, { TripExportChoices } from './TripToolbarMenu'
import { downloadTrip } from './tripExport'
import { Ellipsis } from 'lucide-react'

export default function TripSharedView({ id, token, legacy = false }: { id: string; token: string; legacy?: boolean }) {
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined)
  const [selected, setSelected] = useState('')
  const [place, setPlace] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    let stop: (() => void) | undefined
    let fallback: (() => void) | undefined
    const fail = () => {
      if (!active) return
      if (legacy && !fallback) {
        fallback = watchTrip(id, value => {
          if(value && !value.sharingVersion && value.sharing !== 'private')setTrip(value)
          else {setTrip(null);retryProjection()}
        },()=>{setTrip(null);retryProjection()})
      } else setTrip(null)
    }
    let retried=false
    function retryProjection(){
      if(retried||!active)return
      retried=true
      stop?.()
      fallback?.()
      subscribeProjection()
    }
    function subscribeProjection(){
    void connection?.then(({ firestore, db }) => {
      if (!active) return
      stop = firestore.onSnapshot(firestore.doc(db,'tripViewLinks',token),{includeMetadataChanges:true},snapshot=>{
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
        const data=snapshot.data()
        if (!data || data.tripId !== id) {fail();return}
        try { setTrip(parseTrip(id,{...data,owner:'',sharing:'private',revision:data.sourceRevision})) } catch { setTrip(null) }
      }, fail)
    }).catch(fail)
    }
    subscribeProjection()
    if (!connection) setTrip(null)
    return () => { active=false;stop?.();fallback?.() }
  }, [id,token,legacy])
  if (trip === undefined) return <main className="shell planner-main" role="status">正在載入旅程…</main>
  if (!trip) return <main className="shell planner-main"><h1>連結已失效</h1><p>請向旅程擁有者索取新連結</p><a className="map" href="#trips">回我的旅程</a></main>
  const index = Math.max(0, trip.days.findIndex(day=>day.id===selected))
  const day = trip.days[index]
  return <main className="shell planner-main trip-workspace">
    <div className="actions"><a className="map" href="#trips">我的旅程</a><span>查看模式</span></div>
    <h1>{trip.title}</h1><p>{trip.destination}</p>
    <nav className="trip-section-nav" aria-label="旅程內容"><button className="map planner-secondary" aria-pressed={place===null} onClick={()=>setPlace(null)}>每日行程</button><button className="map planner-secondary" aria-label="旅程背景資料" aria-pressed={place!==null} onClick={()=>setPlace('')}>旅遊資料</button><TripToolbarMenu variant="more" label="更多旅程操作" icon={<Ellipsis size={23}/>}>
      <TripExportChoices onText={()=>downloadTrip(trip)} onPrint={()=>window.print()}/></TripToolbarMenu></nav>
    {place !== null ? <PlacesPanel places={trip.places} selected={place} select={setPlace} days={trip.days} destination={trip.destination} showStop={dayId=>{setSelected(dayId);setPlace(null)}} /> :
      <div className="panel planner-day"><DaySwipeStage trip={trip} index={index} choose={offset=>setSelected(trip.days[Math.max(0,Math.min(index+offset,trip.days.length-1))].id)}>
        <DayDetails day={day} index={index} startDate={trip.startDate} places={trip.places} total={trip.days.length} openPlace={setPlace} navigation={<DayNavigation shown={trip} selected={day.id} choose={setSelected}/>} />
      </DaySwipeStage></div>}
  </main>
}

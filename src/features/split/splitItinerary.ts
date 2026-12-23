import { stopCategory } from '../../shared/stopCategories'
import { tripDate, type Trip } from '../trips/tripModels'
import type { ExpenseCategory } from './splitModels'
export interface ItineraryOption { id:string; dayId:string; day:number; date:string; time:string; title:string; category:ExpenseCategory }
export function getItineraryOptions(trip: Trip): ItineraryOption[] {
  return trip.days.flatMap((day,index)=>day.stops.map(stop=>{
    const category=stopCategory(stop,trip.places.find(place=>place.id===stop.placeId))
    const labels={transport:'交通',restaurant:'餐飲',cafe:'餐飲',attraction:'門票',lodging:'住宿',shopping:'購物',leisure:'其他',other:'其他'} as const
    return {id:stop.id,dayId:day.id,day:index+1,date:tripDate(trip.startDate,index),time:stop.time,title:stop.title,category:labels[category]}
  }))
}
export function localDateTime(now:Date,timeZone:string) {
  try {
    if(!timeZone)return null
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(part=>[part.type,part.value]))
    return {date:`${parts.year}-${parts.month}-${parts.day}`,minute:Number(parts.hour)*60+Number(parts.minute)}
  }catch{return null}
}
function startMinute(time:string){
  const match=time.match(/^\s*(\d{1,2}):(\d{2})(?:\s|[-–—~～]|$)/)
  if(!match||Number(match[1])>23||Number(match[2])>59)return null
  return Number(match[1])*60+Number(match[2])
}
export function findCurrentItinerary(trip:Trip,now:Date,timeZone:string){
  const local=localDateTime(now,timeZone);if(!local)return null
  const today=getItineraryOptions(trip).filter(item=>item.date===local.date).map(item=>({item,start:startMinute(item.time)})).filter((entry):entry is {item:ItineraryOption;start:number}=>entry.start!==null).sort((a,b)=>a.start-b.start)
  return (today.filter(entry=>entry.start<=local.minute).at(-1)??today[0])?.item??null
}
export function itineraryTitle(title:string,previousBase:string,nextBase:string){
  const suffix=previousBase&&title.startsWith(previousBase+'・')?title.slice(previousBase.length):''
  return nextBase+suffix
}
export const itineraryLabel=(item:ItineraryOption)=>`Day ${item.day} ${item.time}・${item.title}`

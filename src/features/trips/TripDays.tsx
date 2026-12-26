import { confirmAction } from '../../shared/confirmAction'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { ArrowDown, ArrowUp, GripVertical, Copy, CalendarDays, BedDouble, Check, ChevronDown, ChevronLeft, ChevronRight, X, Coffee, Info, Landmark, MapPin, Pencil, Plus, Settings2, ShoppingBag, StickyNote, Sunset, TrainFront, Trash2, Utensils, Plane } from 'lucide-react'
import { animateRemoval, closeDialog, transitionView, useListMotion } from '../../shared/motion'
import { actionWidth, useGesture } from '../../shared/gestures'
import { MapLink } from '../../shared/components'
import { guidePhotoExample, PlacePhoto } from '../guide/TripPlaces'
import { splitScheduleNotes } from '../../shared/splitSchedule'
import { isStopCategory, stopCategories, stopCategory, type StopCategory } from '../../shared/stopCategories'
import './tripDays.css'
import { maxTripDays, orderedStops, parseStopTime } from './tripModels'
import { detachPlace, httpsLink, emptyStop, mapsLink, maxTripPlaces, placeLocation, tripDate, type Trip, type TripDay, type TripPlace, type TripStop } from './trips'

const categoryIcons = {
  transport: TrainFront, restaurant: Utensils, cafe: Coffee, attraction: Landmark,
  lodging: BedDouble, shopping: ShoppingBag, leisure: Sunset, other: MapPin,
}

function CategoryIcon({ category, title = '', size = 19 }: { category: StopCategory; title?: string; size?: number }) {
  const Icon = category === 'transport' && /搭機|機場|航班|飛機|\bflight\b|\bBR\d+/iu.test(title) ? Plane : categoryIcons[category]
  return <Icon size={size} aria-hidden="true" />
}

export function dayCover(day: TripDay, places: TripPlace[]) {
  const regional = [
    { pattern: /下[龍龙][灣湾]|ha long|hạ long/iu, name: '下龍灣' },
    { pattern: /寧平|ninh b[iì]nh/iu, name: '寧平' },
    { pattern: /河[內内]|hanoi|hà nội/iu, name: '河內' },
  ].find(region => region.pattern.test(day.title))
  const bundled = regional?.name === '河內'
    ? { src: `${import.meta.env.BASE_URL}images/hanoi-lake-cover.webp`, subject: '還劍湖與棲旭橋' }
    : regional && guidePhotoExample(regional.name)
  if (bundled) return { ...bundled, credit: `${import.meta.env.BASE_URL}image-credits.html` }
  for (const stop of day.stops) {
    const place = places.find(entry => entry.id === stop.placeId)
    if (stopCategory(stop, place) !== 'attraction') continue
    const src = httpsLink(place?.imageUrl)
    if (src && place) return { src, subject: place.name, credit: httpsLink(place.photoCreditUrl) }
    const example = guidePhotoExample(place?.name || stop.title)
    if (example) return { ...example, credit: `${import.meta.env.BASE_URL}image-credits.html` }
  }
  return null
}

const dayDateFormatter = new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' })
function dayDateLabel(startDate: string, index: number) {
  const date = tripDate(startDate, index)
  return date ? dayDateFormatter.format(new Date(date)) : `Day ${index + 1}`
}

export function DaySwipeStage({ trip, index, choose, children, editable = false }: {trip:Trip; index:number; choose:(offset:number)=>void; children:ReactNode; editable?: boolean}) {
  const root=useRef<HTMLDivElement>(null), track=useRef<HTMLDivElement>(null)
  const [preview,setPreview]=useState(false)
  const running=useRef<Animation|null>(null)
  const origin=useRef(0)
  useLayoutEffect(()=>{running.current?.cancel();running.current=null;origin.current=0;if(track.current)track.current.style.transform='';setPreview(false)},[index])
  useEffect(()=>()=>running.current?.cancel(),[])
  const gesture=useGesture({axis:'x',move(distance){
    if(!root.current || !track.current)return
    if(running.current){const matrix=getComputedStyle(track.current).transform;origin.current=matrix==='none'?0:new DOMMatrixReadOnly(matrix).m41;running.current.cancel();running.current=null}
    if(!preview)flushSync(()=>setPreview(true))
    const width=root.current.clientWidth
    const offset=origin.current+distance
    const allowed=offset<0?index<trip.days.length-1:index>0
    track.current.style.transform=`translateX(${Math.max(-width,Math.min(width,offset*(allowed?1:.18)))}px)`
  },end(distance,velocity,cancelled){
    if(!root.current || !track.current)return
    const width=root.current.clientWidth, offset=origin.current+distance, direction=offset<0?1:-1
    const target=index+direction
    const commit=!cancelled&&target>=0&&target<trip.days.length&&(Math.abs(offset)>width*.25||(Math.abs(distance)>35&&Math.abs(velocity)>.45))
    const element=track.current, from=getComputedStyle(element).transform
    const finish=()=>{const active=running.current;running.current=null;origin.current=0;active?.cancel();if(commit)flushSync(()=>choose(direction));element.style.transform='';setPreview(false)}
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return}
    const animation=element.animate([{transform:from},{transform:`translateX(${commit?-direction*width:0}px)`}],{duration:240,easing:getComputedStyle(element).getPropertyValue('--ease-out').trim(),fill:'forwards'})
    running.current=animation;void animation.finished.then(()=>{if(running.current===animation)finish()}).catch(()=>{})
  }})
  return <div ref={root} className="day-swipe-stage" {...gesture} onPointerDown={event=>{
    const target = event.target as Element
    const cover = root.current?.querySelector('.trip-day-cover')
    const interrupting = running.current && cover && event.clientY <= cover.getBoundingClientRect().bottom + 80
    if ((!target.closest('.trip-day-cover,.planner-dates') && !interrupting) || target.closest('dialog,a')) return
    gesture.onPointerDown(event)
  }}><div ref={track} className="day-swipe-track">
    {preview&&[-1,1].map(offset=>{const adjacent=trip.days[index+offset];return adjacent?<div className="day-swipe-preview" data-side={offset} key={adjacent.id} inert aria-hidden="true"><DayDetails day={adjacent} index={index+offset} startDate={trip.startDate} places={trip.places} total={trip.days.length} openPlace={()=>{}} navigation={<div className={editable ? 'trip-day-edit-tools' : 'day-preview-nav'} data-integrated={editable || undefined}>
      {editable && <button className="map planner-secondary" type="button" tabIndex={-1}><Settings2 size={20} /></button>}
      <div className="planner-dates"><button type="button" tabIndex={-1} disabled={index+offset===0}><ChevronLeft size={22}/></button><button className="trip-date-trigger" type="button" tabIndex={-1}>{dayDateLabel(trip.startDate,index+offset)} <ChevronDown size={17}/></button><button type="button" tabIndex={-1} disabled={index+offset===trip.days.length-1}><ChevronRight size={22}/></button></div>
      {editable && <button className="button" type="button" tabIndex={-1}><Plus size={22}/></button>}
    </div>} /></div>:null})}
    {children}
  </div></div>
}

export function DayCover({ day, index, startDate, places, total }: { day: TripDay; index: number; startDate: string; places: TripPlace[]; total?: number }) {
  const cover = dayCover(day, places)
  const [failedSrc, setFailedSrc] = useState('')
  const date = tripDate(startDate, index)
  const hasPhoto = !!cover && cover.src !== failedSrc
  return <header className="trip-day-cover" data-photo={hasPhoto}>
    {hasPhoto && <img src={cover.src} alt={cover.subject} decoding="async" referrerPolicy="no-referrer" onError={() => setFailedSrc(cover.src)} />}
    <div className="trip-day-cover-content">
      <div className="trip-day-date">Day {index + 1}{total && ` / ${total}`}{date && <time className="trip-print-date" dateTime={date}> {date}</time>}</div>
      <h2>{day.title.replace(/^\d{1,2}\/\d{1,2}\s*[（(][^）)]*[）)]\s*/u, '') || '當日行程'}</h2>
    </div>
    {hasPhoto && cover.credit && <a className="trip-day-credit" href={cover.credit} target="_blank" rel="noreferrer"
      title={`${cover.subject}照片來源`} aria-label={`${cover.subject}照片來源`}><Info size={18} aria-hidden="true" /></a>}
  </header>
}

function stopPhotoExample(stop: TripStop, place?: TripPlace) {
  if (httpsLink(place?.imageUrl)) return null
  const category = stopCategory(stop, place)
  if (category === 'attraction') {
    const example = guidePhotoExample(place?.name || stop.title)
    return example ? { ...example, illustration: false } : null
  }
  if (category === 'restaurant' && /bánh cuốn|banh cuon|越南粉卷/iu.test(`${stop.title} ${place?.name || ''}`)) {
    return { src: `${import.meta.env.BASE_URL}images/food-banh-cuon.webp`, subject: '越南粉卷（菜色示意）', illustration: true }
  }
  return null
}

function StopThumbnail({ stop, place }: { stop: TripStop; place?: TripPlace }) {
  if (place && httpsLink(place.imageUrl)) return <PlacePhoto place={place} />
  const example = stopPhotoExample(stop, place)
  if (!example) return null
  return <figure className="trip-place-photo" data-illustration={example.illustration}>
    <img src={example.src} alt={example.subject} loading="lazy" decoding="async" />
    {example.illustration && <span className="trip-photo-example-label">菜色示意</span>}
    <figcaption><a href={`${import.meta.env.BASE_URL}image-credits.html`} target="_blank" rel="noreferrer">照片來源</a></figcaption>
  </figure>
}

type DayOrderDrag = {
  list: HTMLOListElement; rows: HTMLElement[]; origin: number; target: number
  startY: number; y: number; scrollTop: number; centers: number[]; frame: number; pointerId: number; ids: string[]
}

function resetDayOrderDrag(state: DayOrderDrag) {
  cancelAnimationFrame(state.frame)
  state.rows.forEach(row => { row.style.removeProperty('translate'); delete row.dataset.dateDragging;delete row.dataset.dateDropTarget })
  delete state.list.dataset.sorting
}

function DayDateThumbnail({ day, places }: {day:TripDay; places:TripPlace[]}) {
  const cover = dayCover(day, places)
  const [failed, setFailed] = useState('')
  return <span className="trip-date-thumbnail">{cover && cover.src !== failed
    ? <img src={cover.src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(cover.src)} />
    : <CalendarDays size={20} aria-hidden="true" />}</span>
}

export function DayNavigation({ shown, selected, choose, reorder, editable = false, orderMessage, undoOrder, ordering = false, addDay }: {
  shown:Trip; selected:string; choose:(id:string)=>void; reorder?:(ids:string[])=>void
  editable?:boolean; orderMessage?:string; undoOrder?:()=>void; ordering?:boolean; addDay?:()=>void
}) {
  const index = Math.max(0, shown.days.findIndex(day => day.id === selected))
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useListMotion(shown.id)
  const drag = useRef<DayOrderDrag | null>(null)
  const scrollLock = useRef<(() => void) | null>(null)
  const restoreGrip = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (ordering || !reorder || !dialog.current?.open || !restoreGrip.current) return
    const row = Array.from(list.current?.querySelectorAll<HTMLElement>('[data-day-id]') ?? []).find(item => item.dataset.dayId === restoreGrip.current)
    row?.querySelector<HTMLButtonElement>('.trip-date-grip')?.focus({preventScroll:true})
    restoreGrip.current = null
  }, [ordering, reorder])
  useEffect(() => () => {scrollLock.current?.()}, [])
  function openDialog() {
    if (!dialog.current || dialog.current.open) return
    const body = document.body
    const y = window.scrollY
    const previous = {position:body.style.position,top:body.style.top,width:body.style.width}
    Object.assign(body.style,{position:'fixed',top:`-${y}px`,width:'100%'})
    scrollLock.current = () => {Object.assign(body.style,previous);window.scrollTo({top:y,behavior:'instant'});scrollLock.current=null}
    dialog.current.showModal()
  }
  const orderKey = shown.days.map(day => day.id).join(',')
  useEffect(() => () => {
    if (drag.current) { resetDayOrderDrag(drag.current); drag.current = null }
  }, [orderKey, !!reorder])

  function label(dayIndex: number) {
    const date = tripDate(shown.startDate, dayIndex)
    return date && shown.endDate && date > shown.endDate
      ? '未排入日期'
      : dayDateLabel(shown.startDate, dayIndex)
  }
  function select(dayIndex: number) {
    if (drag.current || ordering) return
    const id = shown.days[dayIndex]?.id
    if (!id) return
    if (dialog.current?.open) {
      closeDialog(dialog.current, () => {
        choose(id)
        window.requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.planner-day .trip-date-trigger')?.focus({ preventScroll: true }))
      })
    } else transitionView(() => choose(id), dayIndex > index ? 'forward' : 'back')
  }
  function moveDay(origin:number,target:number) {
    if (!reorder || target < 0 || target >= shown.days.length || origin === target) return
    const ids = shown.days.map(day => day.id)
    restoreGrip.current = ids[origin]
    const [id] = ids.splice(origin,1)
    ids.splice(target,0,id)
    reorder(ids)
  }
  function updateDrag(state:DayOrderDrag, scroll = false) {
    const bounds = state.list.getBoundingClientRect()
    if (scroll) {
      const edge = 44
      const delta = state.y < bounds.top + edge ? -Math.min(12,(bounds.top + edge - state.y)/3)
        : state.y > bounds.bottom - edge ? Math.min(12,(state.y - bounds.bottom + edge)/3) : 0
      if (delta) state.list.scrollTop += delta
    }
    const scrollDelta = state.list.scrollTop - state.scrollTop
    const offset = state.y - state.startY + scrollDelta
    const height = state.rows[state.origin].offsetHeight
    const originalTop = state.centers[state.origin] - height / 2 - scrollDelta
    const topLimit = bounds.top - originalTop
    const bottomLimit = Math.max(topLimit,bounds.bottom - originalTop - height)
    state.rows[state.origin].style.translate = `0 ${Math.max(topLimit, Math.min(bottomLimit,offset))}px`
    state.target = state.centers.filter((center, i) => i !== state.origin && state.centers[state.origin] + offset > center).length
    state.rows.forEach((row,i) => {
      if (i !== state.origin) row.style.translate = `0 ${i > state.origin && i <= state.target ? -height : i < state.origin && i >= state.target ? height : 0}px`
      if (i === state.target && i !== state.origin) row.dataset.dateDropTarget = state.target < state.origin ? 'before' : 'after'
      else delete row.dataset.dateDropTarget
    })
  }
  function beginDrag(event:ReactPointerEvent<HTMLButtonElement>, origin:number) {
    if (!reorder || drag.current || !list.current || !event.isPrimary || event.button !== 0) return
    const rows = Array.from(list.current.querySelectorAll<HTMLElement>(':scope > li'))
    if (!rows[origin]) return
    rows.forEach(row => row.getAnimations().filter(animation=>animation.id === 'trip-layout').forEach(animation=>animation.cancel()))
    event.preventDefault()
    event.currentTarget.focus({preventScroll:true})
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { return }
    const state:DayOrderDrag = {list:list.current,rows,origin,target:origin,startY:event.clientY,y:event.clientY,
      scrollTop:list.current.scrollTop,centers:rows.map(row => {const rect=row.getBoundingClientRect();return rect.top+rect.height/2}),
      frame:0,pointerId:event.pointerId,ids:shown.days.map(day=>day.id)}
    drag.current = state
    state.list.dataset.sorting = 'true'
    rows[origin].dataset.dateDragging = 'true'
    const tick = () => {
      if (drag.current !== state) return
      updateDrag(state,true)
      state.frame = requestAnimationFrame(tick)
    }
    state.frame = requestAnimationFrame(tick)
  }
  function finishDrag(cancelled:boolean, event?:ReactPointerEvent<HTMLButtonElement>) {
    const state = drag.current
    if (!state || (event && event.pointerId !== state.pointerId)) return false
    if (event && !cancelled) {state.y=event.clientY;updateDrag(state)}
    drag.current = null
    resetDayOrderDrag(state)
    if (!cancelled && state.ids.join(',') === orderKey) moveDay(state.origin,state.target)
    return true
  }
  function dismiss() { finishDrag(true); closeDialog(dialog.current) }
  return <div className="planner-dates" data-single={shown.days.length === 1 ? true : undefined} role="group" aria-label="選擇旅程天數">
    {shown.days.length > 1 && <button type="button" aria-label="上一天" title="上一天" disabled={index === 0} onClick={() => select(index - 1)}><ChevronLeft size={22} /></button>}
    <button ref={trigger} className="trip-date-trigger" type="button" aria-haspopup="dialog" aria-label={`選擇日期：${label(index)}`} onClick={openDialog}>{label(index)} <ChevronDown size={17} /></button>
    {shown.days.length > 1 && <button type="button" aria-label="下一天" title="下一天" disabled={index === shown.days.length - 1} onClick={() => select(index + 1)}><ChevronRight size={22} /></button>}
    <dialog ref={dialog} className="trip-date-dialog motion-dialog date-order-dialog" onCancel={event => { event.preventDefault(); if (!finishDrag(true)) dismiss() }} aria-label="選擇日期" onClose={() => {finishDrag(true);restoreGrip.current=null;scrollLock.current?.();trigger.current?.focus({preventScroll:true})}} onClick={event => {
      if (event.target === event.currentTarget) dismiss()
    }}>
      <div className="trip-date-sheet">
        <header><h2>選擇日期</h2><button type="button" aria-label="關閉日期選擇" onClick={dismiss}><X size={21} /></button></header>
        {editable && shown.days.length > 1 && <p className="trip-date-order-hint">{ordering ? '儲存中…' : reorder ? '拖曳左側圖示以調整順序，或使用上下方向鍵。' : '請先儲存當前修改再排序。'}</p>}
        <ol ref={list} className="trip-date-options" aria-label="旅程日期">{shown.days.map((day, dayIndex) => <li key={day.id} className="trip-date-row" data-motion-id={day.id} data-day-id={day.id} data-selected={index === dayIndex}>
          {editable && shown.days.length > 1 && <button className="trip-date-grip" type="button" aria-label={`調整 Day ${dayIndex+1} 順序`} title="拖曳或使用方向鍵排序" disabled={!reorder}
            onPointerDown={event => beginDrag(event,dayIndex)} onPointerMove={event => {if(drag.current?.pointerId===event.pointerId)drag.current.y=event.clientY}}
            onPointerUp={event=>finishDrag(false,event)} onPointerCancel={event=>finishDrag(true,event)} onLostPointerCapture={event=>finishDrag(true,event)}
            onKeyDown={event=>{if(event.key==='ArrowUp'||event.key==='ArrowDown'){event.preventDefault();moveDay(dayIndex,dayIndex+(event.key==='ArrowUp'?-1:1))}}}><GripVertical size={22} aria-hidden="true"/></button>}
          <button className="trip-date-option" type="button" aria-pressed={index === dayIndex} onClick={() => select(dayIndex)}>
            <span className="trip-date-option-copy"><span>Day {dayIndex + 1}{shown.startDate && ` · ${label(dayIndex)}`}</span><strong>{day.title.replace(/^\d{1,2}\/\d{1,2}\s*[（(][^）)]*[）)]\s*/u, '') || `Day ${dayIndex + 1}`}</strong></span>
            <DayDateThumbnail day={day} places={shown.places} />
            <span className="trip-date-selected">{index === dayIndex && <Check size={17} aria-hidden="true" />}</span>
          </button>
        </li>)}</ol>
        {addDay && <button className="map" type="button" disabled={ordering || shown.days.length >= maxTripDays} onClick={() => {
          dismiss()
          addDay()
        }}><Plus size={18}/>新增一天</button>}
        {orderMessage && <div className="trip-date-order-status" role="status"><span>{orderMessage}</span>{undoOrder && <button type="button" onClick={undoOrder}>復原</button>}</div>}
      </div>
    </dialog>
  </div>
}

function EditDialog({ title, close, children, dirty = false }: { title: string; close: () => void; dirty?: boolean; children: (finish: (action?: () => void) => void) => ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    const y=window.scrollY
    const body=document.body
    const previous={position:body.style.position,top:body.style.top,width:body.style.width}
    Object.assign(body.style,{position:'fixed',top:`-${y}px`,width:'100%'})
    element?.showModal()
    return () => { if (element?.open) element.close();Object.assign(body.style,previous);window.scrollTo({top:y,behavior:'instant'}) }
  }, [])
  const finish = (action = close) => closeDialog(dialog.current, action)
  const dismiss = async () => { if (!dirty || await confirmAction('放棄未確認的修改？')) finish() }
  return <dialog ref={dialog} className="trip-edit-dialog motion-dialog floating-editor" aria-label={title} onCancel={event => {
    event.preventDefault()
    dismiss()
  }} onClick={event => {
    if (event.target === event.currentTarget) dismiss()
  }}>
    <div className="trip-edit-sheet">
      <header><h2>{title}</h2><button className="icon-button" type="button" aria-label="關閉編輯視窗" onClick={dismiss}><X size={22} /></button></header>
      {children(finish)}
    </div>
  </dialog>
}

export function DayEditor({ day, change, places, addPlace, openPlace, editPlace, dayActions, navigation, days, transfer, direct = false }: {
  day: TripDay; change: (day: TripDay, auto?: boolean) => void; direct?: boolean; places?: TripPlace[]
  addPlace?: (stop: TripStop, baseStop?: TripStop) => void; openPlace?: (id: string) => void; editPlace?: (id:string)=>void; dayActions?: ReactNode; navigation?: ReactNode; days?: TripDay[]; transfer?: (stop: TripStop, target: string, position: number, copy: boolean) => void
}) {
  const [selected, setSelected] = useState<TripStop | null>(null)
  const [newStopId, setNewStopId] = useState<string | null>(null)
  const [editingDay, setEditingDay] = useState<'settings' | 'lodging' | 'notes' | null>(null)
  const list = useListMotion(day.id)
  const [revealed, setRevealed] = useSwipeReveal()
  const [removed, setRemoved] = useState<{stop: TripStop; index: number} | null>(null)
  const [transferStop, setTransferStop] = useState<{stop: TripStop; copy: boolean} | null>(null)
  useEffect(() => {
    if (!removed) return
    const timer = setTimeout(() => setRemoved(null), 7000)
    return () => clearTimeout(timer)
  }, [removed])
  function removeStop(stop: TripStop) {
    const index = day.stops.findIndex(item => item.id === stop.id)
    if (index < 0) return
    animateRemoval(document.getElementById(`trip-stop-${stop.id}`))
    change({ ...day, stops: day.stops.filter(item => item.id !== stop.id) }, direct)
    setRemoved({ stop, index }); setRevealed(null); setSelected(null)
  }
  function reorder(stop: TripStop, target: number) {
    const stops = day.stops.filter(item => item.id !== stop.id)
    stops.splice(target, 0, stop)
    change({ ...day, stops }, direct)
  }
  const index = day.stops.findIndex(stop => stop.id === selected?.id)
  const isNewStop = index < 0 && !!selected && selected.id === newStopId
  function applyStop(stop: TripStop) {
    if (index < 0 && !isNewStop) return
    if (index < 0 && day.stops.length >= 40) return
    const stops = index < 0 ? [...day.stops, stop] : day.stops.map(item => item.id === stop.id ? stop : item)
    change({ ...day, stops }, direct)
    setSelected(null)
  }
  function moveStop(stop: TripStop, offset: number) {
    const stops = [...day.stops]
    stops.splice(index, 1)
    stops.splice(index + offset, 0, stop)
    change({ ...day, stops }, direct)
    setSelected(null)
  }
  return <section className="planner-day-details">
    {navigation}
    <div className="trip-day-edit-tools" data-integrated={!!navigation}>
      <button className="map planner-secondary" type="button" aria-label="當日設定" title="當日設定" onClick={() => setEditingDay('settings')}><Settings2 size={20} /><span>當日設定</span></button>
      <button className="button" type="button" aria-label="新增行程項目" title="新增行程項目" disabled={day.stops.length >= 40} onClick={() => {
        const stop = emptyStop()
        setNewStopId(stop.id)
        setSelected(stop)
      }}><Plus size={22} /><span>新增行程項目</span></button>
    </div>
    {day.stops.length > 0 && <label className="trip-stop-sort">排序<select aria-label="排序" value={day.stopOrder ?? 'time'} onChange={event => change({ ...day, stopOrder: event.target.value === 'manual' ? 'manual' : 'time' })}>
      <option value="time">依時間排序</option><option value="manual">手動排序</option>
    </select></label>}
    {day.stops.length ? <ol ref={list} className="planner-timeline">{orderedStops(day).map(stop =>
      <TimelineStop key={stop.id} stop={stop} place={places?.find(entry => entry.id === stop.placeId)} edit={() => { setRevealed(null); setNewStopId(null);setSelected(stop) }}
        revealed={revealed?.id === stop.id ? revealed.side : 0} reveal={side => setRevealed(side ? {id: stop.id, side} : null)}
        direct={direct} reorder={day.stopOrder === 'manual' ? target=>reorder(stop,target) : undefined} openPlace={direct ? openPlace : undefined} remove={() => removeStop(stop)}
        transfer={transfer && days ? copy => { setRevealed(null); setTransferStop({stop, copy}) } : undefined} />
    )}</ol> : <p>尚未安排活動。</p>}
    <button className="trip-day-extra trip-edit-extra" type="button" onClick={() => setEditingDay('lodging')}>
      <span><BedDouble size={19} aria-hidden="true" /><strong>住宿</strong><span>編輯</span><ChevronRight size={18} aria-hidden="true" /></span>
      <p>{day.lodging || '新增住宿'}</p>
    </button>
    <button className="trip-day-extra trip-edit-extra" type="button" onClick={() => setEditingDay('notes')}>
      <span><StickyNote size={19} aria-hidden="true" /><strong>備註</strong><span>編輯</span><ChevronRight size={18} aria-hidden="true" /></span>
      <p>{day.notes || '新增備註'}</p>
    </button>
    {removed && !day.stops.some(item => item.id === removed.stop.id) && <div className="gesture-toast" role="status"><span>已刪除行程項目</span><button type="button" disabled={day.stops.length >= 40} onClick={() => { const stops = [...day.stops]; stops.splice(removed.index, 0, removed.stop); change({...day, stops}, direct); setRemoved(null) }}>復原</button><button type="button" aria-label="關閉通知" onClick={() => setRemoved(null)}><X size={18} /></button></div>}
    {transferStop && days && transfer && <TransferDialog source={day.id} days={days} stop={transferStop.stop} copy={transferStop.copy} close={() => setTransferStop(null)} apply={(target, position, stop) => { transfer(stop, target, position, transferStop.copy); setTransferStop(null) }} />}
    {editingDay && <DaySettingsDialog initial={day} focus={editingDay} actions={dayActions} close={() => setEditingDay(null)} apply={next => {
      change(next,direct)
      setEditingDay(null)
    }} />}
    {selected && <StopEditorDialog key={selected.id} initial={selected} places={places} isNew={isNewStop}
      close={() => setSelected(null)} apply={applyStop}
      transfer={index >= 0 && transfer && days ? (copy,stop) => { setTransferStop({stop, copy}); setSelected(null) } : undefined}
      moveUp={day.stopOrder === 'manual' && index > 0 ? stop => moveStop(stop, -1) : undefined}
      moveDown={day.stopOrder === 'manual' && index >= 0 && index < day.stops.length - 1 ? stop => moveStop(stop, 1) : undefined}
      remove={index >= 0 ? () => removeStop(selected) : undefined}
      addPlace={stop => { setSelected(null); addPlace?.(stop, isNewStop ? undefined : selected) }}
      openPlace={stop => { applyStop(stop); if (stop.placeId) (editPlace ?? openPlace)?.(stop.placeId) }} />}
  </section>
}

function DaySettingsDialog({ initial, focus, actions, close, apply }: { initial: TripDay; focus: 'settings' | 'lodging' | 'notes'; actions: ReactNode; close: () => void; apply: (day: TripDay) => void }) {
  const [day, setDraft] = useState(initial)
  const { notes, additions } = splitScheduleNotes(day.notes, day.stops, 40)
  return <EditDialog title="當日設定" close={close} dirty={day !== initial}>{finish => <>
    <div className="form-grid">
      <label className="wide">當日標題<input maxLength={120} value={day.title} onChange={e => setDraft({ ...day, title: e.target.value })} /><small>顯示在當天行程上方，例如抵達河內。</small></label>
      <label className="wide">住宿<textarea autoFocus={focus === 'lodging'} maxLength={1000} value={day.lodging} onChange={e => setDraft({ ...day, lodging: e.target.value })} /></label>
      <label className="wide">備註<textarea autoFocus={focus === 'notes'} maxLength={2000} value={day.notes} onChange={e => setDraft({ ...day, notes: e.target.value })} /></label>
      {additions.length > 0 && <div className="wide"><button className="map" type="button" onClick={() => setDraft({
        ...day,
        notes,
        stops: [...day.stops, ...additions.map(stop => ({ ...stop, id: crypto.randomUUID() }))],
      })}>將備註中的 {additions.length} 個時段轉成行程項目</button></div>}
    </div>
    <div className="trip-edit-footer"><button className="map planner-secondary" type="button" onClick={() => finish()}>取消</button>
      <button className="button" type="button" onClick={() => finish(() => apply(day))}>完成</button></div>
    {actions && <fieldset className="trip-day-management" disabled={day !== initial} onClick={event => {
      if (event.target instanceof Element && event.target.closest('button:not(:disabled):not([data-confirm-delete])')) close()
    }}>{actions}</fieldset>}
  </>}</EditDialog>
}

function StopEditorDialog({ initial, places, isNew, close, apply, moveUp, moveDown, remove, addPlace, openPlace, transfer }: {
  initial: TripStop; places?: TripPlace[]; isNew: boolean; close: () => void; apply: (stop: TripStop) => void
  transfer?: (copy: boolean, stop:TripStop) => void; moveUp?: (stop: TripStop) => void; moveDown?: (stop: TripStop) => void; remove?: () => void
  addPlace: (stop: TripStop) => void; openPlace: (stop: TripStop) => void
}) {
  const [stop, setStop] = useState(initial)
  const parsed = parseStopTime(initial.time)
  const legacyTime = !!initial.time && (!parsed || (!!parsed.end && parsed.end < parsed.start))
  const [start, setStart] = useState(legacyTime ? '' : parsed?.start ?? '')
  const [end, setEnd] = useState(legacyTime ? '' : parsed?.end ?? '')
  const [timeEdited, setTimeEdited] = useState(false)
  const invalidTime = !!end && (!start || end < start)
  const category = stopCategory(stop, places?.find(place => place.id === stop.placeId))
  function edit(values: Partial<TripStop>) { setStop(previous => ({ ...previous, ...values })) }
  function setTime(nextStart: string, nextEnd: string) {
    setStart(nextStart)
    setEnd(nextEnd)
    setTimeEdited(true)
    edit({ time: nextEnd ? `${nextStart}–${nextEnd}` : nextStart })
  }
  return <EditDialog title={isNew ? '新增行程項目' : '編輯行程項目'} close={close} dirty={stop !== initial}>{finish => <>
      <div className="activity-editor-fields form-grid">
        <label className="wide activity-title-field"><span><CategoryIcon category={category} title={stop.title}/>項目名稱</span><input maxLength={120} value={stop.title} onChange={e => edit({ title: e.target.value })} /></label>
        <label>開始時間（選填）<input type="time" value={start} onChange={e => setTime(e.target.value, end)} /><small>留空表示未定</small></label>
        <label>結束時間（選填）<input type="time" value={end} onChange={e => setTime(start, e.target.value)} /></label>
        {legacyTime && !timeEdited && <p className="wide">原始時間：{initial.time}</p>}
        {invalidTime && <p className="wide" role="alert">請填寫開始時間，結束時間須在同一天且不早於開始。</p>}
        <label>行程類別<select value={isStopCategory(stop.category) ? stop.category : ''} onChange={e => {
          const value = e.target.value
          if (isStopCategory(value)) edit({ category: value })
          else setStop(previous => { const next = { ...previous }; delete next.category; return next })
        }}>
          <option value="">自動辨識（{stopCategories[category]}）</option>
          {Object.entries(stopCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        {places && <div className="wide actions activity-place-field">
          <label>從旅程資料帶入<select value={places.some(place => place.id === stop.placeId) ? stop.placeId : ''} onChange={e => {
            const previous = places.find(place => place.id === stop.placeId)
            const next = e.target.value
            setStop(item => next ? { ...item, placeId: next } : previous ? detachPlace(item, previous) : item)
          }}>
            <option value="">使用文字地點</option>
            {places.map(place => <option key={place.id} value={place.id}>{place.name || '未命名地點'}</option>)}
          </select></label>
          {stop.placeId && places.some(place => place.id === stop.placeId)
            ? <button type="button" className="map planner-secondary" disabled={invalidTime} onClick={() => finish(() => openPlace(stop))} aria-label="編輯地點資料" title="編輯地點資料"><Pencil size={18}/></button>
            : <button type="button" className="map planner-secondary" onClick={() => finish(() => addPlace(stop))} disabled={invalidTime || places.length >= maxTripPlaces} aria-label="新增地點資料" title="新增地點資料"><Plus size={20}/></button>}
        </div>}
        {!places?.some(place => place.id === stop.placeId) && <label className="wide">地點名稱<input maxLength={160} value={stop.location} onChange={e => edit({ location: e.target.value })} /></label>}
        <label className="wide">項目備註<textarea maxLength={600} value={stop.note} onChange={e => edit({ note: e.target.value })} /></label>
      </div>
    {transfer && <div className="actions activity-transfer"><button type="button" className="map planner-secondary" disabled={invalidTime} onClick={() => finish(() => transfer(false,stop))}><CalendarDays size={18} />移動日期</button><button type="button" className="map planner-secondary" disabled={invalidTime} onClick={() => finish(() => transfer(true,stop))}><Copy size={18} />複製</button></div>}
    <div className="trip-edit-footer">
      {!isNew && <div className="actions trip-edit-order">
        <button className="icon-button" type="button" aria-label="上移項目" disabled={invalidTime || !moveUp} onClick={() => finish(() => moveUp?.(stop))}><ArrowUp size={20} /></button>
        <button className="icon-button" type="button" aria-label="下移項目" disabled={invalidTime || !moveDown} onClick={() => finish(() => moveDown?.(stop))}><ArrowDown size={20} /></button>

      </div>}
      <button className="map planner-secondary" type="button" onClick={() => finish()}>取消</button>
      <button className="button" type="button" disabled={invalidTime || !stop.title.trim()} onClick={() => finish(() => apply(stop))}>完成</button>
    </div>
    {remove && <div className="trip-edit-danger">
      <button className="map trip-remove-stop" type="button" onClick={() => finish(remove)}><Trash2 size={18}/>刪除項目</button>
    </div>}
  </>}</EditDialog>
}

export function DayDetails({ day, index, startDate, places, openPlace, navigation, total }: {
  day: TripDay; index: number; startDate: string; places: TripPlace[]; openPlace?: (id: string) => void; navigation?: ReactNode; total?: number
}) {
  const [revealed, setRevealed] = useSwipeReveal()
  return <section className="planner-day-details">
    <DayCover day={day} index={index} startDate={startDate} places={places} total={total} />
    {navigation}
    {day.stops.length ? <ol className="planner-timeline">{orderedStops(day).map(stop =>
      <TimelineStop key={stop.id} stop={stop} place={places.find(entry => entry.id === stop.placeId)} openPlace={openPlace} revealed={revealed?.id === stop.id ? revealed.side : 0} reveal={openPlace ? side => setRevealed(side ? {id: stop.id, side} : null) : undefined} />
    )}</ol> : <p>尚未安排活動。</p>}
    {day.lodging && <aside className="trip-day-extra"><h3><BedDouble size={19} aria-hidden="true" />住宿</h3><p>{day.lodging}</p></aside>}
    {day.notes && <aside className="trip-day-extra"><h3><StickyNote size={19} aria-hidden="true" />備註</h3><p>{day.notes}</p></aside>}
  </section>
}

function TimelineStop({ stop, place, openPlace, edit, revealed = 0, reveal, remove, transfer, direct = false, reorder }: {
  stop: TripStop; place?: TripPlace; openPlace?: (id: string) => void; edit?: () => void; revealed?: number; reveal?: (side: number) => void; remove?: () => void; transfer?: (copy: boolean) => void; direct?: boolean; reorder?: (target:number)=>void
}) {
  const [expanded, setExpanded] = useState(false)
  const tap = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null)
  const held = useRef(false)
  const drag = useRef<{rows:HTMLElement[]; origin:number; target:number; startY:number; scrollY:number; centers:number[]; y:number; frame:number; moved:boolean}|null>(null)
  const point = useRef({x:0,y:0,id:0})
  useEffect(()=>()=>{if(tap.current)clearTimeout(tap.current);if(hold.current)clearTimeout(hold.current)},[])
  const { address, mapUrl, query } = placeLocation(stop, place)
  const category = stopCategory(stop, place)
  const detailId = `trip-stop-detail-${stop.id}`
  const photoCredit = httpsLink(place?.photoCreditUrl)
  const fallbackPhoto = stopPhotoExample(stop, place)
  const row = useRef<HTMLLIElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const element=surface.current
    const prevent=(event:TouchEvent)=>{if(drag.current && event.cancelable)event.preventDefault()}
    element?.addEventListener('touchmove',prevent,{passive:false})
    return ()=>{element?.removeEventListener('touchmove',prevent);if(drag.current)cancelAnimationFrame(drag.current.frame)}
  },[])
  function beginSort(y:number) {
    const element=row.current
    if(!element || !reorder || !surface.current)return
    try { surface.current.setPointerCapture(point.current.id) } catch { return }
    const rows=[...element.parentElement!.querySelectorAll<HTMLElement>(':scope > [data-motion-id]')]
    const origin=rows.indexOf(element)
    drag.current={rows,origin,target:origin,startY:y,scrollY:window.scrollY,centers:rows.map(item=>item.getBoundingClientRect().top+item.offsetHeight/2),y,frame:0,moved:false}
    held.current=true;element.dataset.directSorting='true';reveal?.(0)
    const tick=()=>{
      const state=drag.current
      if(!state || !row.current)return
      if(state.moved){const edge=90;const scroll=state.y<edge?-8:state.y>innerHeight-edge?8:0;if(scroll)window.scrollBy({top:scroll,behavior:'instant'})}
      const offset=state.y-state.startY+window.scrollY-state.scrollY
      row.current.style.translate=`0 ${offset}px`
      state.target=state.centers.filter((center,index)=>index!==state.origin&&state.centers[state.origin]+offset>center).length
      state.rows.forEach((item,index)=>{if(index!==state.origin)item.style.translate=`0 ${index>state.origin&&index<=state.target?-element.offsetHeight:index<state.origin&&index>=state.target?element.offsetHeight:0}px`})
      state.frame=requestAnimationFrame(tick)
    };tick()
  }
  function finishSort(cancelled:boolean) {
    const state=drag.current
    if(!state)return false
    drag.current=null;cancelAnimationFrame(state.frame);state.rows.forEach(item=>item.style.removeProperty('translate'));if(row.current)delete row.current.dataset.directSorting
    if(!cancelled && state.target!==state.origin)reorder?.(state.target)
    return true
  }
  const leftWidth = edit && !direct ? actionWidth * (transfer ? 2 : 0) : (query || mapUrl ? actionWidth : 0)
  const rightWidth = edit && remove ? actionWidth : 0
  const resting = revealed > 0 ? leftWidth : revealed < 0 ? -rightWidth : 0
  const gesture = useGesture({axis: 'x', move(distance) {
    if (!surface.current) return
    surface.current.dataset.dragging = 'true'
    const offset = Math.max(-rightWidth, Math.min(leftWidth, resting + distance))
    surface.current.style.translate = `${offset}px 0`
  }, end(distance, velocity, cancelled) {
    if (!surface.current) return
    delete surface.current.dataset.dragging
    surface.current.style.removeProperty('translate')
    if (cancelled || Math.abs(distance) < 25 && Math.abs(velocity) < .35) return
    const offset = resting + distance
    reveal?.(offset > 35 && leftWidth ? 1 : offset < -35 && rightWidth ? -1 : 0)
  } })
  const mapHref = mapsLink(mapUrl) || mapsLink(query) || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
  return <li ref={row} data-swipe-row={reveal ? '' : undefined} data-swipe-open={revealed !== 0} id={edit ? `trip-stop-${stop.id}` : openPlace ? `trip-view-stop-${stop.id}` : undefined} tabIndex={edit || openPlace ? -1 : undefined} data-category={category} data-motion-id={stop.id}>
    {reveal && <div className="gesture-actions" aria-hidden={!revealed} inert={!revealed}>
      {leftWidth > 0 && <div className="gesture-actions-left" inert={revealed <= 0}>{edit && !direct ? <><button type="button" className="gesture-move" onClick={() => transfer?.(false)}><CalendarDays size={20} />移動</button><button type="button" className="gesture-copy" onClick={() => transfer?.(true)}><Copy size={20} />複製</button></> : <a href={mapHref} className="gesture-map" target="_blank" rel="noreferrer" onClick={() => reveal(0)}><MapPin size={20} />地圖</a>}</div>}
      {rightWidth > 0 && <div className="gesture-actions-right" inert={revealed >= 0}>{edit ? <button type="button" className="gesture-delete" onClick={remove}><Trash2 size={20} />刪除</button> : <button type="button" className="gesture-map" onClick={() => { reveal(0); setExpanded(true) }}><Info size={20} />介紹</button>}</div>}
    </div>}
    <div ref={surface} className="planner-stop-content" style={reveal ? {'--gesture-rest': `${resting}px`} as CSSProperties : undefined} {...(reveal ? gesture : {})} onPointerDown={event=>{held.current=false;gesture.onPointerDown(event); if(reorder && event.isPrimary && event.button===0 && !(event.target as Element).closest('a,input,select,textarea')){held.current=false;point.current={x:event.clientX,y:event.clientY,id:event.pointerId};hold.current=setTimeout(()=>beginSort(point.current.y),350)}}} onPointerMove={event=>{if(drag.current){drag.current.y=event.clientY;drag.current.moved ||= Math.abs(event.clientY-drag.current.startY)>5;return}gesture.onPointerMove(event);if(Math.hypot(event.clientX-point.current.x,event.clientY-point.current.y)>10&&hold.current)clearTimeout(hold.current)}} onPointerUp={event=>{if(hold.current)clearTimeout(hold.current);if(!finishSort(false))gesture.onPointerUp(event);else gesture.onPointerCancel(event)}} onPointerLeave={event=>{if(!drag.current&&hold.current)clearTimeout(hold.current);gesture.onPointerLeave(event)}} onPointerCancel={event=>{if(hold.current)clearTimeout(hold.current);finishSort(true);gesture.onPointerCancel(event)}} onLostPointerCapture={event=>{if(event.target===event.currentTarget)finishSort(true);gesture.onLostPointerCapture(event)}}>
      <div className="trip-stop-summary">
        <span className="planner-stop-time">{stop.time || '未定'}</span>
        <span className="stop-category-icon timeline-marker" title={stopCategories[category]}>
          <span className="sr-only">{stopCategories[category]}</span><CategoryIcon category={category} title={stop.title} size={24} />
        </span>
        <div className="trip-stop-copy">
          <strong className="trip-stop-title">{stop.title || '未命名項目'}</strong>
          {stop.note && <span className="trip-stop-caption">{stop.note}</span>}
        </div>
        <StopThumbnail stop={stop} place={place} />
        {edit && !direct && <div className="actions trip-stop-actions"><button className="map" type="button" aria-haspopup="dialog" aria-label={`編輯行程項目：${stop.title || '未命名項目'}`} onClick={() => { if(held.current)return;reveal?.(0); edit() }}><Pencil size={18} aria-hidden="true" /></button></div>}
        {openPlace && <div className="actions trip-stop-actions">
          <button className="map" type="button" aria-expanded={expanded} aria-controls={detailId}
            aria-label={`查看詳細資料：${stop.title}`} title="詳細資料" onClick={event => {reveal?.(0);if(!direct || event.detail===0){setExpanded(value=>!value);return}if(held.current)return;if(tap.current){clearTimeout(tap.current);tap.current=null;edit?.()}else tap.current=setTimeout(()=>{tap.current=null;setExpanded(value=>!value)},240)}}>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>}
      </div>
      <div className="trip-stop-disclosure" data-expanded={(!edit || direct) && (!openPlace || expanded)} aria-hidden={(!!edit && !direct) || (!!openPlace && !expanded)} inert={(!!edit && !direct) || (!!openPlace && !expanded)}>
      <div className="trip-stop-disclosure-inner"><div className="trip-stop-detail" id={openPlace ? detailId : undefined}>
        {(query || mapUrl) && <MapLink query={query} url={mapUrl} />}
        {direct && edit && <button type="button" className="map" onClick={edit}><Pencil size={16}/>編輯行程</button>}
        {address && <p><MapPin size={14} aria-hidden="true" /> {address}</p>}
        {stop.note && <p className="trip-stop-note">{stop.note}</p>}
        {place?.description && <p>{place.description}</p>}
        {!address && !stop.note && !place?.description && <p>尚未填寫詳細資料。</p>}
        {place && openPlace && <button className="map" type="button" onClick={() => openPlace(place.id)}>地點介紹與來源</button>}
        {fallbackPhoto && <a className="map" href={`${import.meta.env.BASE_URL}image-credits.html`} target="_blank" rel="noreferrer">{fallbackPhoto.illustration ? '菜色示意與照片來源' : '照片來源'}</a>}
        {place?.photoSource && !fallbackPhoto && <p className="trip-stop-photo-credit">{photoCredit ? <a href={photoCredit} target="_blank" rel="noreferrer">{place.photoSource}</a> : place.photoSource}</p>}
      </div></div>
      </div>
    </div>
  </li>
}

function useSwipeReveal() {
  const [revealed, setRevealed] = useState<{id: string; side: number} | null>(null)
  useEffect(() => {
    if (!revealed) return
    function closeOutside(event: globalThis.PointerEvent) {
      const row = (event.target as Element).closest<HTMLElement>('[data-swipe-row]')
      if (row?.dataset.motionId !== revealed?.id) setRevealed(null)
    }
    document.addEventListener('pointerdown', closeOutside, true)
    return () => document.removeEventListener('pointerdown', closeOutside, true)
  }, [revealed])
  return [revealed, setRevealed] as const
}

function TransferDialog({source, days, stop, copy, close, apply}: {source: string; days: TripDay[]; stop: TripStop; copy: boolean; close: () => void; apply: (id: string, position: number, stop: TripStop) => void}) {
  const eligible = days.filter(day => (copy || day.id !== source) && day.stops.length < 40)
  const [target, setTarget] = useState(eligible[0]?.id ?? '')
  const [position, setPosition] = useState(eligible[0]?.stops.length ?? 0)
  const [time, setTime] = useState(stop.time)
  const day = eligible.find(item => item.id === target)
  const parsed = parseStopTime(time)
  const invalidTime = time !== stop.time && !!time.trim() && (!parsed || (!!parsed.end && parsed.end < parsed.start))
  return <EditDialog title={copy ? '複製行程' : '移動行程'} close={close}>{finish => <>
    <div className="form-grid"><label>目標日期<select value={target} onChange={event => { setTarget(event.target.value); setPosition(eligible.find(item => item.id === event.target.value)?.stops.length ?? 0) }}>
      {eligible.map(item => <option key={item.id} value={item.id}>Day {days.indexOf(item) + 1} · {item.title}</option>)}
    </select></label>{day?.stopOrder === 'manual' && <label>插入位置<select value={position} onChange={event => setPosition(Number(event.target.value))}>
      {day?.stops.map((item, index) => <option key={item.id} value={index}>在 {item.title} 前</option>)}<option value={day?.stops.length ?? 0}>最後一項</option>
    </select></label>}{copy && <label>時間<input placeholder="例如 09:30" value={time} maxLength={60} onChange={event => setTime(event.target.value)} /></label>}</div>
    {!day && <p>沒有可新增行程的日期。</p>}
    {invalidTime && <p role="alert">請輸入有效的同日時間，例如 09:30 或 09:30–10:30。</p>}
    <div className="trip-edit-footer"><button className="map planner-secondary" type="button" onClick={() => finish()}>取消</button><button className="button" type="button" disabled={!day || invalidTime} onClick={() => finish(() => apply(target, day?.stopOrder === 'manual' ? position : day?.stops.length ?? 0, {...stop, time}))}>確認{copy ? '複製' : '移動'}</button></div>
  </>}</EditDialog>
}

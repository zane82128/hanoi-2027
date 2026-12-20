import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react'
import { ArrowDown, ArrowUp, Copy, CalendarDays, BedDouble, Check, ChevronDown, ChevronLeft, ChevronRight, X, Coffee, Info, Landmark, MapPin, Pencil, Plus, Settings2, ShoppingBag, StickyNote, Sunset, TrainFront, Trash2, Utensils, Plane } from 'lucide-react'
import { animateRemoval, closeDialog, transitionView, useListMotion } from '../../shared/motion'
import { actionWidth, useGesture, useSheetGesture } from '../../shared/gestures'
import { MapLink } from '../../shared/components'
import { guidePhotoExample, PlacePhoto } from '../guide/TripPlaces'
import { splitScheduleNotes } from '../../shared/splitSchedule'
import { isStopCategory, stopCategories, stopCategory, type StopCategory } from '../../shared/stopCategories'
import './tripDays.css'
import { detachPlace, httpsLink, emptyStop, mapsLink, maxTripPlaces, placeLocation, tripDate, type Trip, type TripDay, type TripPlace, type TripStop } from './trips'

const categoryIcons = {
  transport: TrainFront, restaurant: Utensils, cafe: Coffee, attraction: Landmark,
  lodging: BedDouble, shopping: ShoppingBag, leisure: Sunset, other: MapPin,
}

function CategoryIcon({ category, title = '', size = 19 }: { category: StopCategory; title?: string; size?: number }) {
  const Icon = category === 'transport' && /搭機|機場|航班|飛機|\bflight\b|\bBR\d+/iu.test(title) ? Plane : categoryIcons[category]
  return <Icon size={size} aria-hidden="true" />
}

function dayCover(day: TripDay, places: TripPlace[]) {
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

export function DayCover({ day, index, startDate, places, total, swipe, adjacentDays }: { day: TripDay; index: number; startDate: string; places: TripPlace[]; total?: number; swipe?: (offset: number) => void; adjacentDays?: TripDay[] }) {
  const cover = dayCover(day, places)
  const [failedSrc, setFailedSrc] = useState('')
  const date = tripDate(startDate, index)
  const hasPhoto = !!cover && cover.src !== failedSrc
  const coverRef = useRef<HTMLElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const gesture = useGesture({ axis: 'x', move(distance) {
    const element = coverRef.current
    if (!swipe || !element) return
    element.dataset.dragging = 'true'
    const allowed = distance < 0 ? index < (total ?? 1) - 1 : index > 0
    const offset = distance * (allowed ? 1 : .18)
    element.style.translate = `${offset}px 0`
    const track = viewport.current
    if (track) { track.dataset.dragging = 'true'; track.querySelectorAll<HTMLElement>('.day-cover-preview').forEach(preview => { preview.style.translate = `${offset}px 0` }) }
  }, end(distance, velocity, cancelled) {
    const element = coverRef.current
    if (!element) return
    delete element.dataset.dragging
    element.style.removeProperty('translate')
    if (viewport.current) { delete viewport.current.dataset.dragging; viewport.current.querySelectorAll<HTMLElement>('.day-cover-preview').forEach(preview => preview.style.removeProperty('translate')) }
    if (swipe && !cancelled && (Math.abs(distance) > element.clientWidth * .25 || (Math.abs(distance) > 35 && Math.abs(velocity) > .45))) swipe(distance < 0 ? 1 : -1)
  } })
  const content = <header ref={coverRef} className="trip-day-cover" data-photo={hasPhoto} data-swipe={!!swipe} {...(swipe ? gesture : {})}>
    {hasPhoto && <img src={cover.src} alt={cover.subject} decoding="async" referrerPolicy="no-referrer" onError={() => setFailedSrc(cover.src)} />}
    <div className="trip-day-cover-content">
      <div className="trip-day-date">Day {index + 1}{total && ` / ${total}`}{date && <time className="trip-print-date" dateTime={date}> {date}</time>}</div>
      <h2>{day.title.replace(/^\d{1,2}\/\d{1,2}\s*[（(][^）)]*[）)]\s*/u, '') || '當日行程'}</h2>
    </div>
    {hasPhoto && cover.credit && <a className="trip-day-credit" href={cover.credit} target="_blank" rel="noreferrer"
      title={`${cover.subject}照片來源`} aria-label={`${cover.subject}照片來源`}><Info size={18} aria-hidden="true" /></a>}
  </header>
  if (!swipe || !adjacentDays) return content
  return <div ref={viewport} className="day-cover-viewport">{[-1, 1].map(offset => {
    const adjacent = adjacentDays[index + offset]
    if (!adjacent) return null
    const image = dayCover(adjacent, places)
    return <div key={offset} className="day-cover-preview" data-side={offset} aria-hidden="true">
      {image && <img src={image.src} alt="" draggable={false} referrerPolicy="no-referrer" />}
      <div><strong>{adjacent.title || '當日行程'}</strong><small>Day {index + offset + 1} / {total}</small></div>
    </div>
  })}{content}</div>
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

export function DayNavigation({ shown, selected, choose }: { shown: Trip; selected: string; choose: (id: string) => void }) {
  const index = Math.max(0, shown.days.findIndex(day => day.id === selected))
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  function label(dayIndex: number) {
    const date = tripDate(shown.startDate, dayIndex)
    return date ? new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(date)) : `Day ${dayIndex + 1}`
  }
  function select(dayIndex: number) {
    if (dialog.current?.open) {
      closeDialog(dialog.current, () => {
        choose(shown.days[dayIndex].id)
        window.requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.planner-day .trip-date-trigger')?.focus({ preventScroll: true }))
      })
    } else transitionView(() => choose(shown.days[dayIndex].id), dayIndex > index ? 'forward' : 'back')
  }
  const nav = useRef<HTMLDivElement>(null)
  const swipe = useGesture({ axis: 'x', move(distance) {
    if (!nav.current) return
    nav.current.dataset.dragging = 'true'
    nav.current.style.translate = `${Math.max(-12, Math.min(12, distance * .15))}px 0`
  }, end(distance, velocity, cancelled) {
    if (!nav.current) return
    delete nav.current.dataset.dragging
    nav.current.style.removeProperty('translate')
    const next = index + (distance < 0 ? 1 : -1)
    if (!cancelled && next >= 0 && next < shown.days.length && (Math.abs(distance) > nav.current.clientWidth * .25 || (Math.abs(distance) > 35 && Math.abs(velocity) > .45))) select(next)
  } })
  const sheet = useSheetGesture(dialog, () => closeDialog(dialog.current))
  return <div ref={nav} {...swipe} onPointerDown={event => { if (!(event.target as Element).closest('dialog')) swipe.onPointerDown(event) }} className="planner-dates" role="group" aria-label="選擇旅程天數">
    <button type="button" aria-label="上一天" disabled={index === 0} onClick={() => select(index - 1)}><ChevronLeft size={22} /></button>
    <button ref={trigger} className="trip-date-trigger" type="button" aria-haspopup="dialog" aria-label={`選擇日期：${label(index)}`} onClick={() => dialog.current?.showModal()}>{label(index)} <ChevronDown size={17} /></button>
    <button type="button" aria-label="下一天" disabled={index === shown.days.length - 1} onClick={() => select(index + 1)}><ChevronRight size={22} /></button>
    <dialog ref={dialog} className="trip-date-dialog motion-dialog" onCancel={event => { event.preventDefault(); closeDialog(dialog.current) }} aria-label="選擇日期" onClose={() => trigger.current?.focus({ preventScroll: true })} onClick={event => {
      if (event.target === event.currentTarget) closeDialog(event.currentTarget)
    }}>
      <div className="trip-date-sheet">
        <header className="gesture-sheet-handle" {...sheet}><h2>選擇日期</h2><button type="button" aria-label="關閉日期選擇" onClick={() => closeDialog(dialog.current)}><X size={21} /></button></header>
        <div className="trip-date-options">{shown.days.map((day, dayIndex) => <button key={day.id} type="button" aria-pressed={index === dayIndex} onClick={() => select(dayIndex)}>
          <span>{label(dayIndex)}</span><small>{day.title.replace(/^\d{1,2}\/\d{1,2}\s*[（(][^）)]*[）)]\s*/u, '') || `Day ${dayIndex + 1}`}</small>{index === dayIndex && <Check size={19} aria-hidden="true" />}
        </button>)}</div>
      </div>
    </dialog>
  </div>
}

function EditDialog({ title, close, children, dirty = false }: { title: string; close: () => void; dirty?: boolean; children: (finish: (action?: () => void) => void) => ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => { if (element?.open) element.close() }
  }, [])
  const finish = (action = close) => closeDialog(dialog.current, action)
  const sheet = useSheetGesture(dialog, () => { if (!dirty || window.confirm('放棄未確認的修改？')) finish() })
  return <dialog ref={dialog} className="trip-edit-dialog motion-dialog" aria-label={title} onCancel={event => {
    event.preventDefault()
    finish()
  }} onClick={event => {
    if (event.target === event.currentTarget) finish()
  }}>
    <div className="trip-edit-sheet">
      <header className="gesture-sheet-handle" {...sheet}><h2>{title}</h2><button className="icon-button" type="button" aria-label="關閉編輯視窗" onClick={() => finish()}><X size={22} /></button></header>
      {children(finish)}
    </div>
  </dialog>
}

export function DayEditor({ day, change, places, addPlace, openPlace, dayActions, navigation, days, transfer }: {
  day: TripDay; change: (day: TripDay) => void; places?: TripPlace[]
  addPlace?: (stop: TripStop) => void; openPlace?: (id: string) => void; dayActions?: ReactNode; navigation?: ReactNode; days?: TripDay[]; transfer?: (stop: TripStop, target: string, position: number, copy: boolean) => void
}) {
  const [selected, setSelected] = useState<TripStop | null>(null)
  const [editingDay, setEditingDay] = useState(false)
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
    change({ ...day, stops: day.stops.filter(item => item.id !== stop.id) })
    setRemoved({ stop, index }); setRevealed(null); setSelected(null)
  }
  function reorder(stop: TripStop, target: number) {
    const stops = day.stops.filter(item => item.id !== stop.id)
    stops.splice(target, 0, stop)
    change({ ...day, stops })
  }
  const index = day.stops.findIndex(stop => stop.id === selected?.id)
  function applyStop(stop: TripStop) {
    if (index < 0 && day.stops.length >= 40) return
    const stops = index < 0 ? [...day.stops, stop] : day.stops.map(item => item.id === stop.id ? stop : item)
    change({ ...day, stops })
    setSelected(null)
  }
  function moveStop(stop: TripStop, offset: number) {
    const stops = [...day.stops]
    stops.splice(index, 1)
    stops.splice(index + offset, 0, stop)
    change({ ...day, stops })
    setSelected(null)
  }
  return <section className="planner-day-details">
    <div className="trip-day-edit-tools" data-integrated={!!navigation}>
      <button className="map planner-secondary" type="button" aria-label="當日設定" title="當日設定" onClick={() => setEditingDay(true)}><Settings2 size={20} /><span>當日設定</span></button>
      {navigation}
      <button className="button" type="button" aria-label="新增行程項目" title="新增行程項目" disabled={day.stops.length >= 40} onClick={() => setSelected(emptyStop())}><Plus size={22} /><span>新增行程項目</span></button>
    </div>
    {day.stops.length ? <ol ref={list} className="planner-timeline">{day.stops.map(stop =>
      <TimelineStop key={stop.id} stop={stop} place={places?.find(entry => entry.id === stop.placeId)} edit={() => { setRevealed(null); setSelected(stop) }}
        revealed={revealed?.id === stop.id ? revealed.side : 0} reveal={side => setRevealed(side ? {id: stop.id, side} : null)}
        remove={() => removeStop(stop)} reorder={target => reorder(stop, target)}
        transfer={transfer && days ? copy => { setRevealed(null); setTransferStop({stop, copy}) } : undefined} />
    )}</ol> : <p>尚未安排活動。</p>}
    <button className="trip-day-extra trip-edit-extra" type="button" onClick={() => setEditingDay(true)}>
      <span><BedDouble size={19} aria-hidden="true" /><strong>住宿</strong><ChevronRight size={18} aria-hidden="true" /></span>
      <p>{day.lodging || '新增住宿'}</p>
    </button>
    <button className="trip-day-extra trip-edit-extra" type="button" onClick={() => setEditingDay(true)}>
      <span><StickyNote size={19} aria-hidden="true" /><strong>備註</strong><ChevronRight size={18} aria-hidden="true" /></span>
      <p>{day.notes || '新增備註'}</p>
    </button>
    {removed && !day.stops.some(item => item.id === removed.stop.id) && <div className="gesture-toast" role="status"><span>已刪除行程項目</span><button type="button" disabled={day.stops.length >= 40} onClick={() => { const stops = [...day.stops]; stops.splice(removed.index, 0, removed.stop); change({...day, stops}); setRemoved(null) }}>復原</button><button type="button" aria-label="關閉通知" onClick={() => setRemoved(null)}><X size={18} /></button></div>}
    {transferStop && days && transfer && <TransferDialog source={day.id} days={days} stop={transferStop.stop} copy={transferStop.copy} close={() => setTransferStop(null)} apply={(target, position, stop) => { transfer(stop, target, position, transferStop.copy); setTransferStop(null) }} />}
    {editingDay && <DaySettingsDialog initial={day} actions={dayActions} close={() => setEditingDay(false)} apply={next => {
      change(next)
      setEditingDay(false)
    }} />}
    {selected && <StopEditorDialog key={selected.id} initial={selected} places={places} isNew={index < 0}
      close={() => setSelected(null)} apply={applyStop}
      transfer={index >= 0 && transfer && days ? copy => { setTransferStop({stop: selected, copy}); setSelected(null) } : undefined}
      moveUp={index > 0 ? stop => moveStop(stop, -1) : undefined}
      moveDown={index >= 0 && index < day.stops.length - 1 ? stop => moveStop(stop, 1) : undefined}
      remove={index >= 0 ? () => removeStop(selected) : undefined}
      addPlace={stop => { setSelected(null); addPlace?.(stop) }}
      openPlace={stop => { applyStop(stop); if (stop.placeId) openPlace?.(stop.placeId) }} />}
  </section>
}

function DaySettingsDialog({ initial, actions, close, apply }: { initial: TripDay; actions: ReactNode; close: () => void; apply: (day: TripDay) => void }) {
  const [day, setDraft] = useState(initial)
  const { notes, additions } = splitScheduleNotes(day.notes, day.stops, 40)
  return <EditDialog title="當日設定" close={close} dirty={day !== initial}>{finish => <>
    <div className="form-grid">
      <label className="wide">當日標題<input maxLength={120} value={day.title} onChange={e => setDraft({ ...day, title: e.target.value })} /></label>
      <label className="wide">住宿<textarea maxLength={1000} value={day.lodging} onChange={e => setDraft({ ...day, lodging: e.target.value })} /></label>
      <label className="wide">備註<textarea maxLength={2000} value={day.notes} onChange={e => setDraft({ ...day, notes: e.target.value })} /></label>
      {additions.length > 0 && <div className="wide"><button className="map" type="button" onClick={() => setDraft({
        ...day,
        notes,
        stops: [...day.stops, ...additions.map(stop => ({ ...stop, id: crypto.randomUUID() }))],
      })}>將備註中的 {additions.length} 個時段轉成行程項目</button></div>}
    </div>
    <div className="trip-edit-footer"><button className="map planner-secondary" type="button" onClick={() => finish()}>取消</button>
      <button className="button" type="button" onClick={() => finish(() => apply(day))}>完成</button></div>
    {actions && <fieldset className="trip-day-management" disabled={day !== initial} onClick={event => {
      if (event.target instanceof Element && event.target.closest('button:not(:disabled)')) close()
    }}>{actions}</fieldset>}
  </>}</EditDialog>
}

function StopEditorDialog({ initial, places, isNew, close, apply, moveUp, moveDown, remove, addPlace, openPlace, transfer }: {
  initial: TripStop; places?: TripPlace[]; isNew: boolean; close: () => void; apply: (stop: TripStop) => void
  transfer?: (copy: boolean) => void; moveUp?: (stop: TripStop) => void; moveDown?: (stop: TripStop) => void; remove?: () => void
  addPlace: (stop: TripStop) => void; openPlace: (stop: TripStop) => void
}) {
  const [stop, setStop] = useState(initial)
  const category = stopCategory(stop, places?.find(place => place.id === stop.placeId))
  function edit(values: Partial<TripStop>) { setStop(previous => ({ ...previous, ...values })) }
  return <EditDialog title={isNew ? '新增行程項目' : '編輯行程項目'} close={close} dirty={stop !== initial}>{finish => <>
      <div className="form-grid">
        <label>項目名稱<input maxLength={120} value={stop.title} onChange={e => edit({ title: e.target.value })} /></label>
        <label>時間<input maxLength={60} value={stop.time} onChange={e => edit({ time: e.target.value })} /></label>
        <label>行程類別<select value={isStopCategory(stop.category) ? stop.category : ''} onChange={e => {
          const value = e.target.value
          if (isStopCategory(value)) edit({ category: value })
          else setStop(previous => { const next = { ...previous }; delete next.category; return next })
        }}>
          <option value="">自動辨識（{stopCategories[category]}）</option>
          {Object.entries(stopCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        {places && <div className="wide actions">
          <label>地點資料<select value={places.some(place => place.id === stop.placeId) ? stop.placeId : ''} onChange={e => {
            const previous = places.find(place => place.id === stop.placeId)
            const next = e.target.value
            setStop(item => next ? { ...item, placeId: next } : previous ? detachPlace(item, previous) : item)
          }}>
            <option value="">使用文字地點</option>
            {places.map(place => <option key={place.id} value={place.id}>{place.name || '未命名地點'}</option>)}
          </select></label>
          {stop.placeId && places.some(place => place.id === stop.placeId)
            ? <button type="button" className="map planner-secondary" onClick={() => finish(() => openPlace(stop))}>編輯地點資料</button>
            : <button type="button" className="map planner-secondary" onClick={() => finish(() => addPlace(stop))} disabled={places.length >= maxTripPlaces}>新增地點資料</button>}
        </div>}
        {!places?.some(place => place.id === stop.placeId) && <label className="wide">地點<input maxLength={160} value={stop.location} onChange={e => edit({ location: e.target.value })} /></label>}
        <label className="wide">項目備註<textarea maxLength={600} value={stop.note} onChange={e => edit({ note: e.target.value })} /></label>
      </div>
    {transfer && <div className="actions"><button type="button" className="map planner-secondary" onClick={() => finish(() => transfer(false))}><CalendarDays size={18} />移動日期</button><button type="button" className="map planner-secondary" onClick={() => finish(() => transfer(true))}><Copy size={18} />複製行程</button></div>}
    <div className="trip-edit-footer">
      {!isNew && <div className="actions trip-edit-order">
        <button className="icon-button" type="button" aria-label="上移項目" disabled={!moveUp} onClick={() => finish(() => moveUp?.(stop))}><ArrowUp size={20} /></button>
        <button className="icon-button" type="button" aria-label="下移項目" disabled={!moveDown} onClick={() => finish(() => moveDown?.(stop))}><ArrowDown size={20} /></button>
        <button className="icon-button trip-remove-stop" type="button" aria-label="刪除項目" onClick={() => {
          if (window.confirm('刪除這個行程項目？')) finish(remove)
        }}><Trash2 size={20} /></button>
      </div>}
      <button className="map planner-secondary" type="button" onClick={() => finish()}>取消</button>
      <button className="button" type="button" onClick={() => finish(() => apply(stop))}>完成</button>
    </div>
  </>}</EditDialog>
}

export function DayDetails({ day, index, startDate, places, openPlace, navigation, total, swipe, adjacentDays }: {
  day: TripDay; index: number; startDate: string; places: TripPlace[]; openPlace?: (id: string) => void; navigation?: ReactNode; total?: number; swipe?: (offset: number) => void; adjacentDays?: TripDay[]
}) {
  const [revealed, setRevealed] = useSwipeReveal()
  return <section className="planner-day-details">
    <DayCover day={day} index={index} startDate={startDate} places={places} total={total} swipe={swipe} adjacentDays={adjacentDays} />
    {navigation}
    {day.stops.length ? <ol className="planner-timeline">{day.stops.map(stop =>
      <TimelineStop key={stop.id} stop={stop} place={places.find(entry => entry.id === stop.placeId)} openPlace={openPlace} revealed={revealed?.id === stop.id ? revealed.side : 0} reveal={openPlace ? side => setRevealed(side ? {id: stop.id, side} : null) : undefined} />
    )}</ol> : <p>尚未安排活動。</p>}
    {day.lodging && <aside className="trip-day-extra"><h3><BedDouble size={19} aria-hidden="true" />住宿</h3><p>{day.lodging}</p></aside>}
    {day.notes && <aside className="trip-day-extra"><h3><StickyNote size={19} aria-hidden="true" />備註</h3><p>{day.notes}</p></aside>}
  </section>
}

function TimelineStop({ stop, place, openPlace, edit, revealed = 0, reveal, remove, transfer, reorder }: {
  stop: TripStop; place?: TripPlace; openPlace?: (id: string) => void; edit?: () => void; revealed?: number; reveal?: (side: number) => void; remove?: () => void; transfer?: (copy: boolean) => void; reorder?: (target: number) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const { address, mapUrl, query } = placeLocation(stop, place)
  const category = stopCategory(stop, place)
  const detailId = `trip-stop-detail-${stop.id}`
  const photoCredit = httpsLink(place?.photoCreditUrl)
  const fallbackPhoto = stopPhotoExample(stop, place)
  const row = useRef<HTMLLIElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const drag = useRef<{origin: number; target: number; start: number; frame: number; y: number; rows: HTMLElement[]} | null>(null)
  const leftWidth = edit ? actionWidth * (transfer ? 2 : 0) : (query || mapUrl ? actionWidth : 0)
  const rightWidth = edit ? actionWidth * 2 : openPlace && (address || stop.note || place || fallbackPhoto) ? actionWidth : 0
  const resting = revealed > 0 ? leftWidth : revealed < 0 ? -rightWidth : 0
  function clearDrag(cancelled: boolean) {
    const state = drag.current
    if (!state) return
    cancelAnimationFrame(state.frame); drag.current = null
    state.rows.forEach(item => { if (item !== row.current) item.style.removeProperty('translate') })
    if (row.current) { delete row.current.dataset.sorting; row.current.style.removeProperty('translate') }
    if (!cancelled && state.target !== state.origin) reorder?.(state.target)
  }
  useEffect(() => () => { if (drag.current) cancelAnimationFrame(drag.current.frame) }, [])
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
  }, hold: reorder ? ({y}) => {
    const element = row.current
    if (!element) return
    const rows = [...element.parentElement!.querySelectorAll<HTMLElement>(':scope > [data-motion-id]')]
    const origin = rows.indexOf(element)
    drag.current = {origin, target: origin, start: y, y, frame: 0, rows}
    reveal?.(0); element.dataset.sorting = 'true'
    if (typeof navigator.vibrate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(10)
    const tick = () => {
      const state = drag.current
      if (!state || !row.current) return
      const edge = 90
      const scroll = state.y < edge ? -8 : state.y > innerHeight - edge ? 8 : 0
      if (scroll) { const before = window.scrollY; window.scrollBy(0, scroll); state.start -= window.scrollY - before }
      row.current.style.translate = `0 ${state.y - state.start}px`
      state.target = Math.max(0, Math.min(rows.length - 1, rows.filter(item => item !== row.current && state.y > item.parentElement!.getBoundingClientRect().top + item.offsetTop + item.offsetHeight / 2).length))
      const height = row.current.offsetHeight + 12
      rows.forEach((item, index) => {
        if (index === state.origin) return
        const offset = index > state.origin && index <= state.target ? -height : index < state.origin && index >= state.target ? height : 0
        item.style.translate = `0 ${offset}px`
      })
      state.frame = requestAnimationFrame(tick)
    }
    tick()
  } : undefined, holdMove: (_x, y) => { if (drag.current) drag.current.y = y }, holdEnd: clearDrag })
  const mapHref = mapsLink(mapUrl) || mapsLink(query) || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
  return <li ref={row} data-swipe-row={reveal ? '' : undefined} data-swipe-open={revealed !== 0} id={edit ? `trip-stop-${stop.id}` : openPlace ? `trip-view-stop-${stop.id}` : undefined} tabIndex={edit || openPlace ? -1 : undefined} data-category={category} data-motion-id={stop.id}>
    {reveal && <div className="gesture-actions" aria-hidden={!revealed} inert={!revealed}>
      {leftWidth > 0 && <div className="gesture-actions-left" inert={revealed <= 0}>{edit ? <><button type="button" className="gesture-move" onClick={() => transfer?.(false)}><CalendarDays size={20} />移動</button><button type="button" className="gesture-copy" onClick={() => transfer?.(true)}><Copy size={20} />複製</button></> : <a href={mapHref} className="gesture-map" target="_blank" rel="noreferrer" onClick={() => reveal(0)}><MapPin size={20} />地圖</a>}</div>}
      {rightWidth > 0 && <div className="gesture-actions-right" inert={revealed >= 0}>{edit ? <><button type="button" className="gesture-edit" onClick={() => { reveal?.(0); edit() }}><Pencil size={20} />編輯</button><button type="button" className="gesture-delete" onClick={remove}><Trash2 size={20} />刪除</button></> : <button type="button" className="gesture-map" onClick={() => { reveal(0); setExpanded(true) }}><Info size={20} />介紹</button>}</div>}
    </div>}
    <div ref={surface} className="planner-stop-content" style={reveal ? {'--gesture-rest': `${resting}px`} as CSSProperties : undefined} {...(reveal ? gesture : {})}>
      <div className="trip-stop-summary">
        <span data-sort-handle={reorder ? "" : undefined} className="stop-category-icon timeline-marker" title={reorder ? `${stopCategories[category]} · 長按拖曳排序` : stopCategories[category]}>
          <span className="sr-only">{stopCategories[category]}{reorder && "，長按圖示拖曳排序"}</span><CategoryIcon category={category} title={stop.title} size={24} />
        </span>
        <div className="trip-stop-copy">
          <span className="planner-stop-time">{stop.time || '未定'}</span>
          <strong className="trip-stop-title">{stop.title || '未命名項目'}</strong>
        </div>
        <StopThumbnail stop={stop} place={place} />
        {edit && <div className="actions trip-stop-actions"><button className="map" type="button" aria-haspopup="dialog" aria-label={`編輯行程項目：${stop.title || '未命名項目'}`} onClick={() => { reveal?.(0); edit() }}><Pencil size={18} aria-hidden="true" /></button></div>}
        {openPlace && <div className="actions trip-stop-actions">
          <button className="map" type="button" aria-expanded={expanded} aria-controls={detailId}
            aria-label={`查看詳細資料：${stop.title}`} title="詳細資料" onClick={() => { reveal?.(0); setExpanded(value => !value) }}>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>}
      </div>
      <div className="trip-stop-disclosure" data-expanded={!edit && (!openPlace || expanded)} aria-hidden={!!edit || (!!openPlace && !expanded)} inert={!!edit || (!!openPlace && !expanded)}>
      <div className="trip-stop-disclosure-inner"><div className="trip-stop-detail" id={openPlace ? detailId : undefined}>
        {(query || mapUrl) && <MapLink query={query} url={mapUrl} />}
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
  return <EditDialog title={copy ? '複製行程' : '移動行程'} close={close}>{finish => <>
    <div className="form-grid"><label>目標日期<select value={target} onChange={event => { setTarget(event.target.value); setPosition(eligible.find(item => item.id === event.target.value)?.stops.length ?? 0) }}>
      {eligible.map(item => <option key={item.id} value={item.id}>Day {days.indexOf(item) + 1} · {item.title}</option>)}
    </select></label><label>插入位置<select value={position} onChange={event => setPosition(Number(event.target.value))}>
      {day?.stops.map((item, index) => <option key={item.id} value={index}>在 {item.title} 前</option>)}<option value={day?.stops.length ?? 0}>最後一項</option>
    </select></label>{copy && <label>時間<input value={time} maxLength={60} onChange={event => setTime(event.target.value)} /></label>}</div>
    {!day && <p>沒有可新增行程的日期。</p>}
    <div className="trip-edit-footer"><button className="map planner-secondary" type="button" onClick={() => finish()}>取消</button><button className="button" type="button" disabled={!day} onClick={() => finish(() => apply(target, position, {...stop, time}))}>確認{copy ? '複製' : '移動'}</button></div>
  </>}</EditDialog>
}

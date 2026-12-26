import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, CalendarDays, ChevronRight, Image, MapPin, Plus, Sparkles, Trash2, X, Search, LayoutGrid, Map, Landmark, Utensils, BedDouble, Ellipsis } from 'lucide-react'
import { aiImportEnabled, researchPlace } from '../../services/aiImport'
import { useSheetGesture } from '../../shared/gestures'
import { closeDialog } from '../../shared/motion'
import { MapLink } from '../../shared/components'
import TripGuideResearch from './TripGuideResearch'
import './tripGuide.css'
import { guideStatuses, httpsLink, mapsLink, maxTripPlaces, placeCategories, type TripDay, type TripPlace } from '../trips/trips'

export function PlacePhoto({ place }: { place: TripPlace }) {
  const src = httpsLink(place.imageUrl)
  return src ? <Photo key={src} src={src} place={place} /> : null
}

const guidePhotoExamples: [RegExp, string, string][] = [
  [/^(?:河[內内]|hanoi|hà nội)$/iu, 'old-quarter', '河內老城區'],
  [/^(?:[寧宁]平|ninh bình|ninh binh)$/iu, 'trang-an', '寧平長安名勝群'],
  [/^(?:下[龍龙][灣湾]|(?:ha long|hạ long) bay|vịnh hạ long)$/iu, 'ha-long', '下龍灣'],
  [/^(?:漫遊)?(?:三十六古街|河內老城區|hanoi old quarter)$/iu, 'old-quarter', '河內老城區'],
  [/^還劍湖(?:、玉山祠)?$/u, 'hoan-kiem', '還劍湖'],
  [/^河內火車街(?:\s+Trần Phú)?$/iu, 'train-street', '河內火車街'],
  [/^長安名勝群(?:\s+Tràng An)?$/iu, 'trang-an', '長安名勝群'],
  [/^舞洞(?:\s+Hang Múa)?$/iu, 'hang-mua', '舞洞'],
  [/^八場陶瓷村(?:\s+Bát Tràng)?$/iu, 'bat-trang', '八場陶瓷村'],
  [/^西湖(?:\s+Hồ Tây)?(?:、鎮國寺(?:\s+Trấn Quốc)?)?$/iu, 'west-lake', '河內西湖'],
]

export function guidePhotoExample(name: string) {
  const example = guidePhotoExamples.find(([pattern]) => pattern.test(name.trim()))
  if (!example) return null
  const [, slug, subject] = example
  return { src: `${import.meta.env.BASE_URL}images/${slug}.webp`, subject }
}

function GuideCardPhoto({ place }: { place: TripPlace }) {
  const [failed,setFailed] = useState('')
  if (httpsLink(place.imageUrl)) return <PlacePhoto place={place} />
  const example = place.category !== 'restaurant' && guidePhotoExample(place.name)
  if (!example || failed===example.src) return <div className="trip-guide-photo-placeholder" aria-hidden="true"><Image size={23} /></div>
  const { src, subject } = example
  return <figure className="trip-place-photo">
    <img src={src} alt={subject} loading="lazy" decoding="async" onError={()=>setFailed(src)} />
    <figcaption>{subject} · <a href={`${import.meta.env.BASE_URL}image-credits.html`} target="_blank" rel="noreferrer">攝影來源與授權</a></figcaption>
  </figure>
}

function Photo({ src, place }: { src: string; place: TripPlace }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <span className="trip-place-photo-missing"><Image size={23} aria-hidden="true" />照片無法載入</span>
  return <figure className="trip-place-photo">
    <img src={src} alt={place.name || '地點照片'} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      onError={() => setFailed(true)} />
    {place.photoSource && <figcaption>{httpsLink(place.photoCreditUrl)
      ? <a href={httpsLink(place.photoCreditUrl)} target="_blank" rel="noreferrer">{place.photoSource}</a>
      : place.photoSource}</figcaption>}
  </figure>
}

export function PlacesPanel({ places, selected, select, days, showStop, editing, destination = '', editRequest = 0, focusRequest = 0 }: {
  places: TripPlace[]; editRequest?: number; focusRequest?: number; selected: string; select: (id: string) => void; destination?: string
  days: TripDay[]; showStop: (dayId: string, stopId?: string) => void
  editing?: { add: () => void; change: (place: TripPlace) => void; remove: (place: TripPlace) => void; count: (id: string) => number
    draft?: TripPlace; draftError?: string; changeDraft: (place: TripPlace) => void; cancelDraft: () => void; saveDraft: () => void
    linkPlace: (placeId: string, dayId: string, stopId: string) => void
    applyGuide: (days: TripDay[], places: TripPlace[], inputKey: string) => boolean; addRecommendation: (place: TripPlace, dayId: string) => void }
}) {
  const draft = editing?.draft
  const place = draft ?? places.find(entry => entry.id === selected)
  const changePlace = draft ? editing?.changeDraft : editing?.change
  const [editorOpen, setEditorOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<GuideFilter>('all')
  useEffect(()=>{
    if(!focusRequest)return
    setFilter('all');setQuery('')
    const frame=requestAnimationFrame(()=>{
      const card=document.getElementById(`trip-guide-place-${selected}`)
      card?.focus({preventScroll:true});card?.scrollIntoView({block:'nearest'})
    })
    return ()=>cancelAnimationFrame(frame)
  },[focusRequest])
  useEffect(()=>{
    if(!editRequest)return
    setEditorOpen(true)
    const frame=requestAnimationFrame(()=>document.getElementById('guide-place-editor')?.scrollIntoView({block:'start'}))
    return ()=>cancelAnimationFrame(frame)
  },[editRequest])
  const addButton = editing && <button type="button" className="button" onClick={editing.add} disabled={!!draft || places.length >= maxTripPlaces}><Plus size={18} />新增地點</button>
  const heading = <h2 id="trip-guide-heading">旅程資料</h2>
  return <section className="panel trip-places" aria-labelledby="trip-guide-heading">
    {editing ? <TripGuideResearch heading={heading} addButton={addButton} days={days} places={places} destination={destination} apply={editing.applyGuide} /> : <div className="trip-places-heading">{heading}</div>}
    <label className="guide-search"><Search size={20} aria-hidden="true"/><input type="search" aria-label="搜尋地點" placeholder="搜尋地點、地區或地址" value={query} onChange={event=>setQuery(event.target.value)}/>{query && <button type="button" aria-label="清除搜尋" onClick={()=>setQuery('')}><X size={18}/></button>}</label>
    <div className="guide-filters" role="group" aria-label="地點分類">{guideFilters.map(({key,label,icon:Icon})=><button key={key} type="button" aria-pressed={filter===key} onClick={()=>setFilter(key)}><Icon size={17} aria-hidden="true"/>{label}</button>)}</div>
    {!places.length && <div><p>{editing ? '新增景點或餐廳，或從每日行程連結已有的項目。' : '這趟旅程還沒有景點或餐廳介紹。'}</p>
      {editing && !draft && <button type="button" className="map" onClick={editing.add}>新增第一個地點</button>}
    </div>}
    {places.length > 0 && <GuideSections places={places} filter={filter} query={query} days={days} showStop={showStop}
      editPlace={editing ? id => {
        select(id)
        setEditorOpen(true)
        window.requestAnimationFrame(() => document.getElementById('guide-place-editor')?.scrollIntoView({ block: 'start' }))
      } : undefined} addRecommendation={editing?.addRecommendation} linkPlace={editing?.linkPlace} />}
    {editing && changePlace && place && (draft || editorOpen) && <div id="guide-place-editor" className="trip-place-detail">
      <div className="guide-editor-header"><h3>{draft ? '新增地點' : '編輯地點'}</h3><button type="button" className="icon-button" aria-label={draft ? '取消新增地點' : '收合編輯地點'} onClick={draft ? editing.cancelDraft : () => setEditorOpen(false)}><X size={20}/></button></div>
      <PlacePhoto place={place} />
      {draft && editing.draftError && <p role="alert">{editing.draftError}</p>}
      <div className="form-grid">
        <label>地點名稱<input required maxLength={120} value={place.name} onChange={e => changePlace({ ...place, name: e.target.value })} /></label>
        <label>類別<select value={place.category} onChange={e => changePlace({ ...place, category: e.target.value as TripPlace['category'] })}>
          {Object.entries(placeCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        {aiImportEnabled && <PlaceResearch key={place.id} place={place} change={changePlace} />}
        <label className="wide">簡短介紹<textarea maxLength={1200} value={place.description ?? ''}
          onChange={e => changePlace({ ...place, description: e.target.value })} /></label>
        <label className="wide">相關網址<input type="url" maxLength={2048} value={place.websiteUrl ?? ''}
          onChange={e => changePlace({ ...place, websiteUrl: e.target.value })} /></label>
        <label className="wide">地址<input maxLength={160} value={place.address} onChange={e => changePlace({ ...place, address: e.target.value })} /></label>
        <label className="wide">Google Maps 連結<input type="url" maxLength={2048} value={place.mapUrl} onChange={e => changePlace({ ...place, mapUrl: e.target.value })} /></label>
        <label className="wide">圖片網址<input type="url" maxLength={2048} value={place.imageUrl} onChange={e => changePlace({ ...place, imageUrl: e.target.value, guidePhotoStatus: e.target.value.trim() ? 'confirmed' : 'pending', photoCreditUrl: '', photoSource: place.photoCreditUrl ? '' : place.photoSource })} /></label>
        <label className="wide">照片來源<input maxLength={160} value={place.photoSource} onChange={e => changePlace({ ...place, photoSource: e.target.value })} /></label>
        <div className="wide actions">
          {(place.name.trim() || mapsLink(place.mapUrl)) && <MapLink query={[place.name, place.address].filter(Boolean).join(' ')} url={place.mapUrl} />}
          {draft ? <><button type="button" className="map" onClick={editing.cancelDraft}>取消</button>
            <button type="button" className="button" disabled={!place.name.trim()} onClick={editing.saveDraft}>儲存地點</button></>
            : <button type="button" className="map planner-card-delete" onClick={() => editing.remove(place)}><Trash2 size={16} />刪除地點</button>}
          {editing.count(place.id) > 0 && <span>{editing.count(place.id)} 個行程項目使用此地點</span>}
        </div>
      </div>
    </div>}
  </section>
}

const guideFilters = [
  {key:'all',label:'全部',icon:LayoutGrid},
  {key:'region',label:'地區',icon:Map},
  {key:'attraction',label:'景點',icon:Landmark},
  {key:'restaurant',label:'美食',icon:Utensils},
  {key:'lodging',label:'住宿',icon:BedDouble},
  {key:'other',label:'其他',icon:Ellipsis},
] as const
type GuideFilter = typeof guideFilters[number]['key']
function guideGroup(place: TripPlace): Exclude<GuideFilter,'all'> {
  return place.guideKind === 'region' ? 'region' : place.category
}
function searchable(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase().trim()
}

interface GuideActions {
  days: TripDay[]
  showStop: (dayId: string, stopId?: string) => void
  editPlace?: (id: string) => void
  addRecommendation?: (place: TripPlace, dayId: string) => void
  linkPlace?: (placeId: string, dayId: string, stopId: string) => void
}

function GuideSections({ places, filter, query, ...actions }: GuideActions & { places: TripPlace[]; filter: GuideFilter; query: string }) {
  const terms = searchable(query).split(/\s+/).filter(Boolean)
  const visible = places.filter(place => {
    if (place.guidePendingSuggestion && place.guideStatus === 'confirmed') return false
    if (filter !== 'all' && guideGroup(place) !== filter) return false
    const text = searchable([place.name,place.address,place.guideArea,place.description].filter(Boolean).join(' '))
    return terms.every(term=>text.includes(term))
  })
  if (!visible.length) return <p className="guide-empty" role="status">找不到符合的地點。</p>
  return <>{guideFilters.filter(item=>item.key!=='all').map(({key,label,icon:Icon})=>{
    const group=visible.filter(place=>guideGroup(place)===key)
    return group.length ? <section key={key} className="trip-guide-section"><h3><Icon size={19} aria-hidden="true"/>{label} <span>{group.length}</span></h3>
      <div className="trip-guide-grid">{group.map(place=><GuideCard key={place.id} place={place} {...actions}/>)}</div>
    </section> : null
  })}</>
}

function GuideCard({ place, ...actions }: GuideActions & { place: TripPlace }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const photoOrigin = useRef<DOMRect | null>(null)
  const category = place.guideKind === 'region' ? '旅遊地區'
    : place.guideKind === 'recommendation' ? (place.guidePendingSuggestion ? '待選店家' : '附近推薦')
      : placeCategories[place.category]
  return <article id={`trip-guide-place-${place.id}`} className="trip-guide-card" tabIndex={-1}>
    <GuideCardPhoto place={place} />
    <div className="trip-guide-copy">
      {place.guideKind === 'recommendation' && <span className="guide-card-recommendation">{category}</span>}
      <h3>{place.name || '未命名地點'}</h3>

    </div>
    <button ref={trigger} type="button" className="trip-guide-open" aria-haspopup="dialog"
      aria-label={`查看詳細資料：${place.name || '未命名地點'}`} onClick={() => { photoOrigin.current = trigger.current?.closest('.trip-guide-card')?.querySelector('img')?.getBoundingClientRect() ?? null; setOpen(true) }}>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
    {open && <GuideDetails photoOrigin={photoOrigin.current} place={place} category={category} {...actions} onClose={() => {
      setOpen(false)
      trigger.current?.focus({ preventScroll: true })
    }} />}
  </article>
}

function GuideDetails({ place, category, days, showStop, editPlace, addRecommendation, linkPlace, onClose, photoOrigin }: GuideActions & {
  place: TripPlace; category: string; onClose: () => void; photoOrigin: DOMRect | null
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [linkTarget, setLinkTarget] = useState('')
  const linkOptions = days.flatMap((day, index) => day.stops.filter(stop => !stop.placeId)
    .map(stop => ({ dayId: day.id, stopId: stop.id, name: `Day ${index + 1} · ${stop.title}` })))
  function photoMotion(element: HTMLDialogElement, exiting: boolean) {
    const image = element.querySelector<HTMLImageElement>('.trip-guide-dialog-body img')
    if (!image || !photoOrigin?.width || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const previous = image.getAnimations().find(animation => animation.id === 'guide-photo')
    const from = getComputedStyle(image).transform
    previous?.cancel()
    const bounds = image.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const destination = `translate(${photoOrigin.left - bounds.left}px, ${photoOrigin.top - bounds.top}px) scale(${photoOrigin.width / bounds.width}, ${photoOrigin.height / bounds.height})`
    const style = getComputedStyle(element)
    const animation = image.animate([
      {transformOrigin: 'top left', transform: exiting ? from : destination},
      {transformOrigin: 'top left', transform: exiting ? destination : 'none'},
    ], {duration: parseFloat(style.getPropertyValue(exiting ? '--motion-standard' : '--motion-modal')), easing: style.getPropertyValue('--ease-out').trim(), fill: exiting ? 'forwards' : 'none'})
    animation.id = 'guide-photo'
  }
  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    photoMotion(element, false)
    return () => { if (element.open) element.close() }
  // The origin belongs to the opening gesture and remains fixed until dismissal.

  }, [photoOrigin])

  function go(action?: () => void) {
    const element = dialog.current
    if (!element || element.dataset.closing === 'true') return
    photoMotion(element, true)
    closeDialog(element, action)
  }
  const sheet = useSheetGesture(dialog, () => go())
  const website = httpsLink(place.websiteUrl)
  const researchSource = httpsLink(place.researchSourceUrl)
  const recommendation = place.guideKind === 'recommendation'
  const linkedStops = days.flatMap((day, index) => day.stops.filter(stop => stop.placeId === place.id)
    .map(stop => ({ day, index, stop })))
  const eligible = days.filter(day => day.stops.length < 40 && !day.stops.some(stop => stop.placeId === place.id))
  const [preferredDay, setPreferredDay] = useState(place.guideDayIds?.[0] ?? '')
  const target = eligible.find(day => day.id === preferredDay) ?? eligible[0]
  const regionDays = (place.guideKind === 'region' || (!linkedStops.length && !recommendation)) ? days.filter(day => place.guideDayIds?.includes(day.id)) : []
  const areaStops = place.guideKind === 'region' ? regionDays.flatMap(day =>
    day.stops.filter(stop => stop.placeId && stop.placeId !== place.id).map(stop => ({ day, stop }))) : []
  return <dialog ref={dialog} className="trip-guide-dialog motion-dialog" onCancel={event => { event.preventDefault(); go() }} aria-labelledby={`trip-guide-title-${place.id}`}
    onClose={() => { if (!dialog.current?.open) onClose() }}>
    <div className="trip-guide-dialog-header gesture-sheet-handle" {...sheet}>
      <div>
        <span className="trip-guide-category">{category}</span>
        <h2 id={`trip-guide-title-${place.id}`}>{place.name}</h2>
      </div>
      <button type="button" className="icon-button" aria-label="關閉詳細資料" autoFocus onClick={() => go()}>
        <X size={22} aria-hidden="true" />
      </button>
    </div>
    <div className="trip-guide-dialog-body">
      <GuideCardPhoto place={place} />
      <section className="trip-guide-overview" aria-label="地點介紹">
      {editPlace && place.guideStatus && guideStatuses[place.guideStatus] && <p className="trip-guide-status">{guideStatuses[place.guideStatus]}</p>}
      {editPlace && !place.imageUrl && place.guidePhotoStatus === 'missing' && <p className="trip-guide-status">未找到可用照片</p>}
      {editPlace && !place.imageUrl && place.guidePhotoStatus === 'failed' && <p className="trip-guide-status">照片搜尋失敗，可以重試</p>}
      {recommendation && place.guideTarget && !place.guidePendingSuggestion && <p>推薦給想體驗「{place.guideTarget}」的旅伴。</p>}
      {place.description ? <p className="trip-guide-description">{place.description}</p> : <p>這個地點還沒有介紹。</p>}
      {place.address && <p><strong>地址</strong> {place.address}</p>}
      <div className="actions">
        {!place.guidePendingSuggestion && <MapLink query={[place.name, place.address || place.guideArea].filter(Boolean).join(' ')} url={place.mapUrl} />}
        {!httpsLink(place.imageUrl) && mapsLink(place.mapUrl) && <a className="map" href={mapsLink(place.mapUrl)} target="_blank" rel="noreferrer"><MapPin size={15} />看地圖照片</a>}
        {researchSource && researchSource !== website && <a className="map" href={researchSource} target="_blank" rel="noreferrer">介紹來源 ↗</a>}
        {website && <a className="map" href={website} target="_blank" rel="noreferrer">相關網站 <ArrowUpRight size={15} /></a>}
        {editPlace && <button type="button" className="map planner-secondary" onClick={() => go(() => editPlace(place.id))}>編輯地點</button>}
      </div>
      {linkPlace && !place.guidePendingSuggestion && linkOptions.length > 0 && <div className="actions trip-guide-schedule">
        <label>連結到行程 <select value={linkTarget} onChange={event => setLinkTarget(event.target.value)}>
          <option value="">選擇日期與項目</option>
          {linkOptions.map(({dayId, stopId, name}) => <option key={stopId} value={`${dayId}/${stopId}`}>{name}</option>)}
        </select></label>
        <button type="button" className="map" disabled={!linkTarget} onClick={() => {
          const target = linkOptions.find(item => `${item.dayId}/${item.stopId}` === linkTarget)
          if (target) go(() => linkPlace(place.id, target.dayId, target.stopId))
        }}>連結</button>
      </div>}
      </section>
      {(regionDays.length > 0 || linkedStops.length > 0) && <section className="trip-guide-visit">
        <h3><CalendarDays size={19} aria-hidden="true" /> 旅程安排</h3>
        {areaStops.length > 0 && <ul className="trip-guide-visit-list">{areaStops.map(({ day, stop }) =>
          <li key={stop.id}>
            <button type="button" onClick={() => go(() => showStop(day.id, stop.id))}>
              <span>{stop.title}</span>
              <span>Day {days.indexOf(day) + 1}{stop.time && ` · ${stop.time}`} <ChevronRight size={16} aria-hidden="true" /></span>
            </button>
          </li>)}</ul>}
      <div className="actions trip-guide-schedule">
        {regionDays.map(day => <button key={day.id} className="map planner-secondary" type="button" onClick={() => go(() => showStop(day.id))}>
          Day {days.indexOf(day) + 1} 行程
        </button>)}
        {linkedStops.map(({ day, index, stop }) =>
          <button key={stop.id} className="map planner-secondary" type="button" onClick={() => go(() => showStop(day.id, stop.id))}
            aria-label={`前往 Day ${index + 1} ${stop.time} ${stop.title}`}>
            Day {index + 1}{stop.time && ` · ${stop.time}`} · {stop.title}
          </button>)}
      </div>
      </section>}
      {recommendation && !place.guidePendingSuggestion && addRecommendation && target && !linkedStops.length && <div className="actions trip-guide-schedule">
        <label>排入日期 <select value={target.id} onChange={event => setPreferredDay(event.target.value)}>
          {eligible.map(day => <option key={day.id} value={day.id}>Day {days.indexOf(day) + 1}{day.title ? ` · ${day.title}` : ''}</option>)}
        </select></label>
        <button type="button" className="button" onClick={() => go(() => addRecommendation(place, target.id))}>加入行程</button>
      </div>}
    </div>
  </dialog>
}

const researchErrors: Record<string, string> = {
  NO_PLACE_SOURCE: '維基百科找不到能確認是同一個地點的資料，你可以手動補上。',
  SEARCH_UNAVAILABLE: '維基百科搜尋暫時無法使用，請稍後再試。',
  SITE_RATE_LIMITED: '已達網站每分鐘使用上限，請稍後再試。',
  PROVIDER_RATE_LIMITED: 'Groq 目前達到用量上限，請稍後再試。',
  LOGIN_REQUIRED: '請重新登入 Google 後再試。',
}

function PlaceResearch({ place, change }: { place: TripPlace; change: (place: TripPlace) => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [source, setSource] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [place])

  async function fill() {
    if (request.current || !place.name.trim()) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setMessage('')
    setSource('')
    try {
      const findPhoto = !place.imageUrl.trim()
      const result = await researchPlace(place.name.trim(), place.address.trim(), findPhoto, controller.signal)
      if (controller.signal.aborted) return
      const sourceUrl = httpsLink(result.websiteUrl)
      if (!sourceUrl || typeof result.description !== 'string' || !result.description.trim()) throw new Error('INCOMPLETE_RESULT')
      const imageUrl = httpsLink(result.imageUrl)
      const photoCreditUrl = httpsLink(result.photoCreditUrl)
      const photo = findPhoto && imageUrl && photoCreditUrl && result.photoSource
        ? { imageUrl, photoCreditUrl, photoSource: result.photoSource } : {}
      change({ ...place, ...photo, description: place.description?.trim() ? place.description : result.description,
        websiteUrl: place.websiteUrl?.trim() ? place.websiteUrl : sourceUrl,
        researchSourceUrl: place.description?.trim() ? place.researchSourceUrl ?? '' : sourceUrl })
      setSource(sourceUrl)
      setMessage(findPhoto && !photo.imageUrl
        ? '已搜尋介紹與網址。這次沒有找到可使用的照片。請確認資料後儲存。'
        : '已補上空白欄位。確認來源後，按「儲存旅程」。')
    } catch (error) {
      setMessage(controller.signal.aborted ? '地點資料已更新，請重新搜尋。'
        : researchErrors[error instanceof Error ? error.message : ''] ?? 'AI 暫時無法補資料，請稍後再試。')
    } finally {
      request.current = null
      setBusy(false)
    }
  }

  const filled = Boolean(place.description?.trim() && place.websiteUrl?.trim() && place.imageUrl.trim())
  return <div className="wide">
    <button type="button" className="map planner-secondary" disabled={busy || !place.name.trim() || filled} onClick={() => void fill()}>
      <Sparkles size={16} />{busy ? '正在搜尋…' : 'AI 搜尋並補資料'}
    </button>
    {message && <p role="status">{message} {source && <a className="map" href={source} target="_blank" rel="noreferrer">查看維基百科來源 ↗</a>}</p>}
    {!message && <p>{filled ? '介紹、網址和照片已填寫。' : '查找維基百科資料，補上空白的介紹、網址和可使用的照片。'}</p>}
  </div>
}

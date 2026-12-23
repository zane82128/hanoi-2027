import TripSharedView from '../features/trips/TripSharedView'
import TripEditLinkLanding from '../features/trips/TripEditLinkLanding'
import { InvitePage } from '../features/trips/TripMembers'
import { transitionView } from '../shared/motion'
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowRight, CalendarDays, ChevronDown, Compass, Hotel, Menu, Pencil, Plane, Users, X } from 'lucide-react'
import { areas, attractions, checklist, days, flights, foodCategories, guide, lodging, pending, restaurants, trip } from '../data/trip'
import { Filters, Heading, MapLink, Photo } from '../shared/components'
import { useStored } from '../shared/storage'
import Budget from '../features/budget/Budget'
import ItineraryEditor from '../features/hanoi/ItineraryEditor'
import Planner from '../features/trips/Planner'
import { sharedEnabled, signInEditor, signOutEditor, subscribeEditor, subscribeSharedDay, type Editor, type SharedDay } from '../services/sharedItinerary'

const links = [
  ['itinerary', '每日行程'], ['trip-info', '旅遊資料'], ['trip-tools', '行前工具'],
]
const infoSections = ['flights', 'stay', 'explore', 'food', 'guide']
const toolSections = ['budget', 'checklist']
const dayMs = 86_400_000
const vietnamDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' })

function Countdown() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const difference = Date.parse(trip.start) - now
  if (now >= Date.parse(trip.end)) return <div className="countdown"><span>旅程已完成</span></div>
  if (difference <= 0) {
    const parts = vietnamDate.formatToParts(now)
    const datePart = (type: string) => parts.find(part => part.type === type)?.value
    const today = Date.parse(`${datePart('year')}-${datePart('month')}-${datePart('day')}`)
    const day = Math.max(1, Math.min(trip.days, 1 + (today - Date.parse(trip.firstVietnamDay)) / dayMs))
    return <div className="countdown"><span>旅程進行中 · Day {day} / {trip.days}</span></div>
  }
  const seconds = Math.floor(difference / 1000)
  const values = [[Math.floor(seconds / 86400), '天'], [Math.floor(seconds / 3600) % 24, '時'], [Math.floor(seconds / 60) % 60, '分'], [seconds % 60, '秒']] as const
  return <div className="countdown"><span>距離出發</span><div>{values.map(([amount, unit]) => <span key={unit}><strong>{String(amount).padStart(2, '0')}</strong> {unit}</span>)}</div></div>
}

function Itinerary() {
  const [dayIndex, setDayIndex] = useState(0)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [notice, setNotice] = useState('')
  const [record, setRecord] = useState<(SharedDay & { index: number }) | null>(null)
  const [editing, setEditing] = useState<{ day: (typeof days)[number]; revision: number } | null>(null)
  const [syncError, setSyncError] = useState(false)
  useEffect(() => sharedEnabled ? subscribeEditor(setEditor, () => setAuthError('無法確認 Google 帳號的編輯權限。')) : undefined, [])
  useEffect(() => {
    if (!sharedEnabled) return
    return subscribeSharedDay(dayIndex + 1, latest => {
      setRecord(previous => previous?.index === dayIndex && previous.revision > latest.revision ? previous : { ...latest, index: dayIndex })
      setSyncError(false)
    }, () => setSyncError(true))
  }, [dayIndex])
  const current = record?.index === dayIndex ? record : null
  const day = { ...days[dayIndex], ...current?.content }
  const dayFile = `day-${String(dayIndex + 1).padStart(2, '0')}.json`
  const date = new Date(Date.UTC(2027, 0, dayIndex + 2))
  const weekday = new Intl.DateTimeFormat('zh-TW', { weekday: 'short', timeZone: 'UTC' }).format(date)
  const photo = attractions.find(item => item.id === day.image)
  function selectDay(index: number) {
    setDayIndex(index)
    setNotice('')
    if (window.matchMedia('(max-width: 39.999rem)').matches) {
      window.requestAnimationFrame(() => document.getElementById('active-day')?.scrollIntoView({ block: 'start' }))
    }
  }
  return <section className="section shell" id="itinerary">
    <Heading en="The Itinerary" title="每日行程">{sharedEnabled ? '登入後即可編輯。儲存會更新大家共用的行程。' : '行程存放在 GitHub。修改提交後，網站會自動更新。'}</Heading>
    {sharedEnabled && <div className="itinerary-account">
      {editor && <span>{editor.email}{!editor.allowed && ' · 僅供查看'}</span>}
      <button className="map" type="button" onClick={async () => {
        setAuthBusy(true)
        setAuthError('')
        try {
          if (editor) await signOutEditor()
          else await signInEditor()
        } catch {
          setAuthError('Google 登入或登出未完成，請再試一次。')
        } finally {
          setAuthBusy(false)
        }
      }} disabled={!!editing || authBusy}>{editor ? '登出' : '使用 Google 登入'}</button>
      {!editor && <span>登入即可編輯</span>}
      {authError && <p role="alert">{authError}</p>}
    </div>}
    {notice && <p role="status">{notice}</p>}
    {sharedEnabled && syncError && <p role="status">暫時無法讀取最新行程。</p>}
    <div className="days" role="group" aria-label="切換行程日期">
      {days.map((item, index) => <button aria-pressed={dayIndex === index} type="button" key={item.title} disabled={!!editing} onClick={() => selectDay(index)}>
        <span>DAY {String(index + 1).padStart(2, '0')}</span><strong>01/{String(index + 2).padStart(2, '0')}</strong>
      </button>)}
    </div>
    {editing ? <ItineraryEditor day={editing.day} dayNumber={dayIndex + 1} revision={editing.revision} latestRevision={current?.revision ?? editing.revision} onSaved={saved => {
      setRecord(previous => previous?.index === dayIndex && previous.revision > saved.revision ? previous : { ...saved, index: dayIndex })
      setEditing(null)
      setNotice('共用行程已儲存。')
    }} onClose={() => setEditing(null)} /> :
    <div className="day-panel" id="active-day" key={day.title}>
      <div className="day-cover">{photo ? <Photo key={photo.id} id={photo.id} alt={photo.name} /> : <div className="departure-cover"><Plane size={52} strokeWidth={1} /><span>HAN → TPE</span></div>}</div>
      <div className="day-intro"><p className="eyebrow">DAY {String(dayIndex + 1).padStart(2, '0')} · 01/{String(dayIndex + 2).padStart(2, '0')} · {weekday}</p><h3>{day.destination}</h3><div className="english">{day.title}</div><p>{day.summary}</p><div className="group"><Users size={17} /> {day.group}</div>
        {sharedEnabled ? editor?.allowed && <button className="map" type="button" disabled={!current || syncError} onClick={() => {
          if (current) { setNotice(''); setEditing({ day, revision: current.revision }) }
        }}><Pencil size={16} /> 編輯本日行程</button>
          : <a className="map" href={`https://github.com/zane82128/hanoi-2027/edit/main/src/data/itinerary/${dayFile}`} target="_blank" rel="noreferrer"><Pencil size={16} /> 在 GitHub 編輯本日行程</a>}
      </div>
      <section className="day-lodging" aria-label="本日住宿"><h4><Hotel size={18} /> 本日住宿</h4><p>{day.lodging?.trim() || '尚未填寫住宿'}</p></section>
      <ol className="timeline">{day.stops.map((stop, index) => {
        const place = attractions.find(item => item.id === stop.place)
        return <li key={index}><span className="time">{stop.time || pending}</span><div><strong>{stop.title}</strong>{(stop.note || place) && <p>{stop.note || place?.description}</p>}{place && <MapLink query={place.en} />}</div></li>
      })}</ol>
      <aside className="day-note"><strong>預訂狀態 · {day.reservation ?? pending}</strong><p>{day.notes}</p></aside>
    </div>}
  </section>
}

function FlightsAndStay() {
  return <>
    <section className="section shell" id="flights">
      <Heading en="Flights" title="航班資訊">起飛、抵達及集合時間皆為所在地當地時間。</Heading>
      <div className="flight-grid">{flights.map(flight => <article className="ticket" key={flight.number}>
        <div className="ticket-top"><span>{flight.label}</span><strong>{flight.airline} · {flight.number}</strong></div>
        <div className="airports"><div><strong>{flight.from}</strong><span>{flight.origin}</span><b>{flight.departure}</b></div><div className="airplane"><Plane size={24} /><small>{flight.duration}</small></div><div><strong>{flight.to}</strong><span>{flight.destination}</span><b>{flight.arrival}</b></div></div>
        <dl className="facts"><div><dt>出發航廈</dt><dd>{flight.terminal}</dd></div><div><dt>抵達航廈</dt><dd>{flight.arrivalTerminal ?? pending}</dd></div><div><dt>機場集合</dt><dd>{flight.meeting}</dd></div><div><dt>機場交通</dt><dd>{flight.transport}</dd></div></dl>
        <div className="actions"><MapLink query={flight.origin} /><MapLink query={flight.destination} /></div>
      </article>)}</div>
      <p className="note">1/5 晚間提前返程航班 · {pending}</p>
    </section>
    <section className="section shell" id="stay">
      <Heading en="Accommodation" title="住宿資訊" />
      <article className="stay panel">
        {lodging.image ? <Photo id={lodging.image} alt={lodging.name ?? '飯店'} /> : <div className="stay-illustration"><Hotel size={48} strokeWidth={1} /><span>飯店照片待補</span></div>}
        <div className="stay-content"><p className="eyebrow">{lodging.name ? 'Accommodation' : '待確認 · Pending'}</p><h3>{lodging.name ?? '飯店待確認'}</h3>
          <dl className="facts"><div><dt>住宿日期</dt><dd>{lodging.dates}</dd></div><div><dt>地址</dt><dd>{lodging.address ?? pending}</dd></div><div><dt>入住 / 退房</dt><dd>{lodging.checkIn ?? pending} / {lodging.checkOut ?? pending}</dd></div><div><dt>房型</dt><dd>{lodging.room ?? pending}</dd></div></dl>
          {lodging.address && <MapLink query={lodging.address} />}<p>{lodging.notes}</p>
        </div>
      </article>
    </section>
  </>
}

function Explore() {
  const [area, setArea] = useState('全部')
  return <section className="section shell" id="explore">
    <Heading en="Explore" title="沿途景點">建議停留時間可依當日節奏調整。</Heading>
    <Filters values={['全部', ...areas]} active={area} choose={setArea} />
    <div className="places">{attractions.filter(item => area === '全部' || item.area === area).map(item => <article className="place" key={item.id}>
      <Photo key={item.id} id={item.id} alt={item.name} />
      <div className="place-text"><p className="eyebrow">{item.area}</p><h3>{item.name}</h3><p className="english">{item.en}</p><p>{item.description}</p>
      <dl className="facts"><div><dt>建議停留</dt><dd>{item.duration}</dd></div><div><dt>門票</dt><dd>{item.ticket ?? pending}</dd></div><div><dt>開放時間</dt><dd>{item.hours ?? pending}</dd></div></dl><MapLink query={item.en} /></div>
    </article>)}</div>
  </section>
}

function Food() {
  const [category, setCategory] = useState('全部')
  const items = restaurants.filter(item => category === '全部' || item.category === category)
  return <section className="section shell" id="food">
    <Heading en="Food & Coffee" title="美食與咖啡" />
    <Filters values={['全部', ...foodCategories]} active={category} choose={setCategory} />
    {items.length ? <div className="places">{items.map(item => <article className="place" key={item.name}><Photo id={item.image} alt={item.name} /><div className="place-text"><p className="eyebrow">{item.category}</p><h3>{item.name}</h3><dl className="facts"><div><dt>推薦餐點</dt><dd>{item.dishes ?? pending}</dd></div><div><dt>價格</dt><dd>{item.price ?? pending}</dd></div><div><dt>地址</dt><dd>{item.address ?? pending}</dd></div></dl>{item.notes && <p>{item.notes}</p>}{(item.mapQuery || item.address) && <MapLink query={item.mapQuery ?? item.address!} />}</div></article>)}</div>
      : <div className="empty"><h3>{category === '全部' ? '店家待確認' : `${category}店家待確認`}</h3><p>店家確認後將收錄推薦餐點、地址及導航。</p></div>}
  </section>
}

function Checklist() {
  const [stored, save, error] = useStored<string[]>('hanoi-2027-checklist', [])
  const done = Array.isArray(stored) ? stored : []
  const items = checklist.flatMap(([, tasks]) => [...tasks])
  const completed = items.filter(item => done.includes(item)).length
  return <section className="section shell" id="checklist">
    <Heading en="Before You Go" title="行前準備">勾選進度保存在目前裝置的瀏覽器。</Heading>
    <div className="progress"><label htmlFor="check-progress">已完成 {completed} / {items.length} 項</label><progress id="check-progress" value={completed} max={items.length} /></div>
    <div className="check-grid">{checklist.map(([group, tasks]) => <fieldset className="panel" key={group}><legend>{group}</legend>{tasks.map(task => <label className="check" key={task}><input type="checkbox" checked={done.includes(task)} onChange={event => save(event.target.checked ? [...done, task] : done.filter(item => item !== task))} /> {task}</label>)}</fieldset>)}</div>
    {error && <p role="alert">瀏覽器無法儲存勾選進度。</p>}
  </section>
}

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    function updateRoute() {
      // Wait until any unsaved-change handler has finished processing the navigation.
      window.requestAnimationFrame(() => {
        const next = window.location.hash
        if (/^#trip(?:s|\/)/.test(next)) transitionView(() => setHash(next), undefined, 'route')
        else setHash(next)
      })
    }
    window.addEventListener('hashchange', updateRoute)
    return () => window.removeEventListener('hashchange', updateRoute)
  }, [])
  const sharedRoute = hash.match(/^#shared\/([A-Za-z0-9]{20})\/(view|edit)\/([A-Za-z0-9_-]{43})$/)
  const legacyRoute = hash.match(/^#shared\/([A-Za-z0-9]{20})\/legacy$/)
  if (sharedRoute) return sharedRoute[2] === 'edit'
    ? <TripEditLinkLanding key={hash} id={sharedRoute[1]} token={sharedRoute[3]} />
    : <TripSharedView key={hash} id={sharedRoute[1]} token={sharedRoute[3]} />
  if (legacyRoute) return <TripSharedView key={hash} id={legacyRoute[1]} token={legacyRoute[1]} legacy />
  const inviteRoute = hash.match(/^#invite\/([A-Za-z0-9]{20})$/)
  if (inviteRoute) return <InvitePage key={inviteRoute[1]} id={inviteRoute[1]} />
  const tripRoute = hash.match(/^#trip\/([A-Za-z0-9]{20})(?:\/(edit|settings)(?:\?member=[^#]+)?)?$/)
  const tripId = tripRoute?.[1] ?? null
  if (hash === '#invalid-trip-link' || hash.startsWith('#shared/') || hash.startsWith('#invite/')) return <main className="shell planner-main">
    <h1>邀請連結不完整</h1><p>請向旅程建立者索取完整的分享連結。</p><a className="map" href="#trips">回我的旅程</a>
  </main>
  if (!hash || hash === '#home' || hash === '#trips' || (sharedEnabled && hash === '#itinerary') || tripId) return <Planner tripId={tripId} editMode={tripRoute?.[2] === 'edit'} openSettings={tripRoute?.[2] === 'settings'} />
  return <Hanoi />
}

function Hanoi() {
  const [menu, setMenu] = useState(false)
  const closeMenu = () => setMenu(false)
  useEffect(() => {
    function revealSection() {
      const id = window.location.hash.slice(1)
      const group = id === 'trip-info' || infoSections.includes(id) ? 'trip-info'
        : id === 'trip-tools' || toolSections.includes(id) ? 'trip-tools' : null
      if (!group) return
      const details = document.getElementById(group)
      if (details instanceof HTMLDetailsElement) details.open = true
      window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView())
    }
    revealSection()
    if (window.location.hash === '#itinerary') {
      window.requestAnimationFrame(() => document.getElementById('itinerary')?.scrollIntoView())
    }
    window.addEventListener('hashchange', revealSection)
    return () => window.removeEventListener('hashchange', revealSection)
  }, [])
  return <>
    <a className="skip" href="#itinerary">跳至每日行程</a>
    <header className="site-header"><div className="shell header-inner">
      <a className="brand" href="#home" onClick={closeMenu}><Compass size={20} strokeWidth={1.5} /> HANOI <span>2027</span></a>
      <button className="icon-button menu-toggle" aria-expanded={menu} aria-controls="site-nav" aria-label={menu ? '關閉選單' : '開啟選單'} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
      <nav id="site-nav" aria-label="主要導覽" className={menu ? 'open' : ''} onKeyDown={event => { if (event.key === 'Escape') closeMenu() }}><a href="./#trips" onClick={closeMenu}>我的旅程</a>{links.map(([id, name]) => <a key={id} href={`#${id}`} onClick={() => {
        closeMenu()
        const details = document.getElementById(id)
        if (details instanceof HTMLDetailsElement) details.open = true
      }}>{name}</a>)}</nav>
    </div></header>
    <main>
      <section className="hero" id="home">
        <Photo id="trang-an" alt="寧平長安的石灰岩山峰與河道" eager />
        <div className="hero-content shell"><p className="eyebrow">JAN 02 — JAN 07, 2027</p><h1>HANOI <em>2027</em></h1><p className="subtitle">A Journey Through Northern Vietnam</p><div className="actions"><a href="#itinerary" className="button hero-button">查看行程 <ArrowDown size={17} /></a><a className="map hero-trips" href="./#trips">我的旅程</a></div></div>
        <p className="hero-caption">TRÀNG AN, NINH BÌNH</p>
      </section>
      {sharedEnabled ? <section className="section shell" id="itinerary">
        <Heading en="The Itinerary" title="每日行程">查看 HANOI 2027 的最新行程、住宿與備註。</Heading>
        <a className="button" href={sharedEnabled ? "#trips" : "#itinerary"}>開啟旅程</a>
      </section> : <Itinerary />}
      <details className="trip-group" id="trip-info">
        <summary className="shell"><div><strong>旅遊資料</strong><span>航班、住宿、景點、美食與旅遊資訊</span></div><ChevronDown size={20} /></summary>
        <div className="trip-strip"><div className="shell trip-inner"><div><CalendarDays size={20} /><span><strong>6 Days / 5 Nights</strong><small>旅行天數</small></span></div><div><Users size={20} /><span><strong>5 Travelers</strong><small>1/5 晚間起 4 人</small></span></div><Countdown /></div></div>
        <FlightsAndStay /><Explore /><Food />
        <section className="section shell" id="guide"><Heading en="Travel Guide" title="旅遊資訊" /><div className="guide">{guide.map(item => <details key={item.title}><summary><strong>{item.title}</strong><span>{item.status}</span><ChevronDown size={18} /></summary><p>{item.detail} {item.source && <a href={item.source} target="_blank" rel="noreferrer">資料來源 <ArrowRight size={14} /></a>}</p></details>)}</div></section>
      </details>
      <details className="trip-group" id="trip-tools">
        <summary className="shell"><div><strong>行前工具</strong><span>預算與準備清單</span></div><ChevronDown size={20} /></summary>
        <Budget /><Checklist />
      </details>
    </main>
    <footer><div className="shell footer-inner"><a className="brand" href="#home"><Compass size={20} /> HANOI <span>2027</span></a><a href={`${import.meta.env.BASE_URL}image-credits.html`}>攝影來源與授權</a></div></footer>
  </>
}

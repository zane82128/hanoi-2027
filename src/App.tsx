import { useEffect, useState } from 'react'
import { ArrowDown, ArrowRight, CalendarDays, ChevronDown, Compass, Hotel, Menu, Plane, Users, X } from 'lucide-react'
import { areas, attractions, checklist, days, flights, foodCategories, guide, lodging, pending, restaurants, trip } from './data/trip'
import { Filters, Heading, MapLink, Photo } from './components'
import { useStored } from './storage'
import Budget from './Budget'

const links = [
  ['itinerary', '每日行程'], ['flights', '航班'], ['stay', '住宿'], ['explore', '景點'],
  ['food', '美食'], ['budget', '預算'], ['checklist', '清單'], ['guide', '旅遊資訊'],
]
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
  const day = days[dayIndex]
  const date = new Date(Date.UTC(2027, 0, dayIndex + 2))
  const weekday = new Intl.DateTimeFormat('zh-TW', { weekday: 'short', timeZone: 'UTC' }).format(date)
  const photo = attractions.find(item => item.id === day.image)
  return <section className="section shell" id="itinerary">
    <Heading en="The Itinerary" title="每日行程">從老城的街巷走到寧平與下龍灣，再回到河內慢慢探索。</Heading>
    <div className="days">
      {days.map((item, index) => <button aria-pressed={dayIndex === index} type="button" key={item.title} onClick={() => setDayIndex(index)}>
        <span>DAY {String(index + 1).padStart(2, '0')}</span><strong>01/{String(index + 2).padStart(2, '0')}</strong>
      </button>)}
    </div>
    <div className="day-panel" key={day.title}>
      <div className="day-cover">{photo ? <Photo key={photo.id} id={photo.id} alt={photo.name} /> : <div className="departure-cover"><Plane size={52} strokeWidth={1} /><span>HAN → TPE</span></div>}</div>
      <div className="day-intro"><p className="eyebrow">DAY {String(dayIndex + 1).padStart(2, '0')} · 01/{String(dayIndex + 2).padStart(2, '0')} · {weekday}</p><h3>{day.destination}</h3><div className="english">{day.title}</div><p>{day.summary}</p><div className="group"><Users size={17} /> {day.group}</div></div>
      <ol className="timeline">{day.stops.map(stop => {
        const place = attractions.find(item => item.id === stop.place)
        return <li key={stop.title}><span className="time">{stop.time ?? pending}</span><div><strong>{stop.title}</strong>{(stop.note || place) && <p>{stop.note ?? place?.description}</p>}{place && <MapLink query={place.en} />}</div></li>
      })}</ol>
      <aside className="day-note"><strong>預訂狀態 · {day.reservation ?? pending}</strong><p>{day.notes}</p></aside>
    </div>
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
  const [menu, setMenu] = useState(false)
  const closeMenu = () => setMenu(false)
  return <>
    <a className="skip" href="#itinerary">跳至每日行程</a>
    <header className="site-header"><div className="shell header-inner">
      <a className="brand" href="#home" onClick={closeMenu}><Compass size={20} strokeWidth={1.5} /> HANOI <span>2027</span></a>
      <button className="icon-button menu-toggle" aria-expanded={menu} aria-controls="site-nav" aria-label={menu ? '關閉選單' : '開啟選單'} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
      <nav id="site-nav" aria-label="主要導覽" className={menu ? 'open' : ''} onKeyDown={event => { if (event.key === 'Escape') closeMenu() }}>{links.map(([id, name]) => <a key={id} href={`#${id}`} onClick={closeMenu}>{name}</a>)}</nav>
    </div></header>
    <main>
      <section className="hero" id="home">
        <Photo id="trang-an" alt="寧平長安的石灰岩山峰與河道" eager />
        <div className="hero-content shell"><p className="eyebrow">JAN 02 — JAN 07, 2027</p><h1>HANOI <em>2027</em></h1><p className="subtitle">A Journey Through Northern Vietnam</p><a href="#itinerary" className="button hero-button">查看行程 <ArrowDown size={17} /></a></div>
        <p className="hero-caption">TRÀNG AN, NINH BÌNH</p>
      </section>
      <div className="trip-strip"><div className="shell trip-inner"><div><CalendarDays size={20} /><span><strong>6 Days / 5 Nights</strong><small>旅行天數</small></span></div><div><Users size={20} /><span><strong>5 Travelers</strong><small>1/5 晚間起 4 人</small></span></div><Countdown /></div></div>
      <Itinerary /><FlightsAndStay /><Explore /><Food /><Budget /><Checklist />
      <section className="section shell" id="guide"><Heading en="Travel Guide" title="旅遊資訊" /><div className="guide">{guide.map(item => <details key={item.title}><summary><strong>{item.title}</strong><span>{item.status}</span><ChevronDown size={18} /></summary><p>{item.detail} {item.source && <a href={item.source} target="_blank" rel="noreferrer">資料來源 <ArrowRight size={14} /></a>}</p></details>)}</div></section>
    </main>
    <footer><div className="shell footer-inner"><a className="brand" href="#home"><Compass size={20} /> HANOI <span>2027</span></a><a href={`${import.meta.env.BASE_URL}image-credits.html`}>攝影來源與授權</a></div></footer>
  </>
}

import { useEffect, useState, type ReactNode } from 'react'
import { Bookmark } from 'lucide-react'
import { setTripFavorite, tripLink, watchFavoriteIds, watchTrip, type Trip } from './trips'

function useFavoriteIds(uid: string) {
  const [ids, setIds] = useState<string[] | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => watchFavoriteIds(uid, setIds, () => setError(true)), [uid])
  return { ids, error }
}

export function FavoriteTripButton({ uid, id }: { uid: string; id: string }) {
  const { ids, error } = useFavoriteIds(uid)
  return error ? <p role="alert">無法讀取收藏。</p> : ids && <FavoriteToggle uid={uid} id={id} favorite={ids.includes(id)} />
}

function FavoriteToggle({ uid, id, favorite }: { uid: string; id: string; favorite: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function toggle() {
    setBusy(true)
    setError(false)
    try { await setTripFavorite(uid, id, !favorite) }
    catch { setError(true) }
    finally { setBusy(false) }
  }
  return <>
    <button className="map planner-secondary" type="button" aria-pressed={favorite} disabled={busy} onClick={() => void toggle()}>
      <Bookmark size={17} fill={favorite ? 'currentColor' : 'none'} />{favorite ? '取消收藏' : '收藏旅程'}
    </button>
    {error && <span role="alert">收藏更新失敗，請再試一次。</span>}
  </>
}

export function FavoriteTrips({ uid, render }: { uid: string; render: (trip: Trip) => ReactNode }) {
  const { ids, error } = useFavoriteIds(uid)
  if (error) return <p role="alert">無法讀取收藏。</p>
  if (!ids?.length) return null
  return <section className="planner-favorites">
    <h2>收藏的旅程</h2>
    <div className="planner-list">{ids.map(id => <FavoriteEntry key={id} uid={uid} id={id} render={render} />)}</div>
  </section>
}

function FavoriteEntry({ uid, id, render }: { uid: string; id: string; render: (trip: Trip) => ReactNode }) {
  const [trip, setTrip] = useState<Trip | null>()
  useEffect(() => watchTrip(id, setTrip, () => setTrip(null)), [id])
  return <div className="panel trip-favorite-entry">
    {trip ? render(trip) : trip === null ? <p>這趟旅程目前無法開啟。</p>
      : <a className="map" href={tripLink(id)}>正在載入收藏旅程…</a>}
    <FavoriteToggle uid={uid} id={id} favorite />
  </div>
}

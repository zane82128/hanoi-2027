import { useState, type ReactNode } from 'react'
import { ArrowUpRight, ImageOff, MapPin } from 'lucide-react'
import { mapsLink } from '../features/trips/trips'

export function Photo({ id, alt, eager = false }: { id?: string; alt: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false)
  return id && !failed
    ? <img className="photo" src={`${import.meta.env.BASE_URL}images/${id}.webp`} alt={alt} loading={eager ? 'eager' : 'lazy'} onError={() => setFailed(true)} />
    : <div className="photo fallback" role="img" aria-label={`${alt}：照片待補`}><ImageOff size={22} /> 照片待補</div>
}

export function MapLink({ query, url, compact = false, iconOnly = false }: { query: string; url?: string; compact?: boolean; iconOnly?: boolean }) {
  const href = mapsLink(url) || mapsLink(query) || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
  return <a className="map" href={href} target="_blank" rel="noreferrer" aria-label={compact || iconOnly ? "Google Maps 地圖" : undefined} title={iconOnly ? "Google Maps 地圖" : undefined}><MapPin size={iconOnly ? 20 : 16} aria-hidden="true" />{!iconOnly && <>{compact ? "地圖" : "Google Maps"} <ArrowUpRight size={14} aria-hidden="true" /></>}</a>
}

export function Heading({ en, title, children }: { en: string; title: string; children?: ReactNode }) {
  return <header className="section-heading"><p className="eyebrow">{en}</p><h2>{title}</h2>{children && <p>{children}</p>}</header>
}

export function Filters({ values, active, choose }: { values: readonly string[]; active: string; choose: (value: string) => void }) {
  return <div className="filters">{values.map(value => <button key={value} type="button" aria-pressed={active === value} onClick={() => choose(value)}>{value}</button>)}</div>
}

import type { Timestamp } from 'firebase/firestore'
import type { Trip } from './tripModels'

export interface TripShareSettings {
  viewLinkToken: string | null
  editLinkToken: string
  revision: number
  updatedAt: Timestamp
  migrationNoticeSeenAt: Timestamp | null
}

export const validShareToken = (token: string) => /^[A-Za-z0-9_-]{43}$/.test(token)
export const validTripId = (id: string) => /^[A-Za-z0-9]{20}$/.test(id)

export function newShareToken() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export function shareUrl(id: string, kind: 'view' | 'edit', token: string) {
  const url = new URL(window.location.pathname, window.location.origin)
  url.searchParams.set('trip', id)
  url.searchParams.set(kind, token)
  return url.href
}

export function viewProjection(trip: Pick<Trip, 'title' | 'destination' | 'startDate' | 'days' | 'places' | 'revision'>, tripId: string) {
  const { title, destination, startDate, days, places, revision } = trip
  return { tripId, title, destination, startDate, days, places: places ?? [], sourceRevision: revision }
}

export function inviteOwnerName(name?: string | null) {
  return name?.trim() && name.length <= 254 ? name : '旅程建立者'
}

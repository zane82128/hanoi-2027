import type { StopCategory } from '../shared/stopCategories'
import { connection } from './sharedItinerary'
import { splitScheduleNotes } from '../shared/splitSchedule'
import { mapsLink, placeLocation, type Trip, type TripSeed, type TripDay, type TripStop } from '../features/trips/trips'

const endpoint = import.meta.env.VITE_AI_IMPORT_URL
export const aiImportEnabled = Boolean(endpoint)
export const maxNotesLength = 6000
export interface TokenQuota { limit: number; remaining: number; receivedAt: number }

interface Plan {
  title: string; destination: string; startDate: string; warnings: string[]
  days: (Omit<TripDay, 'id' | 'stops'> & { stops: Omit<TripStop, 'id'>[] })[]
}

export async function importNotes(text: string, signal: AbortSignal, onQuota: (quota: TokenQuota) => void): Promise<{ seed: TripSeed; warnings: string[] }> {
  const response = await requestAI(endpoint, text, signal, onQuota)
  const { plan } = await response.json() as { plan: Plan }
  return {
    warnings: plan.warnings,
    seed: {
      title: plan.title.trim() || '未命名旅程',
      destination: plan.destination, startDate: plan.startDate,
      days: plan.days.map(day => ({
        ...day, id: crypto.randomUUID(),
        stops: day.stops.map(stop => ({ ...stop, id: crypto.randomUUID() })),
      })),
    },
  }
}

export interface PlaceSuggestion {
  day: number; before: number; time: string; reason: string; title: string; address: string; mapLink: string; category?: StopCategory
}

export async function schedulePlace(link: string, trip: Trip, signal: AbortSignal): Promise<PlaceSuggestion> {
  const summarize = (stop: Omit<TripStop, 'id'>) => {
    const place = trip.places.find(entry => entry.id === stop.placeId)
    const address = placeLocation(stop, place).address
    return [stop.time, stop.title, address].filter(Boolean).join(' · ')
  }
  const days = trip.days.map(day => ({
    title: day.title,
    stops: day.stops.map(summarize),
    timedNotes: splitScheduleNotes(day.notes, day.stops, 40).additions.map(summarize).join(' | '),
  }))
  if (days.every(day => day.stops.length >= 40)) throw new Error('NO_SPACE')
  const text = JSON.stringify({ link, destination: trip.destination, days })
  if (text.length > maxNotesLength) throw new Error('CONTEXT_LIMIT')
  const response = await requestAI(endpoint && new URL('./schedule-place', endpoint).href, text, signal)
  const suggestion = await response.json() as PlaceSuggestion
  return { ...suggestion, mapLink: mapsLink(suggestion.mapLink) || mapsLink(link) }
}

export async function researchPlace(name: string, address: string, findPhoto: boolean, signal: AbortSignal) {
  const response = await requestAI(endpoint && new URL('./research-place', endpoint).href, JSON.stringify({ name, address, findPhoto }), signal)
  return response.json() as Promise<{ description: string; websiteUrl: string; imageUrl?: string; photoSource?: string; photoCreditUrl?: string }>
}

export interface GuideCandidate { name: string; address: string; findPhoto: boolean; photoArticle?: string; destination?: string; findDescription?: boolean; excludeNames?: string[]; kind?: 'region' | 'scheduled' | 'recommendation'; category?: 'restaurant' | 'attraction' }
export interface GuideMatch {
  index: number; name: string; status?: 'pending' | 'verifying' | 'confirmed' | 'review' | 'missing' | 'failed'; category: 'restaurant' | 'attraction' | 'other'
  evidenceToken?: string
  description?: string; websiteUrl?: string; imageUrl?: string; photoCreditUrl?: string; photoSource?: string; address?: string
  suggestions?: { name: string; category: 'restaurant' | 'attraction'; description: string; websiteUrl: string; address: string }[]
}

export interface GuideDayContext { title: string; stops: string[]; terms: string[] }
export interface GuideTopic { day: number; name: string; area: string; kind: 'region' | 'recommendation' }

export async function inventoryGuideTopics(days: GuideDayContext[], destination: string, signal: AbortSignal) {
  const response = await requestAI(endpoint && new URL('./inventory-guide', endpoint).href, JSON.stringify({ days, destination }), signal)
  const { topics } = await response.json() as { topics: GuideTopic[] }
  return topics
}

export async function researchTripPlaces(candidates: GuideCandidate[], tavilyAllowance: number, signal: AbortSignal, collectOnly = false) {
  const response = await requestAI(endpoint && new URL('./research-trip-places', endpoint).href, JSON.stringify({ candidates, tavilyAllowance, collectOnly }), signal)
  const { places } = await response.json() as { places: GuideMatch[] }
  const count = Number(response.headers.get('X-Tavily-Search-Count'))
  const tavilySearches = Number.isInteger(count) && count >= 0 && count <= candidates.length ? count : 0
  const notices = (response.headers.get('X-Guide-Notices') ?? '').split(',').filter(Boolean)
  return { places, tavilySearches, notices, retryAfter: retrySeconds(response) }
}

export async function verifyGuideSources(tokens: string[], signal: AbortSignal) {
  const response = await requestAI(endpoint && new URL('./verify-guide-sources', endpoint).href, JSON.stringify({ tokens }), signal)
  const { places, unavailable } = await response.json() as { places: GuideMatch[]; unavailable: number[] }
  return { places, unavailable, retryAfter: retrySeconds(response),
    notices: (response.headers.get('X-Guide-Notices') ?? '').split(',').filter(Boolean) }
}

function retrySeconds(response: Response) {
  const seconds = Number(response.headers.get('Retry-After'))
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(120, Math.ceil(seconds)) : 60
}

export class AiRateLimitError extends Error {
  constructor(code: string, readonly retryAfter: number) { super(code) }
}

export class AiResponseError extends Error {
  constructor(code: string, readonly detail: string) { super(code) }
}

async function requestAI(url: string | undefined, text: string, signal: AbortSignal, onQuota?: (quota: TokenQuota) => void) {
  const client = await connection
  const user = client?.auth.currentUser
  if (!url || !user) throw new Error('LOGIN_REQUIRED')
  const token = await user.getIdToken()
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST', signal,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error('NETWORK_ERROR')
  }
  const limitHeader = response.headers.get('X-AI-Token-Limit')
  const remainingHeader = response.headers.get('X-AI-Token-Remaining')
  if (limitHeader !== null && remainingHeader !== null) {
    const limit = Number(limitHeader)
    const remaining = Number(remainingHeader)
    if (Number.isSafeInteger(limit) && limit > 0 && Number.isSafeInteger(remaining) && remaining >= 0 && remaining <= limit) {
      onQuota?.({ limit, remaining, receivedAt: Date.now() })
    }
  }
  if (response.status === 401) throw new Error('LOGIN_REQUIRED')
  if (response.status === 429) {
    const body = await response.json().catch(() => null)
    throw new AiRateLimitError(body?.error === 'SITE_RATE_LIMITED' ? 'SITE_RATE_LIMITED' : 'PROVIDER_RATE_LIMITED', retrySeconds(response))
  }
  if (response.status === 400) throw new Error('INVALID_INPUT')
  if (response.status === 422) {
    const body = await response.json().catch(() => null)
    const known = ['PLACE_UNRESOLVED', 'PLACE_OUTSIDE_TRIP', 'PLACE_UNVERIFIED', 'NO_PLACE_SOURCE']
    const code = known.includes(body?.error) ? body.error : 'INCOMPLETE_RESULT'
    const detail = typeof body?.message === 'string' && body.message.length <= 400 ? body.message.trim() : ''
    throw new AiResponseError(code, detail)
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const known = ['AI_UNAVAILABLE', 'AI_TIMEOUT', 'AUTH_UNAVAILABLE', 'SEARCH_UNAVAILABLE']
    throw new Error(known.includes(body?.error) ? body.error : 'UNAVAILABLE')
  }
  return response
}

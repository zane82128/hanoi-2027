import { connection } from './sharedItinerary'
import type { TripSeed, TripDay, TripStop } from './trips'

const endpoint = import.meta.env.VITE_AI_IMPORT_URL
export const aiImportEnabled = Boolean(endpoint)
export const maxNotesLength = 6000
export interface TokenQuota { limit: number; remaining: number; receivedAt: number }

interface Plan {
  title: string; destination: string; startDate: string; warnings: string[]
  days: (Omit<TripDay, 'id' | 'stops'> & { stops: Omit<TripStop, 'id'>[] })[]
}

export async function importNotes(text: string, signal: AbortSignal, onQuota: (quota: TokenQuota) => void): Promise<{ seed: TripSeed; warnings: string[] }> {
  const client = await connection
  const user = client?.auth.currentUser
  if (!endpoint || !user) throw new Error('LOGIN_REQUIRED')
  const token = await user.getIdToken()
  const response = await fetch(endpoint, {
    method: 'POST', signal,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
  const limitHeader = response.headers.get('X-AI-Token-Limit')
  const remainingHeader = response.headers.get('X-AI-Token-Remaining')
  if (limitHeader !== null && remainingHeader !== null) {
    const limit = Number(limitHeader)
    const remaining = Number(remainingHeader)
    if (Number.isSafeInteger(limit) && limit > 0 && Number.isSafeInteger(remaining) && remaining >= 0 && remaining <= limit) {
      onQuota({ limit, remaining, receivedAt: Date.now() })
    }
  }
  if (response.status === 401) throw new Error('LOGIN_REQUIRED')
  if (response.status === 429) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.error === 'SITE_RATE_LIMITED' ? 'SITE_RATE_LIMITED' : 'PROVIDER_RATE_LIMITED')
  }
  if (response.status === 422) throw new Error('INCOMPLETE_RESULT')
  if (!response.ok) throw new Error('UNAVAILABLE')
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

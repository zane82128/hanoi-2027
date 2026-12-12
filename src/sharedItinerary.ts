import type { Day } from './data/trip'

const endpoint = import.meta.env.VITE_ITINERARY_API_URL?.replace(/\/$/, '')
const storageKey = 'hanoi-itinerary-session'

export type SharedContent = Pick<Day, 'destination' | 'summary' | 'notes' | 'stops'> & { reservation: string }
export interface SharedDay { sha: string; day: Day }
export const sharedEnabled = Boolean(endpoint)

export function readLogin() {
  if (!sharedEnabled) return { token: null, error: '' }
  const parameters = new URLSearchParams(window.location.hash.slice(1))
  const token = parameters.get('session')
  const error = parameters.get('login_error')
  if (token || error) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#itinerary')
    if (token) sessionStorage.setItem(storageKey, token)
    if (error) {
      sessionStorage.removeItem(storageKey)
      return { token: null, error: error === 'denied' ? '此 Google 帳號沒有行程編輯權限。' : 'Google 登入未完成，請再試一次。' }
    }
  }
  return { token: sessionStorage.getItem(storageKey), error: '' }
}

export function signInEditor() {
  window.location.assign(endpoint + '/auth/google')
}

export function signOutEditor() {
  sessionStorage.removeItem(storageKey)
}

export async function readSharedDay(dayNumber: number, signal: AbortSignal): Promise<SharedDay> {
  const response = await fetch(`${endpoint}/days/${dayNumber}`, { signal })
  if (!response.ok) throw new Error('READ_FAILED')
  return await response.json() as SharedDay
}

export async function saveSharedDay(dayNumber: number, sha: string, content: SharedContent): Promise<SharedDay> {
  const response = await fetch(`${endpoint}/days/${dayNumber}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sessionStorage.getItem(storageKey) },
    body: JSON.stringify({ sha, draft: content }),
  })
  if (response.status === 403) throw new Error('EDITOR_NOT_ALLOWED')
  if (response.status === 409) throw new Error('ITINERARY_CONFLICT')
  if (!response.ok) throw new Error('SAVE_FAILED')
  return await response.json() as SharedDay
}

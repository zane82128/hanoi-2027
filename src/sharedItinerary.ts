import type { Day } from './data/trip'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const connection = url && key ? import('@supabase/supabase-js').then(({ createClient }) =>
  createClient(url, key, { auth: { flowType: 'pkce' } })) : null

export type SharedContent = Pick<Day, 'destination' | 'summary' | 'notes' | 'stops'> & { reservation: string }
export interface SharedDay { day_number: number; revision: number; content: SharedContent }
export const sharedEnabled = Boolean(connection)

export async function getEditor(): Promise<{ email: string; allowed: boolean } | null> {
  const client = await connection
  if (!client) return null
  const { data: { session }, error } = await client.auth.getSession()
  if (error) throw error
  if (!session?.user.email) return null
  const permission = await client.rpc('can_edit_itinerary')
  if (permission.error) throw permission.error
  return { email: session.user.email, allowed: permission.data === true }
}

export async function signInEditor() {
  const client = await connection
  if (!client) return
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: new URL(import.meta.env.BASE_URL, window.location.href).href,
      queryParams: { prompt: 'select_account' },
    },
  })
  if (error) throw error
}

export async function signOutEditor() {
  const client = await connection
  if (!client) return
  const { error } = await client.auth.signOut({ scope: 'local' })
  if (error) throw error
}

export async function readSharedDays(): Promise<SharedDay[]> {
  const client = await connection
  if (!client) return []
  const { data, error } = await client.rpc('read_itinerary')
  if (error) throw error
  return data as SharedDay[]
}

export async function saveSharedDay(dayNumber: number, revision: number, content: SharedContent): Promise<SharedDay> {
  const client = await connection
  if (!client) throw new Error('SHARING_UNAVAILABLE')
  const { data, error } = await client.rpc('save_itinerary_day', {
    p_day: dayNumber,
    p_revision: revision,
    p_content: content,
  })
  if (error?.code === '42501' || error?.message === 'EDITOR_NOT_ALLOWED') throw new Error('EDITOR_NOT_ALLOWED')
  if (error?.message === 'ITINERARY_CONFLICT') throw new Error('ITINERARY_CONFLICT')
  if (error || typeof data !== 'number') throw new Error('SAVE_FAILED')
  return { day_number: dayNumber, revision: data, content }
}

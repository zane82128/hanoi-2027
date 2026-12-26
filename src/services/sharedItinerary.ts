import type { Day } from '../data/trip'

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID
const apiKey = import.meta.env.VITE_FIREBASE_API_KEY
const appId = import.meta.env.VITE_FIREBASE_APP_ID

export type SharedContent = Pick<Day, 'destination' | 'summary' | 'notes' | 'stops' | 'lodging'> & { reservation: string }
export interface SharedDay { revision: number; content: SharedContent | null }
export interface Editor { uid: string; email: string; displayName?: string | null; photoURL?: string | null; allowed: boolean }
export const sharedEnabled = Boolean(projectId && apiKey && appId)

const authConnection = sharedEnabled
  ? Promise.all([import('firebase/app'), import('firebase/auth')]).then(([appModule, authModule]) => {
    const app = appModule.initializeApp({ projectId, apiKey, appId, authDomain: `${projectId}.firebaseapp.com` })
    const auth = authModule.getAuth(app)
    if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === 'true') {
      authModule.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    }
    return { app, auth, authModule }
  })
  : null

export const connection = authConnection
  ? Promise.all([authConnection, import('firebase/firestore')]).then(([client, firestore]) => {
    const db = firestore.getFirestore(client.app)
    if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === 'true') {
      firestore.connectFirestoreEmulator(db, '127.0.0.1', 8080)
    }
    return { ...client, firestore, db }
  })
  : null

export function subscribeEditor(onEditor: (editor: Editor | null) => void, onError: () => void, onPending?: () => void) {
  let active = true
  let stopAuth: (() => void) | undefined
  void authConnection?.then(({ auth, authModule }) => {
    if (!active) return
    stopAuth = authModule.onAuthStateChanged(auth, user => {
      const email = user?.email
      if (!user || !email) {
        onEditor(null)
        return
      }
      onPending?.()
      void user.getIdTokenResult().then(token => {
        if (active && auth.currentUser === user) {
          onEditor({ uid: user.uid, email, displayName: user.displayName, photoURL: user.photoURL, allowed: user.emailVerified && token.signInProvider === 'google.com' })
        }
      }).catch(() => {
        if (active && auth.currentUser === user) {
          onEditor({ uid: user.uid, email, displayName: user.displayName, photoURL: user.photoURL, allowed: false })
          onError()
        }
      })
    }, onError)
  }).catch(onError)
  return () => { active = false; stopAuth?.() }
}

export function googleSignInError(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : null
  switch (code) {
    case 'auth/popup-blocked':
      return '瀏覽器封鎖了登入視窗。請允許這個網站開啟彈出式視窗後再試。'
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google 登入視窗已關閉。請重新開啟視窗並完成帳號選擇。'
    case 'auth/web-storage-unsupported':
      return '瀏覽器限制了 Google 登入所需的網站儲存空間。請允許這個網站使用第三方 Cookie 後再試。'
    case 'auth/network-request-failed':
      return '無法連線到 Google 登入服務。請確認網路連線後再試。'
    default:
      return typeof code === 'string' && /^auth\/[a-z-]+$/.test(code)
        ? `Google 登入未完成（${code}）。`
        : 'Google 登入未完成，請再試一次。'
  }
}

export async function signInEditor() {
  const client = await authConnection
  if (!client) return
  const provider = new client.authModule.GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  await client.authModule.signInWithPopup(client.auth, provider)
}

export async function signOutEditor() {
  const client = await authConnection
  if (client) await client.authModule.signOut(client.auth)
}

function record(data?: { revision?: number; content?: SharedContent }): SharedDay | null {
  if (!data) return { revision: 0, content: null }
  const { revision, content } = data
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1 || !content) return null
  if (![content.destination, content.summary, content.notes, content.reservation].every(value => typeof value === 'string')) return null
  if (content.lodging !== undefined && typeof content.lodging !== 'string') return null
  if (!Array.isArray(content.stops) || content.stops.some(stop => !stop || typeof stop.title !== 'string'
    || [stop.time, stop.note, stop.place].some(value => value !== undefined && typeof value !== 'string'))) return null
  return { revision, content }
}

export function subscribeSharedDay(dayNumber: number, onUpdate: (day: SharedDay) => void, onError: () => void) {
  let active = true
  let unsubscribe: (() => void) | undefined
  void connection?.then(({ firestore, db }) => {
    if (!active) return
    const ref = firestore.doc(db, 'itinerary', `day-${String(dayNumber).padStart(2, '0')}`)
    unsubscribe = firestore.onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
      const latest = record(snapshot.data())
      if (latest) onUpdate(latest)
      else onError()
    }, onError)
  }).catch(onError)
  return () => { active = false; unsubscribe?.() }
}

export async function saveSharedDay(dayNumber: number, revision: number, content: SharedContent): Promise<SharedDay> {
  const client = await connection
  if (!client) throw new Error('SAVE_FAILED')
  const { firestore, db } = client
  const ref = firestore.doc(db, 'itinerary', `day-${String(dayNumber).padStart(2, '0')}`)
  try {
    return await firestore.runTransaction(db, async transaction => {
      const previous = await transaction.get(ref)
      if ((previous.data()?.revision ?? 0) !== revision) throw new Error('ITINERARY_CONFLICT')
      const next = { revision: revision + 1, content }
      transaction.set(ref, { ...next, updatedAt: firestore.serverTimestamp() })
      return next
    })
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'permission-denied') throw new Error('EDITOR_NOT_ALLOWED')
    throw error
  }
}

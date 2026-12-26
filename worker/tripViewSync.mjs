let session
const tripIdPattern = /^[A-Za-z0-9]{20}$/

export function viewStore(env, token) {
  const name = 'projects/' + env.FIREBASE_PROJECT + '/databases/(default)/documents'
  const base = (env.FIRESTORE_REST_ORIGIN || 'https://firestore.googleapis.com') + '/v1/' + name
  async function request(path, body) {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    if (response.status === 404 && !body) return null
    if (!response.ok) throw new Error('Firestore view relay status ' + response.status)
    return response.json()
  }
  return { name, request }
}

export async function relayStore(env) {
  if (!session || session.env !== env || session.expires < Date.now()) {
    const response = await fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(env.FIREBASE_WEB_API_KEY), {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: env.TRIP_VIEW_RELAY_REFRESH }),
    })
    if (!response.ok) throw new Error('View relay sign-in failed')
    const result = await response.json()
    session = { env, token: result.id_token, expires: Date.now() + (Number(result.expires_in) - 60) * 1000 }
  }
  return viewStore(env, session.token)
}

export async function syncTripView(store, id) {
  if (!tripIdPattern.test(id)) return
  const queuePath = '/tripViewSyncQueue/' + id
  const queue = await store.request(queuePath)
  if (!queue) return
  const [trip, settings] = await Promise.all([
    store.request('/trips/' + id), store.request('/tripShareSettings/' + id),
  ])
  const writes = [{ delete: queue.name, currentDocument: { updateTime: queue.updateTime } }]
  const token = settings?.fields?.viewLinkToken?.stringValue
  if (trip && token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    const fields = trip.fields
    writes.unshift({
      update: {
        name: store.name + '/tripViewLinks/' + token,
        fields: {
          tripId: { stringValue: id }, title: fields.title, destination: fields.destination,
          startDate: fields.startDate, days: fields.days, places: fields.places ?? { arrayValue: {} },
          sourceRevision: fields.revision,
        },
      },
      currentDocument: { exists: true },
    })
  }
  // A newer edit leaves its queue entry intact if it races this commit.
  // Rules also check the active token and exact current trip projection.
  await store.request(':commit', { writes })
}

export async function drainTripViews(env) {
  const store = await relayStore(env)
  const page = await store.request('/tripViewSyncQueue?pageSize=10')
  const results = await Promise.allSettled((page.documents ?? []).map(job =>
    syncTripView(store, job.name.split('/').at(-1))))
  if (results.some(result => result.status === 'rejected')) throw new Error('Pending trip views will retry')
}

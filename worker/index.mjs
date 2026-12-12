const encoder = new TextEncoder()
const decoder = new TextDecoder()
const sessionSeconds = 60 * 60 * 8
const maxJsonBytes = 32_768
const stateCookie = '__Host-hanoi_oauth_state'

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}
function decode64(value) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0))
}
async function sessionKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}
async function issueSession(email, secret) {
  const payload = base64url(encoder.encode(JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + sessionSeconds })))
  const signature = await crypto.subtle.sign('HMAC', await sessionKey(secret), encoder.encode(payload))
  return payload + '.' + base64url(new Uint8Array(signature))
}
async function readSession(request, secret) {
  const bearer = request.headers.get('Authorization')?.match(/^Bearer ([\w-]+)\.([\w-]+)$/)
  if (!bearer || bearer[0].length > 2048) return null
  try {
    const valid = await crypto.subtle.verify('HMAC', await sessionKey(secret), decode64(bearer[2]), encoder.encode(bearer[1]))
    if (!valid) return null
    const session = JSON.parse(decoder.decode(decode64(bearer[1])))
    return typeof session.email === 'string' && session.exp > Date.now() / 1000 ? session.email : null
  } catch {
    return null
  }
}
function canEdit(email, env) {
  return Boolean(email && env.EDITOR_EMAILS?.toLowerCase().split(/[\s,]+/).includes(email.toLowerCase()))
}
function response(request, env, data, status = 200) {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' })
  if (request.headers.get('Origin') === new URL(env.SITE_URL).origin) {
    headers.set('Access-Control-Allow-Origin', new URL(env.SITE_URL).origin)
    headers.set('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  }
  return data === null ? new Response(null, { status, headers }) : Response.json(data, { status, headers })
}
function redirect(url, cookie) {
  const headers = new Headers({ Location: url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
  if (cookie) headers.set('Set-Cookie', cookie)
  return new Response(null, { status: 302, headers })
}
function returnToSite(env, key, value) {
  const site = new URL(env.SITE_URL)
  site.hash = new URLSearchParams({ [key]: value }).toString()
  return redirect(site.href, `${stateCookie}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax`)
}
function beginGoogle(url, env) {
  const state = base64url(crypto.getRandomValues(new Uint8Array(24)))
  const google = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  google.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: new URL('/auth/callback', url).href,
    response_type: 'code', scope: 'openid email', prompt: 'select_account', state,
  }).toString()
  return redirect(google.href, `${stateCookie}=${state}; Max-Age=600; Path=/; Secure; HttpOnly; SameSite=Lax`)
}
async function finishGoogle(request, url, env) {
  const state = request.headers.get('Cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith(stateCookie + '='))?.slice(stateCookie.length + 1)
  const code = url.searchParams.get('code')
  if (!code || !state || url.searchParams.get('state') !== state) return returnToSite(env, 'login_error', 'cancelled')
  try {
    const token = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: new URL('/auth/callback', url).href, grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!token.ok) return returnToSite(env, 'login_error', 'failed')
    const { access_token: accessToken } = await token.json()
    const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: 'Bearer ' + accessToken },
      signal: AbortSignal.timeout(8000),
    })
    if (!info.ok) return returnToSite(env, 'login_error', 'failed')
    const profile = await info.json()
    if (profile.email_verified !== true || typeof profile.email !== 'string' || !canEdit(profile.email, env)) {
      return returnToSite(env, 'login_error', 'denied')
    }
    return returnToSite(env, 'session', await issueSession(profile.email, env.SESSION_SECRET))
  } catch {
    return returnToSite(env, 'login_error', 'failed')
  }
}
function github(env, path, options = {}) {
  return fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}/contents/${path}`, {
    ...options, signal: AbortSignal.timeout(8000),
    headers: {
      Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + env.GITHUB_TOKEN,
      'Content-Type': 'application/json', 'User-Agent': 'hanoi-itinerary-worker',
    },
  })
}
function readFile(env, path) {
  return github(env, path + '?ref=' + encodeURIComponent(env.GITHUB_BRANCH))
}
function jsonFile(file) {
  return JSON.parse(decoder.decode(decode64(file.content.replace(/\s/g, ''))))
}
function validDraft(draft) {
  const bounded = (value, limit) => typeof value === 'string' && value.length <= limit
  return draft && bounded(draft.destination, 120) && draft.destination.trim()
    && bounded(draft.summary, 2000) && bounded(draft.notes, 2000) && bounded(draft.reservation, 120)
    && Array.isArray(draft.stops) && draft.stops.length <= 40
    && draft.stops.every(stop => stop && bounded(stop.title, 120) && stop.title.trim()
      && bounded(stop.time, 60) && bounded(stop.note, 600) && bounded(stop.place, 80))
}
async function saveDay(request, env, path, dayNumber) {
  const email = await readSession(request, env.SESSION_SECRET)
  if (!canEdit(email, env)) return response(request, env, { error: 'EDITOR_NOT_ALLOWED' }, 403)
  const text = await request.text()
  if (encoder.encode(text).length > maxJsonBytes) return response(request, env, { error: 'TOO_LARGE' }, 413)
  let data
  try { data = JSON.parse(text) } catch { return response(request, env, { error: 'INVALID_JSON' }, 400) }
  if (typeof data?.sha !== 'string' || !/^[a-f0-9]{40}$/.test(data.sha) || !validDraft(data.draft)) {
    return response(request, env, { error: 'INVALID_ITINERARY_DAY' }, 400)
  }
  const current = await readFile(env, path)
  if (!current.ok) return response(request, env, { error: 'GITHUB_UNAVAILABLE' }, 502)
  const file = await current.json()
  if (file.sha !== data.sha) return response(request, env, { error: 'ITINERARY_CONFLICT' }, 409)
  const old = jsonFile(file)
  const { destination, summary, notes, reservation, stops } = data.draft
  const day = {
    ...old, destination: destination.trim(), summary, notes, reservation,
    stops: stops.map(({ title, time, note, place }) => ({
      title: title.trim(), ...(time && { time }), ...(note && { note }), ...(place && { place }),
    })),
  }
  const bytes = encoder.encode(JSON.stringify(day, null, 2) + '\n')
  const saved = await github(env, path, {
    method: 'PUT',
    body: JSON.stringify({
      message: 'Update itinerary Day ' + dayNumber,
      content: btoa(String.fromCharCode(...bytes)),
      sha: data.sha,
      branch: env.GITHUB_BRANCH,
    }),
  })
  if (saved.status === 409) return response(request, env, { error: 'ITINERARY_CONFLICT' }, 409)
  if (!saved.ok) return response(request, env, { error: 'GITHUB_UNAVAILABLE' }, 502)
  const result = await saved.json()
  return response(request, env, { sha: result.content.sha, day })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    try {
      if (request.method === 'GET' && url.pathname === '/auth/google') return beginGoogle(url, env)
      if (request.method === 'GET' && url.pathname === '/auth/callback') return await finishGoogle(request, url, env)
      const dayNumber = url.pathname.match(/^\/days\/([1-6])$/)?.[1]
      if (!dayNumber) return response(request, env, { error: 'NOT_FOUND' }, 404)
      if (request.method === 'OPTIONS') return response(request, env, null, 204)
      const path = `src/data/itinerary/day-${dayNumber.padStart(2, '0')}.json`
      if (request.method === 'PUT') return await saveDay(request, env, path, dayNumber)
      if (request.method !== 'GET') return response(request, env, { error: 'METHOD_NOT_ALLOWED' }, 405)
      const result = await readFile(env, path)
      if (!result.ok) return response(request, env, { error: 'GITHUB_UNAVAILABLE' }, 502)
      const file = await result.json()
      return response(request, env, { sha: file.sha, day: jsonFile(file) })
    } catch {
      return response(request, env, { error: 'SERVICE_UNAVAILABLE' }, 502)
    }
  },
}

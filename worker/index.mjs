import { drainTripViews, relayStore, syncTripView, viewStore } from './tripViewSync.mjs'
import { guidePhoto, guideResults } from './guide/guideSources.mjs'
import { requestGroq } from './ai/groq.mjs'
import { itineraryInstructions, validTrip } from './ai/itineraryImport.mjs'
import {
  clearlyOutside, placeSearchInstructions, placementFailure, placementInput, placementInstructions, resolvePlace, validSearchSource,
} from './ai/placeSchedule.mjs'
import { guideRetryDelay } from './guide/guideEvidence.mjs'
import {
  batchGuideInput, batchGuideInstructions, candidatePhoto, collectBatchEvidence, guideInput, guideInstructions, inventoryInput,
  inventoryInstructions, parseModelJSON, resumeGuideEvidence, sourcedGuide, supplementBatch,
} from './guide/guideResearch.mjs'
import { firebaseUser } from './auth/firebaseAuth.mjs'
import { isStopCategory } from '../src/shared/stopCategories.ts'
import { splitScheduleNotes } from '../src/shared/splitSchedule.ts'

const maxText = 6000
async function parseNotes(request, limit = maxText) {
  const reader = request.body?.getReader()
  if (!reader) return ''
  const output = new TextDecoder()
  let received = 0
  let json = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      received += value.byteLength
      if (received > limit * 4 + 1024) {
        await reader.cancel()
        return ''
      }
      json += output.decode(value, { stream: true })
    }
    const { text } = JSON.parse(json + output.decode())
    return typeof text === 'string' && text.length <= limit ? text.trim() : ''
  } catch {
    return ''
  }
}

export default {
  scheduled(_event, env, ctx) { ctx.waitUntil(drainTripViews(env)) },
  async fetch(request, env) {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    const cors = origin === env.SITE_ORIGIN ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Expose-Headers': 'X-AI-Token-Limit, X-AI-Token-Remaining, X-Tavily-Search-Count, X-Guide-Notices, Retry-After',
    } : {}
    const headers = new Headers({ ...cors, 'Cache-Control': 'no-store', Vary: 'Origin' })
    const reply = (status, body) => Response.json(body, { status, headers })
    const syncId = url.pathname.match(/^\/sync-trip-view\/([A-Za-z0-9]{20})$/)?.[1]
    const arranging = url.pathname === '/schedule-place'
    const researching = url.pathname === '/research-place'
    const inventorying = url.pathname === '/inventory-guide'
    const batchResearch = url.pathname === '/research-trip-places'
    const resuming = url.pathname === '/verify-guide-sources'
    if (!syncId && !arranging && !researching && !batchResearch && !inventorying && !resuming && url.pathname !== '/import') return reply(404, { error: 'NOT_FOUND' })
    if (!origin || origin !== env.SITE_ORIGIN) return reply(403, { error: 'ORIGIN' })
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') return reply(405, { error: 'METHOD' })
    if (syncId) {
      try {
        const uid = await firebaseUser(request, env.FIREBASE_PROJECT)
        if (!uid) return reply(401, { error: 'LOGIN_REQUIRED' })
        const limit = await env.VIEW_SYNC_RATE.limit({ key: uid })
        if (!limit.success) return reply(429, { error: 'SITE_RATE_LIMITED' })
        const caller = viewStore(env, request.headers.get('Authorization').slice(7))
        if (!await caller.request('/trips/' + syncId).catch(() => null)) return reply(403, { error: 'TRIP_ACCESS' })
        await syncTripView(await relayStore(env), syncId)
        return new Response(null, { status: 204, headers })
      } catch {
        return reply(503, { error: 'SYNC_PENDING' })
      }
    }
    if (!env.GROQ_API_KEY || !env.FIREBASE_PROJECT || !env.IMPORT_RATE) return reply(503, { error: 'UNAVAILABLE' })

    let stage = 'firebase'
    try {
      const uid = await firebaseUser(request, env.FIREBASE_PROJECT)
      if (!uid) return reply(401, { error: 'LOGIN_REQUIRED' })
      const text = await parseNotes(request, resuming ? 80000 : batchResearch ? 10000 : maxText)
      const inventory = inventorying ? inventoryInput(text) : null
      if (inventorying && !inventory) return reply(400, { error: 'INVALID_INPUT' })
      const input = arranging ? placementInput(text) : null
      const guide = researching ? guideInput(text) : null
      const batchRequest = batchResearch ? batchGuideInput(text) : null
      const batch = batchRequest?.candidates
      if (batchResearch && !batchRequest) return reply(400, { error: 'INVALID_INPUT' })
      if (!text || (arranging && !input) || (researching && !guide)) return reply(400, { error: 'INVALID_INPUT' })
      stage = 'rate-limit'
      const limiter = batchRequest?.collectOnly ? env.GUIDE_SEARCH_RATE ?? env.IMPORT_RATE : env.IMPORT_RATE
      const limit = await limiter.limit({ key: uid })
      if (!limit.success) {
        if (batchResearch || inventorying) console.warn('guide request limited', JSON.stringify({ cause: 'SITE_RATE_LIMITED' }))
        headers.set('Retry-After', '60')
        return reply(429, { error: 'SITE_RATE_LIMITED' })
      }

      if (resuming) {
        const payload = parseModelJSON(text)
        if (!Array.isArray(payload?.tokens) || !payload.tokens.length || payload.tokens.length > 10
          || payload.tokens.some(token => typeof token !== 'string' || token.length > 12500)) return reply(400, { error: 'INVALID_INPUT' })
        stage = 'groq'
        headers.set('X-Tavily-Search-Count', '0')
        return reply(200, await resumeGuideEvidence(payload.tokens, env, headers, uid))
      }

      if (inventory) {
        stage = 'groq'
        const response = await requestGroq(env.GROQ_API_KEY, inventoryInstructions, JSON.stringify(inventory), 1800, true)
        if (response.status === 429) {
          if (batchResearch || inventorying) console.warn('guide request limited', JSON.stringify({ cause: 'GROQ_RATE_LIMITED' }))
          headers.set('Retry-After', String(guideRetryDelay(response)))
          return reply(429, { error: 'PROVIDER_RATE_LIMITED' })
        }
        if (!response.ok) return reply(502, { error: 'AI_UNAVAILABLE' })
        const result = (await response.json()).choices?.[0]
        if (result?.finish_reason !== 'stop') return reply(422, { error: 'INCOMPLETE_RESULT' })
        const plan = parseModelJSON(result.message.content)
        if (!Array.isArray(plan?.topics)) return reply(422, { error: 'INCOMPLETE_RESULT' })
        return reply(200, { topics: plan.topics.filter(topic =>
          topic && Number.isInteger(topic.day) && topic.day >= 0 && topic.day < inventory.days.length
          && ['region', 'recommendation'].includes(topic.kind) && typeof topic.name === 'string'
          && topic.name.trim() && topic.name.length <= 120 && typeof topic.area === 'string' && topic.area.length <= 100).slice(0, 60) })
      }
      stage = 'place'
      const place = input ? await resolvePlace(input.url).catch(() => null) : null
      if (input && !place) return reply(422, { error: 'PLACE_UNRESOLVED' })
      let placeResearch = ''
      if (input && place) {
        if (input.days.every(day => clearlyOutside(place, input, day))) return reply(422, placementFailure('PLACE_OUTSIDE_TRIP', place, input.destination))
        stage = 'groq'
        const researched = await requestGroq(env.GROQ_API_KEY, placeSearchInstructions, JSON.stringify(place), 1200, false, true)
        if (researched.status === 429) {
          headers.set('Retry-After', String(guideRetryDelay(researched)))
          return reply(429, { error: 'PROVIDER_RATE_LIMITED' })
        }
        if (!researched.ok) return reply(502, { error: 'SEARCH_UNAVAILABLE' })
        const research = (await researched.json()).choices?.[0]
        if (research?.finish_reason !== 'stop' || typeof research.message?.content !== 'string' || !research.message.content.trim()) {
          return reply(422, placementFailure('PLACE_UNVERIFIED', place, input.destination))
        }
        placeResearch = research.message.content.slice(0, 5000)
      }
      stage = 'search'
      const results = guide ? await guideResults(guide) : []
      if (guide && !results.length) return reply(422, { error: 'NO_PLACE_SOURCE' })
      if (batchRequest?.collectOnly) {
        headers.set('X-Tavily-Search-Count', '0')
        return reply(200, { places: await collectBatchEvidence(batch, env, uid, guideResults) })
      }
      const batchResults = batch ? await Promise.all(batch.map(async candidate => ({
        ...candidate, results: candidate.kind === 'recommendation' ? [] : await guideResults(candidate, 2).catch(() => null),
      }))) : null
      const content = batchResults ? JSON.stringify(batchResults.map(({ name, address, kind, results }) =>
        ({ name, address, ...(kind !== 'scheduled' ? { kind } : {}), results: (results ?? []).map(({ title, excerpt }) => ({ title, excerpt: excerpt.slice(0, 150) })) }))) : guide ? JSON.stringify({ name: guide.name, address: guide.address, results: results.map(({ title, excerpt }) => ({ title, excerpt })) }) : input ? JSON.stringify({ place, research: placeResearch, destination: input.destination, days: input.days }) : text
      stage = 'groq'
      const response = await requestGroq(env.GROQ_API_KEY,
        batch ? batchGuideInstructions : guide ? guideInstructions : input ? placementInstructions : itineraryInstructions,
        content, batch ? Math.min(1600, 260 * batch.length + 220) : guide ? 450 : input ? 1000 : 3200, Boolean(input || guide || batch))
      const tokenLimit = response.headers.get('x-ratelimit-limit-tokens')
      const tokenRemaining = response.headers.get('x-ratelimit-remaining-tokens')
      if (tokenLimit && tokenRemaining && /^\d+$/.test(tokenLimit) && /^\d+$/.test(tokenRemaining)) {
        headers.set('X-AI-Token-Limit', tokenLimit)
        headers.set('X-AI-Token-Remaining', tokenRemaining)
      }
      if (response.status === 429) {
          if (batchResearch || inventorying) console.warn('guide request limited', JSON.stringify({ cause: 'GROQ_RATE_LIMITED' }))
          headers.set('Retry-After', String(guideRetryDelay(response)))
          return reply(429, { error: 'PROVIDER_RATE_LIMITED' })
        }
      if (!response.ok) {
        const payload = await response.json().catch(() => null)
        const code = payload?.error?.code
        console.warn('AI import provider rejected request', JSON.stringify({
          status: response.status, code: typeof code === 'string' && /^[a-z0-9_.-]{1,80}$/i.test(code) ? code : 'unknown',
        }))
        if ((input || guide || batch) && code === 'json_validate_failed') return reply(422, { error: 'INCOMPLETE_RESULT' })
        return reply(502, { error: 'AI_UNAVAILABLE' })
      }
      const result = (await response.json()).choices?.[0]
      if (!result || result.finish_reason !== 'stop') return reply(422, input && place ? placementFailure('INCOMPLETE_RESULT', place, input.destination) : { error: 'INCOMPLETE_RESULT' })
      let plan
      try { plan = JSON.parse(arranging ? result.message.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1') : result.message.content) } catch { return reply(422, input && place ? placementFailure('INCOMPLETE_RESULT', place, input.destination) : { error: 'INCOMPLETE_RESULT' }) }
      if (batchResults) {
        if (!Array.isArray(plan?.places) || plan.places.length > batchResults.length * 2) return reply(422, { error: 'INCOMPLETE_RESULT' })
        const seen = new Set()
        const places = await Promise.all(plan.places.flatMap(entry => {
          const candidate = Number.isInteger(entry?.index) ? batchResults[entry.index] : null
          if (!candidate || candidate.kind !== 'scheduled' || seen.has(entry.index) || !['restaurant', 'attraction'].includes(entry.category)
            || typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 120) return []
          seen.add(entry.index)
          return [(async () => {
            const base = { index: entry.index, name: entry.name.trim(), category: entry.category,
              ...(candidate.results === null ? { status: 'failed' } : {}) }
            const source = Number.isInteger(entry.source) ? candidate.results?.[entry.source] : null
            const photo = await candidatePhoto(candidate, source?.image)
            if (!source || typeof entry.description !== 'string' || !entry.description.trim() || entry.description.length > 600) return { ...base, ...photo }
            return { ...base, description: entry.description.trim(), websiteUrl: source.url, ...photo }
          })()]
        }))
        const extra = await Promise.all(batchResults.flatMap((candidate, index) => {
          if (seen.has(index)) return []
          if (candidate.kind === 'scheduled' && !candidate.category) return []
          return [(async () => {
            const result = { index, name: candidate.name, category: candidate.category || (candidate.kind === 'recommendation' ? 'restaurant' : 'attraction') }
            if (candidate.kind === 'recommendation') return result
            const entry = plan.places.find(item => item?.index === index)
            const source = sourcedGuide(entry, candidate.results ?? [])
            const photo = await candidatePhoto(candidate, source ? candidate.results[entry.source]?.image : undefined)
            if (!source) return { ...result, ...photo, ...(candidate.results === null ? { status: 'failed' } : {}) }
            return { ...result, ...source, ...photo }
          })()]
        }))
        places.push(...extra)
        return reply(200, { places: await supplementBatch(places, batchResults, env, batchRequest.allowance, headers, uid).catch(() => places) })
      }
      if (guide) {
        const source = Number.isInteger(plan?.source) ? results[plan.source] : null
        if (!source || typeof plan.description !== 'string' || !plan.description.trim() || plan.description.length > 600) {
          return reply(422, { error: 'NO_PLACE_SOURCE' })
        }
        const photo = guide.findPhoto ? await guidePhoto(source.image).catch(() => ({})) : {}
        return reply(200, { description: plan.description.trim(), websiteUrl: source.url, ...photo })
      }
      if (input && place) {
        if (plan?.decision === 'outside') return reply(422, placementFailure('PLACE_OUTSIDE_TRIP', place, input.destination, plan.reason))
        if (plan?.decision === 'unverified') return reply(422, placementFailure('PLACE_UNVERIFIED', place, input.destination, plan.reason))
        if (plan?.decision !== 'accept' || !validSearchSource(plan.source) || !placeResearch.includes(plan.source)) return reply(422, placementFailure('PLACE_UNVERIFIED', place, input.destination))
        if (clearlyOutside(place, input, input.days[plan.day])) return reply(422, placementFailure('PLACE_OUTSIDE_TRIP', place, input.destination))
        const stops = Number.isInteger(plan?.day) ? input.days[plan.day]?.stops : null
        if (!stops || stops.length >= 40 || !Number.isInteger(plan.before) || plan.before < 0 || plan.before > stops.length
          || typeof plan.time !== 'string' || (plan.time !== '' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(plan.time))
          || typeof plan.reason !== 'string' || !plan.reason.trim() || plan.reason.length > 400) {
          return reply(422, placementFailure('INCOMPLETE_RESULT', place, input.destination))
        }
        return reply(200, { day: plan.day, before: plan.before, time: plan.time, reason: plan.reason, title: place.title, address: place.address,
          ...(isStopCategory(plan.category) ? { category: plan.category } : {}),
          mapLink: input.url.hostname === 'maps.app.goo.gl' ? input.url.href : '' })
      }
      if (!validTrip(plan) || !plan.days.length) return reply(422, { error: 'INCOMPLETE_RESULT' })
      plan.days = plan.days.map(day => {
        const { notes, additions } = splitScheduleNotes(day.notes, day.stops, 20)
        return { ...day, notes, stops: [...day.stops, ...additions] }
      })
      return reply(200, { plan })
    } catch (error) {
      console.warn('AI import failed', JSON.stringify({ stage, name: error instanceof Error ? error.name : 'unknown' }))
      if (stage === 'search') return reply(502, { error: 'SEARCH_UNAVAILABLE' })
      if (stage === 'firebase') return reply(503, { error: 'AUTH_UNAVAILABLE' })
      if (stage === 'groq') return reply(502, { error: error?.name === 'TimeoutError' ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE' })
      return reply(503, { error: 'UNAVAILABLE' })
    }
  },
}

import assert from 'node:assert/strict'
import test from 'node:test'
import worker from '../worker/index.mjs'
import { splitScheduleNotes } from '../src/shared/splitSchedule.ts'

test('timed lines become separate stops while general notes remain', () => {
  const original = [
    '06:30 抵達桃園國際機場第二航廈',
    '09:15–11:35 搭乘 BR397 抵達河內',
    '**15:00** 河內大教堂',
    '19:30週末夜市',
    '視營業時間及食量安排',
  ].join('\n')
  const { notes, additions } = splitScheduleNotes(original, [], 40)
  assert.deepEqual(additions.map(({ time, title }) => [time, title]), [
    ['06:30', '抵達桃園國際機場第二航廈'],
    ['09:15–11:35', '搭乘 BR397 抵達河內'],
    ['15:00', '河內大教堂'],
    ['19:30', '週末夜市'],
  ])
  assert.equal(notes, '視營業時間及食量安排')
  const limited = splitScheduleNotes(original, additions.slice(0, 1), 2)
  assert.equal(limited.additions.length, 1)
  assert.ok(!limited.notes.includes('桃園國際機場'))
  assert.ok(limited.notes.includes('週末夜市'))
})

test('itinerary import authenticates Google accounts, validates Groq output and handles quotas', async context => {
  const encoder = new TextEncoder()
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }
  const { privateKey, publicKey } = await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify'])
  const key = { ...await crypto.subtle.exportKey('jwk', publicKey), kid: 'test-key' }
  const encode = data => Buffer.from(JSON.stringify(data)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const project = 'demo-itinerary'
  const origin = 'https://site.example'
  const env = { SITE_ORIGIN: origin, FIREBASE_PROJECT: project, GROQ_API_KEY: 'test', IMPORT_RATE: { limit: async () => ({ success: !limited }) } }
  const plan = { title: '東京行', destination: '東京', startDate: '', warnings: ['年份待確認'], days: [
    { title: '3/1', lodging: '上野', notes: '', stops: [{ title: '淺草', time: '', location: '', note: '' }] },
  ] }
  async function token(overrides = {}) {
    const header = encode({ alg: 'RS256', kid: key.kid })
    const claims = encode({ aud: project, iss: 'https://securetoken.google.com/' + project, exp: now + 500, iat: now - 1,
      auth_time: now - 1, sub: 'google-user', email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...overrides })
    const signed = header + '.' + claims
    const signature = await crypto.subtle.sign(algorithm, privateKey, encoder.encode(signed))
    return signed + '.' + Buffer.from(signature).toString('base64url')
  }
  let limited = false
  let groqStatus = 200
  let result = plan
  let calls = 0
  let mapsCalls = 0
  let tavilyCalls = 0
  let forceVerificationLimit = false
  const wikiQueries = new Set()
  let mapsLocation = 'https://www.google.com/maps/place/16+B%C3%A1nh+Cu%E1%BB%91n+B%C3%A0+Xu%C3%A2n,+D%E1%BB%91c+P.+Ho%C3%A8+Nhai,+Ba+%C4%90%C3%ACnh,+H%C3%A0+N%E1%BB%99i/data=!4m2'
  const mapsLink = 'https://maps.app.goo.gl/BJu4nAuTSCz4XfBf7'
  const schedule = { link: mapsLink, destination: 'Hanoi', days: [
    { title: 'Ninh Binh', stops: ['08:00 Depart Hanoi'], timedNotes: '' },
    { title: 'West Lake', stops: ['10:30 West Lake'], timedNotes: '' },
  ] }
  context.mock.method(globalThis, 'fetch', async (url, init) => {
    if (new URL(url).hostname === 'www.googleapis.com') return Response.json({ keys: [key] })
    if (new URL(url).hostname === 'api.tavily.com') {
      tavilyCalls++
      assert.equal(init.headers.Authorization, 'Bearer test-search')
      assert.equal(init.redirect, 'manual')
      const { query, ...options } = JSON.parse(init.body)
      assert.deepEqual(options, { search_depth: 'basic', max_results: 3, chunks_per_source: 1, auto_parameters: false })
      if (query === 'Egg coffee Hanoi recommendations local venues') return Response.json({ results: [
        { title: 'Egg Coffee Cafe, Hanoi', content: 'A cafe near the Old Quarter serving egg coffee.', url: 'https://cafe.example/menu' },
      ] })
      assert.equal(query, 'Example Restaurant Hanoi')
      return Response.json({ results: [
        { title: 'Example Restaurant website', content: 'An independent restaurant in Hanoi.', url: 'https://restaurant.example/menu' },
        { title: 'Unsafe', content: 'Skip', url: 'javascript:alert(1)' },
      ] })
    }
    if (new URL(url).hostname === 'commons.wikimedia.org') {
      assert.equal(url.searchParams.get('titles'), 'File:Lake.jpg')
      return Response.json({ query: { pages: [{ imageinfo: [{
        thumburl: 'https://upload.wikimedia.org/lake.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Lake.jpg',
        extmetadata: { Artist: { value: '<a>Example Photographer</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } },
      }] }] } })
    }
    if (new URL(url).hostname.endsWith('.wikipedia.org')) {
      if (url.searchParams.get('pageids') === '42') return Response.json({ query: { pages: [{ pageimage: 'Lake.jpg' }] } })
      wikiQueries.add(url.searchParams.get('gsrsearch'))
      if (url.searchParams.get('gsrsearch') === 'St Joseph Cathedral Hanoi') {
        return Response.json({ query: { pages: [{ pageid: 43, title: "St. Joseph's Cathedral, Hanoi", extract: 'A cathedral in Hanoi.' }] } })
      }
      if (url.searchParams.get('gsrsearch') !== 'Hoan Kiem Lake') return Response.json({})
      assert.equal(init.redirect, 'manual')
      return Response.json({ query: { pages: [{ pageid: 42, title: 'Hoan Kiem Lake', extract: 'A lake in Hanoi.', pageimage: 'Lake.jpg' }] } })
    }
    if (new URL(url).hostname === 'maps.app.goo.gl') {
      mapsCalls++
      assert.equal(url.href, mapsLink)
      assert.equal(init.method, 'HEAD')
      assert.equal(init.redirect, 'manual')
      return new Response(null, { status: 302, headers: { location: mapsLocation } })
    }
    calls++
    assert.equal(new URL(url).hostname, 'api.groq.com')
    const payload = JSON.parse(init.body)
    assert.equal(payload.model, 'openai/gpt-oss-120b')
    assert.equal(payload.reasoning_effort, 'low')
    if (payload.tools) {
      assert.deepEqual(payload.tools, [{ type: 'browser_search' }])
      assert.equal(payload.tool_choice, 'auto')
      assert.equal(payload.response_format, undefined)
      const content = JSON.parse(payload.messages[1].content)
      assert.ok(content.title)
      assert.equal(content.days, undefined)
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'Location research https://example.com/restaurant https://example.com/taipei' } }] })
    } else if (payload.response_format.type === 'json_object') {
      const content = JSON.parse(payload.messages[1].content)
      if (Array.isArray(content)) {
        if (content[0]?.index !== undefined) {
          if (content.length === 2) {
            assert.deepEqual(content.map(item => item.index), [0, 1])
            result = { places: content.map(({ index }) => ({ index, source: 0, description: 'Matched article.' })) }
          } else {
            assert.equal(content.length, 1)
            assert.equal(content[0].results.length, 1)
            if (forceVerificationLimit) return new Response(null, { status: 429 })
            result = content[0].kind === 'recommendation'
              ? { places: [{ index: content[0].index, suggestions: [{ name: 'Egg Coffee Cafe', source: 0,
                category: 'restaurant', address: 'Old Quarter', description: 'A cafe serving egg coffee.' },
                { name: 'Phở 10 Lý Quốc Sư', source: 0, category: 'restaurant', address: 'Hanoi', description: 'Already planned.' }] }] }
              : { places: [{ index: 1, source: 0, description: 'An independent restaurant in Hanoi.' }] }
          }
        } else {
          assert.equal(content.length, 2)
        }
      } else if (content.place) {
        assert.equal(content.destination, 'Hanoi')
        assert.deepEqual(content.days, schedule.days)
        assert.ok(content.research.includes('https://example.com/'))
      } else if (content.days) {
        assert.equal(content.destination, 'Hanoi')
      } else if (content.results) {
        assert.equal(content.results[0].title, 'Hoan Kiem Lake')
      } else {
        assert.equal(content.place.title, '16 Bánh Cuốn Bà Xuân')
        assert.deepEqual(content.days, schedule.days)
      }
    } else {
      assert.equal(payload.response_format.json_schema.strict, true)
      assert.equal(payload.messages[1].content, '3/1 下午淺草，住上野')
    }
    const headers = { 'x-ratelimit-limit-tokens': '8000', 'x-ratelimit-remaining-tokens': groqStatus === 429 ? '0' : '6200' }
    return groqStatus === 200 ? Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }] }, { headers })
      : new Response(null, { status: groqStatus, headers })
  })
  const send = (value, body = '3/1 下午淺草，住上野', allowedOrigin = origin, path = 'import') => worker.fetch(new Request('https://example.workers.dev/' + path, {
    method: 'POST', headers: { Origin: allowedOrigin, Authorization: 'Bearer ' + value },
    body: JSON.stringify({ text: body }),
  }), env)
  const signed = await token()
  assert.equal((await send(signed, '', 'https://unrelated.example')).status, 403)
  const tampered = signed.slice(0, signed.lastIndexOf('.') + 1) + Buffer.alloc(256).toString('base64url')
  assert.equal((await send(tampered)).status, 401)
  assert.equal((await send(await token({ aud: 'other' }))).status, 401)
  assert.equal((await send(await token({ email_verified: false }))).status, 401)
  assert.equal((await send(signed, 'x'.repeat(6001))).status, 400)
  limited = true
  const siteLimit = await send(signed)
  assert.equal(siteLimit.status, 429)
  assert.equal(siteLimit.headers.get('X-AI-Token-Remaining'), null)
  assert.equal((await siteLimit.json()).error, 'SITE_RATE_LIMITED')
  assert.equal(calls, 0)
  limited = false
  const success = await send(signed)
  assert.equal(success.status, 200)
  assert.equal(success.headers.get('X-AI-Token-Limit'), '8000')
  assert.equal(success.headers.get('X-AI-Token-Remaining'), '6200')
  assert.match(success.headers.get('Access-Control-Expose-Headers'), /X-AI-Token-Remaining/)
  assert.deepEqual((await success.json()).plan, plan)
  result = { ...plan, days: [{ ...plan.days[0], stops: [], notes: '14:00 午餐\n15:00 大教堂\n自由選擇' }] }
  const recovered = (await (await send(signed)).json()).plan.days[0]
  assert.deepEqual(recovered.stops.map(stop => stop.title), ['午餐', '大教堂'])
  assert.equal(recovered.notes, '自由選擇')
  groqStatus = 429
  const providerLimit = await send(signed)
  assert.equal(providerLimit.status, 429)
  assert.equal(providerLimit.headers.get('X-AI-Token-Remaining'), '0')
  assert.equal((await providerLimit.json()).error, 'PROVIDER_RATE_LIMITED')
  groqStatus = 200
  result = { ...plan, startDate: '2027-02-30' }
  assert.equal((await send(signed)).status, 422)
  const arrange = (input = schedule) => send(signed, JSON.stringify(input), origin, 'schedule-place')
  result = { decision: 'accept', source: 'https://example.com/restaurant', day: 1, before: 0, time: '08:30', reason: 'Near the morning itinerary.', category: 'restaurant' }
  const placed = await arrange()
  assert.equal(placed.status, 200)
  assert.deepEqual(await placed.json(), { day: result.day, before: result.before, time: result.time, reason: result.reason, category: 'restaurant', title: '16 Bánh Cuốn Bà Xuân',
    address: 'Dốc P. Hoè Nhai, Ba Đình, Hà Nội', mapLink: mapsLink })
  result = { ...result, before: 4 }
  assert.equal((await arrange()).status, 422)
  result = { ...result, decision: 'outside', reason: '餐廳在台北，與越南行程不符。' }
  assert.deepEqual(await (await arrange()).json(), { error: 'PLACE_OUTSIDE_TRIP', message: result.reason })
  result = { ...result, decision: 'unverified', reason: '無法確認這家餐廳的所在地。' }
  assert.deepEqual(await (await arrange()).json(), { error: 'PLACE_UNVERIFIED', message: result.reason })
  result = { ...result, decision: 'accept', before: 0, source: '' }
  assert.equal((await (await arrange()).json()).error, 'PLACE_UNVERIFIED')
  const beforeMismatch = calls
  mapsLocation = 'https://www.google.com/maps/place/Taipei+Restaurant,+Taipei,+Taiwan'
  result = { ...result, source: 'https://example.com/taipei' }
  assert.equal((await (await arrange()).json()).error, 'PLACE_OUTSIDE_TRIP')
  assert.equal(calls, beforeMismatch)
  mapsLocation = 'https://www.google.com/maps/place/' + encodeURIComponent('蘇活義大利麵坊') + '/@25.0201304,121.5335261,17z/data=!3d25.0201304!4d121.5335261'
  const coordinateMismatch = await (await arrange()).json()
  assert.equal(coordinateMismatch.error, 'PLACE_OUTSIDE_TRIP')
  assert.match(coordinateMismatch.message, /蘇活義大利麵坊.*台北.*Hanoi/)
  assert.equal(calls, beforeMismatch)
  const before = calls
  mapsLocation = 'https://unrelated.example/maps/place/Restaurant'
  assert.equal((await (await arrange()).json()).error, 'PLACE_UNRESOLVED')
  assert.equal(calls, before)
  assert.equal((await arrange({ ...schedule, link: 'https://maps.app.goo.gl.unrelated.example/location' })).status, 400)
  assert.equal(mapsCalls, 8)
  const research = () => send(signed, JSON.stringify({ name: 'Hoan Kiem Lake', address: 'Hanoi', findPhoto: true }), origin, 'research-place')
  result = { source: 0, description: 'A lake in Hanoi.' }
  assert.deepEqual(await (await research()).json(), {
    description: 'A lake in Hanoi.', websiteUrl: 'https://en.wikipedia.org/?curid=42',
    imageUrl: 'https://upload.wikimedia.org/lake.jpg', photoCreditUrl: 'https://commons.wikimedia.org/wiki/File:Lake.jpg',
    photoSource: 'Example Photographer \u00b7 CC BY-SA 4.0',
  })
  result = { source: -1, description: '' }
  assert.equal((await (await research()).json()).error, 'NO_PLACE_SOURCE')
  const batchResearch = items => send(signed, JSON.stringify(items), origin, 'research-trip-places')
  const items = [{ name: 'Hoan Kiem Lake', address: 'Hanoi' }, { name: 'Airport', address: 'Hanoi' }]
  const cathedral = { name: '河內大教堂 St. Joseph’ s Cathedral', address: 'Hanoi' }
  result = { places: [{ index: 0, name: 'Hoan Kiem Lake', category: 'attraction', source: 0, description: 'A lake in Hanoi.' },
    { index: 1, name: 'Airport', category: 'transport', source: -1 }] }
  assert.deepEqual(await (await batchResearch(items)).json(), { places: [{
    index: 0, name: 'Hoan Kiem Lake', category: 'attraction', description: 'A lake in Hanoi.',
    websiteUrl: 'https://en.wikipedia.org/?curid=42',
  }] })
  result = { places: [{ index: 0, name: '河內大教堂', category: 'attraction', source: 0, description: 'A cathedral in Hanoi.' }] }
  const cathedralResult = await (await batchResearch([cathedral, { name: '漫遊三十六古街', address: 'Hanoi' }])).json()
  assert.equal(cathedralResult.places[0].websiteUrl, 'https://en.wikipedia.org/?curid=43')
  assert.ok(wikiQueries.has('Old Quarter Hanoi'))
  assert.equal((await batchResearch(Array(9).fill(items[0]))).status, 400)
  env.TAVILY_API_KEY = 'test-search'
  result = { places: [
    { index: 0, name: 'Hoan Kiem Lake', category: 'attraction', source: 0, description: 'A lake in Hanoi.' },
    { index: 1, name: 'Example Restaurant', category: 'restaurant', source: -1, description: '' },
  ] }
  const sample = [items[0], { name: 'Example Restaurant', address: '', destination: 'Hanoi' }]
  const requestBatch = allowance => send(signed, JSON.stringify({ candidates: sample, tavilyAllowance: allowance }), origin, 'research-trip-places')
  const withoutBudget = await requestBatch(0)
  assert.equal(withoutBudget.status, 200)
  assert.equal(tavilyCalls, 0)
  assert.equal((await withoutBudget.json()).places[1].websiteUrl, undefined)
  assert.equal((await requestBatch(11)).status, 400)
  const withBudget = await requestBatch(1)
  assert.equal(withBudget.headers.get('X-Tavily-Search-Count'), '1')
  const supplemented = await withBudget.json()
  assert.equal(tavilyCalls, 1)
  assert.equal(supplemented.places[0].websiteUrl, 'https://en.wikipedia.org/?curid=42')
  assert.equal(supplemented.places[1].websiteUrl, 'https://restaurant.example/menu')

  const guideInventory = body => send(signed, JSON.stringify(body), origin, 'inventory-guide')
  result = { topics: [
    { day: 0, kind: 'region', name: 'Ninh Binh', area: 'Ninh Binh' },
    { day: 0, kind: 'recommendation', name: 'Egg coffee', area: 'Hanoi' },
    { day: 5, kind: 'region', name: 'Outside trip', area: '' },
  ] }
  const inventory = await guideInventory({ destination: 'Hanoi', days: [{ title: 'Ninh Binh', stops: [], terms: ['Egg coffee'] }] })
  assert.equal(inventory.status, 200)
  assert.equal((await inventory.json()).topics.length, 2)
  assert.equal(tavilyCalls, 1)

  const food = { name: 'Egg coffee', address: '', destination: 'Hanoi', kind: 'recommendation', excludeNames: ['Phở 10 Lý Quốc Sư 牛肉河粉'] }
  const batchMixed = allowance => send(signed, JSON.stringify({
    candidates: [items[0], food], tavilyAllowance: allowance,
  }), origin, 'research-trip-places')
  result = { places: [{ index: 0, name: 'Hoan Kiem Lake', category: 'attraction', source: 0, description: 'A lake in Hanoi.' }] }
  const waiting = await batchMixed(0)
  assert.equal((await waiting.json()).places[1].status, 'pending')
  assert.equal(tavilyCalls, 1)
  const researched = await batchMixed(1)
  assert.equal(researched.headers.get('X-Tavily-Search-Count'), '1')
  const researchedPlaces = (await researched.json()).places
  assert.equal(researchedPlaces[0].websiteUrl, 'https://en.wikipedia.org/?curid=42')
  assert.deepEqual(researchedPlaces[1].suggestions, [{ name: 'Egg Coffee Cafe', category: 'restaurant',
    address: 'Old Quarter', description: 'A cafe serving egg coffee.', websiteUrl: 'https://cafe.example/menu' }])
  assert.equal(tavilyCalls, 2)
  forceVerificationLimit = true
  result = { places: [{ index: 0, name: 'Hoan Kiem Lake', category: 'attraction', source: 0, description: 'A lake in Hanoi.' }] }
  const partial = await batchMixed(1)
  assert.equal(partial.headers.get('X-Guide-Notices'), 'GROQ_RATE_LIMITED')
  const partialPlaces = (await partial.json()).places
  assert.equal(partialPlaces[0].websiteUrl, 'https://en.wikipedia.org/?curid=42')
  assert.equal(partialPlaces[1].status, 'verifying')
  const evidence = partialPlaces[1].evidenceToken
  assert.ok(evidence)
  assert.ok(!evidence.includes('cafe.example'))
  const attempted = tavilyCalls
  forceVerificationLimit = false
  const verify = value => send(signed, JSON.stringify({ tokens: [value] }), origin, 'verify-guide-sources')
  const verified = await verify(evidence)
  assert.equal(verified.status, 200)
  assert.equal(verified.headers.get('X-Tavily-Search-Count'), '0')
  assert.equal((await verified.json()).places[0].suggestions[0].websiteUrl, 'https://cafe.example/menu')
  assert.equal(tavilyCalls, attempted)
  assert.deepEqual((await (await verify('corrupted')).json()).unavailable, [0])
  const anotherUser = await send(await token({ sub: 'another-user' }), JSON.stringify({ tokens: [evidence] }), origin, 'verify-guide-sources')
  assert.deepEqual((await anotherUser.json()).unavailable, [0])
  assert.equal(tavilyCalls, attempted)

  const beforeCollection = calls
  const beforeTavily = tavilyCalls
  const collected = await send(signed, JSON.stringify({
    collectOnly: true, tavilyAllowance: 0,
    candidates: ['Hoan Kiem Lake', '河內大教堂'].map(name => ({
      name, address: '', destination: 'Hanoi', category: 'attraction', findDescription: true,
    })),
  }), origin, 'research-trip-places')
  assert.equal(collected.status, 200)
  const staged = (await collected.json()).places
  assert.equal(staged.length, 2)
  assert.ok(staged.every(place => place.evidenceToken && place.status === 'verifying'))
  assert.equal(calls, beforeCollection)
  assert.equal(tavilyCalls, beforeTavily)
  const combined = await send(signed, JSON.stringify({ tokens: staged.map(place => place.evidenceToken) }), origin, 'verify-guide-sources')
  assert.equal(combined.status, 200)
  assert.ok((await combined.json()).places.every(place => place.description === 'Matched article.'))
  assert.equal(calls, beforeCollection + 1)

  const photoOnly = await send(signed, JSON.stringify({
    collectOnly: true, tavilyAllowance: 0,
    candidates: [{ name: 'Hoan Kiem Lake', address: '', findPhoto: true, findDescription: false,
      photoArticle: 'https://en.wikipedia.org/?curid=42' }],
  }), origin, 'research-trip-places')
  assert.equal(photoOnly.status, 200)
  assert.equal((await photoOnly.json()).places[0].imageUrl, 'https://upload.wikimedia.org/lake.jpg')
  assert.equal(calls, beforeCollection + 1)

})

import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser = await chromium.launch()
const base = 'http://127.0.0.1:4187/'
const png = 'https://photos.example/restaurant.png'
const poster = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jr1sAAAAASUVORK5CYII=', 'base64')
try {
  async function actor(name) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    page.setDefaultTimeout(12000)
    page.on('pageerror', error => console.error('Page error', error.message))
    await page.route(png, route => route.fulfill({ body: poster, contentType: 'image/png' }))
    await page.goto(base + '#trips')
    if (!name) return { page }
    const uid = await page.evaluate(async ({ base, name }) => {
      const { connection } = await import(base + 'src/sharedItinerary.ts')
      const { auth, authModule } = await connection
      if (!auth.emulatorConfig || !auth.app.options.projectId?.startsWith('demo-')) throw new Error('Use Firebase emulators with a demo project')
      const credential = authModule.GoogleAuthProvider.credential(JSON.stringify({
        sub: name, email: name + '@example.com', email_verified: true, name,
      }))
      return (await authModule.signInWithCredential(auth, credential)).user.uid
    }, {base, name})
    return { page, uid }
  }
  const { page, uid } = await actor('owner')
  const id = await page.evaluate(async ({ base, uid }) => {
    const { createTrip, updateTrip, watchTrip, emptyDay, emptyStop } = await import(base + 'src/trips.ts')
    const id = await createTrip(uid, 'Guide overhaul test', { title: 'Guide overhaul test', destination: '越南北部', startDate: '2027-01-02',
      days: [
      { ...emptyDay(), title:'河內老城', notes:'09:00 河內大教堂\n14:00 蛋咖啡\n河粉', stops:[
        { ...emptyStop(), title:'抵達桃園機場第二航廈' },
        { ...emptyStop(), title:'河內大教堂 St Joseph Cathedral', location:'Hanoi' },
        { ...emptyStop(), title:'三十六古街' },
      ] },
      { ...emptyDay(), title:'寧平 · 長安與舞洞', stops:[
        { ...emptyStop(), title:'長安名勝群' }, { ...emptyStop(), title:'舞洞 Hang Múa' }, { ...emptyStop(), title:'碧洞寺' },
        { ...emptyStop(), title:'拜訂寺' },
      ] },
      { ...emptyDay(), title:'下龍灣', stops:[{...emptyStop(),title:'驚訝洞'}] },
    ]})
    const trip = await new Promise((resolve, reject) => {
      const stop = watchTrip(id, trip => { stop(); resolve(trip) }, reject)
    })
    await updateTrip({...trip, sharing: 'edit'})
    return id
  }, {base, uid})

  await page.goto(base + '#trip/' + id + '/edit')
  await page.getByRole('button',{name:'旅程背景資料',exact:true}).click()
  await page.route('**/inventory-guide', route => {
    const payload = JSON.parse(route.request().postDataJSON().text)
    assert.equal(payload.days[0].terms.includes('蛋咖啡'), true)
    assert.equal(payload.days[0].stops.some(stop => stop.includes('機場')),false)
    return route.fulfill({json:{topics:[{day:1,name:'長安名勝群',area:'寧平',kind:'region'}]}})
  })
  let calls = 0
  let retry = false
  let photoOnly = false
  let verificationCalls = 0
  let rejectedBatchSize = 0
  let retriedSmallerBatch = false
  await page.route('**/verify-guide-sources', route => {
    verificationCalls++
    const payload = JSON.parse(route.request().postDataJSON().text)
    assert.deepEqual(payload, { tokens: ['sealed-old-quarter'] })
    return route.fulfill({json:{places:[{index:0,name:'三十六古街',category:'attraction',
      description:'老城介紹',websiteUrl:'https://example.com/old-quarter'}],unavailable:[]}})
  })
  await page.route('**/research-trip-places', route => {
    const {candidates, tavilyAllowance} = JSON.parse(route.request().postDataJSON().text)
    calls++
    if (!retry && calls > 1) return route.fulfill({status:429,headers:{'Retry-After':'1'},json:{error:'PROVIDER_RATE_LIMITED'}})
    assert.equal(candidates.some(item=>item.name.includes('機場')),false)
    if (retry && !photoOnly) assert.equal(candidates.some(item=>item.name.includes('大教堂')),false)
    if (photoOnly) assert.equal(tavilyAllowance,0)
    if (retry && !photoOnly && candidates.some(item => item.name === '碧洞寺') && candidates.length > 1 && !rejectedBatchSize) {
      rejectedBatchSize = candidates.length
      return route.fulfill({ status: 422, json: { error: 'INCOMPLETE_RESULT' } })
    }
    if (rejectedBatchSize && !photoOnly && candidates.length < rejectedBatchSize && candidates.some(item => item.name === '碧洞寺')) {
      retriedSmallerBatch = true
    }
    const headers = { 'X-Tavily-Search-Count': photoOnly ? '0' : '1' }
    if (!retry) Object.assign(headers, { 'Retry-After':'1', 'X-Guide-Notices':'GROQ_RATE_LIMITED' })
    return route.fulfill({headers,json:{places:candidates.map((candidate,index)=>{
      const match = {index,name:candidate.name,category:candidate.category || 'attraction',description:'測試介紹',websiteUrl:'https://example.com/guide'}
      if (!retry && candidate.name === '三十六古街') return {
        index,name:candidate.name,category:'attraction',status:'verifying',evidenceToken:'sealed-old-quarter',
      }
      if (candidate.kind === 'recommendation') return {...match,description:undefined,websiteUrl:undefined,
        suggestions:[{name:candidate.name+'推薦店',category:'restaurant',description:'店家介紹',websiteUrl:'https://example.com/cafe',address:'河內'}]}
      return photoOnly ? {...match,imageUrl:png,photoCreditUrl:'https://commons.wikimedia.org/wiki/File:Test.jpg',photoSource:'Photo CC BY 4.0'} : match
    })}})
  })
  await page.getByRole('button',{name:'AI 一鍵整理旅程背景資料',exact:true}).click()
  await page.getByText(/仍在等待額度/).waitFor()
  assert.equal(verificationCalls, 1)
  await page.getByText('老城介紹',{exact:true}).waitFor()
  await page.getByRole('heading',{name:/河內大教堂/}).waitFor()
  await page.getByRole('heading',{name:'寧平',exact:true}).waitFor()
  assert.equal(await page.getByRole('heading',{name:'長安名勝群',exact:true}).count(),1)
  await page.getByRole('heading',{name:'下龍灣',exact:true}).waitFor()
  await page.getByRole('button',{name:'儲存旅程',exact:true}).click()
  await page.getByText('旅程已儲存。',{exact:true}).waitFor()
  await page.reload()
  await page.getByRole('button',{name:'旅程背景資料',exact:true}).click()
  retry = true
  await page.getByRole('button',{name:'重試未完成項目',exact:true}).click()
  await page.getByRole('heading',{name:'蛋咖啡推薦店',exact:true}).waitFor()
  await page.getByRole('heading',{name:'河粉推薦店',exact:true}).waitFor()
  assert.equal(retriedSmallerBatch, true)
  photoOnly = true
  await page.getByRole('button',{name:'只補照片',exact:true}).click()
  await page.getByText(/找到 \d+ 張可用照片/).waitFor()
  await page.locator('.trip-guide-card').getByAltText('寧平').waitFor()
  const restaurant = page.locator('.trip-guide-card').filter({has:page.getByRole('heading',{name:'蛋咖啡推薦店',exact:true})})
  await restaurant.getByRole('button',{name:'加入行程',exact:true}).click()
  await page.getByText('已將推薦加入行程草稿，請儲存旅程。',{exact:true}).waitFor()
  await page.getByRole('button',{name:'儲存旅程',exact:true}).click()
  await page.getByText('旅程已儲存。',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390)
  const guest = (await actor()).page
  await guest.goto(base + '#trip/' + id)
  await guest.getByRole('button',{name:'旅程背景資料',exact:true}).click()
  await guest.getByRole('heading',{name:'河粉推薦店',exact:true}).waitFor()
  assert.equal(await guest.getByRole('button',{name:'重試未完成項目',exact:true}).count(),0)
  assert.equal(await guest.getByRole('button',{name:'加入行程',exact:true}).count(),0)
  console.log('PASS mobile inventory, verified stored results without a new search, split an invalid batch, persisted retry, confirmed items skipped, photo-only allowance 0, recommendation requires click, guest read-only')
} finally { await browser.close() }

const wikiAgent = 'HanoiTripGuide/1.0 (https://github.com/zane82128/hanoi-2027)'

function guideQueries(name) {
  const cleaned = name.normalize('NFKC')
    .replace(/^(?:漫遊|散步於|參觀|造訪|遊覽|前往|逛逛)\s*/u, '')
    .replace(/[’‘']/g, ' ').replace(/\s+/g, ' ').trim()
  if (/(?:河[內内]大教堂|聖若瑟主教座堂)/u.test(cleaned) || /st\.? joseph\s+s?\s*cathedral.*hanoi/i.test(cleaned)) {
    return [['en', 'St Joseph Cathedral Hanoi'], ['vi', 'Nhà thờ Lớn Hà Nội']]
  }
  if (/^(?:河[內内])?(?:三十六古街|三十六行街|三十六街|老城區)$/u.test(cleaned)) {
    return [['en', 'Old Quarter Hanoi'], ['vi', 'Phố cổ Hà Nội']]
  }
  if (/^(?:河[內内]|hanoi|hà nội)$/iu.test(cleaned)) return [['en', 'Hanoi'], ['vi', 'Hà Nội']]
  if (/^(?:[寧宁]平|ninh binh|ninh bình)$/iu.test(cleaned)) return [['en', 'Ninh Binh Vietnam'], ['vi', 'Ninh Bình']]
  if (/^(?:下[龍龙][灣湾]|ha long bay|hạ long bay|vịnh hạ long)$/iu.test(cleaned)) return [['en', 'Ha Long Bay'], ['vi', 'Vịnh Hạ Long']]
  if (/舞洞|hang múa|hang mua/iu.test(cleaned)) return [['vi', 'Hang Múa Ninh Bình'], ['en', 'Hang Mua Ninh Binh']]
  if (/長安名勝群|tràng an/iu.test(cleaned)) return [['zh', '長安名勝群'], ['vi', 'Quần thể danh thắng Tràng An']]
  if (/碧洞寺|bích động/iu.test(cleaned)) return [['zh', '碧洞寺'], ['vi', 'Chùa Bích Động']]
  const hasHan = /[\u3400-\u9fff]/u.test(cleaned)
  const localName = cleaned.replace(/[^\p{Script=Han}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
  const latinName = cleaned.replace(/[\p{Script=Han}]+/gu, ' ').replace(/\s+/g, ' ').trim()
  if (hasHan) return [['zh', localName], ['en', /\p{Script=Latin}{3}/u.test(latinName) ? latinName : localName]]
  return [['en', cleaned], ['vi', cleaned]]
}

export async function guideResults({ name }, limit = 4) {
  const queries = guideQueries(name).filter(([, query]) => query)
  const results = await Promise.allSettled(queries.map(async ([language, query]) => {
    const url = new URL(`https://${language}.wikipedia.org/w/api.php`)
    url.search = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: query,
      gsrnamespace: '0', gsrlimit: String(limit), prop: 'extracts|pageimages', exintro: '1', explaintext: '1', exlimit: 'max', piprop: 'name', pilicense: 'free',
    }).toString()
    const response = await fetch(url, {
      redirect: 'manual', signal: AbortSignal.timeout(6500),
      headers: { 'User-Agent': wikiAgent },
    })
    if (!response.ok) throw new Error('SEARCH_UNAVAILABLE')
    const data = await response.json()
    if (data.error) throw new Error('SEARCH_UNAVAILABLE')
    return (data.query?.pages ?? []).filter(page => Number.isSafeInteger(page.pageid) && page.pageid > 0
      && typeof page.title === 'string' && typeof page.extract === 'string' && page.extract.trim())
      .map(page => ({ title: page.title.slice(0, 160), excerpt: page.extract.slice(0, 500), image: page.pageimage, url: `https://${language}.wikipedia.org/?curid=${page.pageid}` }))
  }))
  if (results.every(result => result.status === 'rejected')) throw new Error('SEARCH_UNAVAILABLE')
  return results.flatMap(result => result.status === 'fulfilled' ? result.value : [])
}

export async function guideArticleImage(source) {
  const match = /^https:\/\/([a-z]{2,3})\.wikipedia\.org\/\?curid=([1-9]\d{0,11})$/.exec(source || '')
  if (!match) return undefined
  const [, language, pageId] = match
  const url = new URL(`https://${language}.wikipedia.org/w/api.php`)
  url.search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', pageids: pageId,
    prop: 'pageimages', piprop: 'name', pilicense: 'free',
  }).toString()
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(5000), headers: { 'User-Agent': wikiAgent } })
  if (!response.ok) return undefined
  return (await response.json()).query?.pages?.[0]?.pageimage
}

export async function guidePhoto(file) {
  if (typeof file !== 'string' || !/\.(jpe?g|png|webp)$/i.test(file) || file.length > 250) return {}
  const url = new URL('https://commons.wikimedia.org/w/api.php')
  url.search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', titles: 'File:' + file, prop: 'imageinfo',
    iiprop: 'url|extmetadata', iiurlwidth: '500', iiextmetadatafilter: 'Artist|LicenseShortName|Attribution',
  }).toString()
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(5000), headers: { 'User-Agent': wikiAgent } })
  if (!response.ok) return {}
  const image = (await response.json()).query?.pages?.[0]?.imageinfo?.[0]
  const license = image?.extmetadata?.LicenseShortName?.value
  if (!/^(CC BY(?:-SA)? [1-4]\.0|CC0 1\.0|Public domain)$/i.test(license ?? '')) return {}
  const credit = image.extmetadata.Attribution?.value || image.extmetadata.Artist?.value || ''
  const artist = credit.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  if ((!artist && /^CC BY/i.test(license)) || artist.length + license.length + 3 > 160) return {}
  const imageUrl = image.thumburl ?? image.url ?? ''
  const photoCreditUrl = image.descriptionurl ?? ''
  if (!imageUrl.startsWith('https://upload.wikimedia.org/') || !photoCreditUrl.startsWith('https://commons.wikimedia.org/wiki/File:')
    || imageUrl.length > 2048 || photoCreditUrl.length > 2048) return {}
  return { imageUrl, photoCreditUrl, photoSource: [artist, license].filter(Boolean).join(' · ') }
}

export async function commonsGuidePhoto(name) {
  const queries = guideQueries(name)
  const term = (queries.find(([language]) => language === 'vi') ?? queries[0])?.[1]?.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
  if (!term || term.length < 4) return {}
  const url = new URL('https://commons.wikimedia.org/w/api.php')
  url.search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', list: 'search', srnamespace: '6', srlimit: '5', srsearch: `"${term}"`,
  }).toString()
  const response = await fetch(url, {
    redirect: 'manual', signal: AbortSignal.timeout(5000), headers: { 'User-Agent': wikiAgent },
  })
  if (!response.ok) return {}
  const data = await response.json()
  const normalize = value => value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const exact = normalize(term)
  const match = (data.query?.search ?? []).find(item => typeof item.title === 'string'
    && normalize(item.title.replace(/^File:/i, '')).includes(exact)
    && !/map|logo|menu|drawing|flag|locator|location map/i.test(item.title))
  return match ? guidePhoto(match.title.replace(/^File:/i, '')) : {}
}

export async function tavilyResults(candidate, apiKey) {
  const romanized = candidate.name.replace(/[\p{Script=Han}]+/gu, ' ').replace(/\s+/g, ' ').trim()
  const name = /\p{Script=Latin}{3}/u.test(romanized) ? romanized : candidate.name
  const query = [...new Set([name, candidate.address, candidate.destination,
    candidate.kind === 'recommendation' ? 'recommendations local venues' : ''].filter(Boolean))].join(' ')
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(6500),
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, search_depth: 'basic', max_results: 3, chunks_per_source: 1, auto_parameters: false }),
  })
  if (!response.ok) throw Object.assign(new Error('SEARCH_UNAVAILABLE'), { status: response.status })
  const { results } = await response.json()
  return (Array.isArray(results) ? results.slice(0, 3) : []).flatMap(result => {
    if (!result || typeof result.url !== 'string' || result.url.length > 2048
      || typeof result.title !== 'string' || typeof result.content !== 'string' || !result.content.trim()) return []
    try {
      const url = new URL(result.url)
      if (url.protocol !== 'https:' || url.username || url.password) return []
      return [{ title: result.title.slice(0, 160), excerpt: result.content.slice(0, 400), url: url.href }]
    } catch { return [] }
  })
}


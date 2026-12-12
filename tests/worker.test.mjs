import assert from 'node:assert/strict'
import test from 'node:test'
import worker from '../worker/index.mjs'

test('verified allowlisted Google accounts can update only the current GitHub file version', async t => {
  const env = {
    SITE_URL: 'https://example.test/trip/',
    GITHUB_REPOSITORY: 'example/trip', GITHUB_BRANCH: 'main',
    GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret',
    SESSION_SECRET: 'test-only-signing-secret', EDITOR_EMAILS: 'traveler@gmail.com',
    GITHUB_TOKEN: 'test-github-token',
  }
  const firstSha = 'a'.repeat(40)
  const secondSha = 'b'.repeat(40)
  let sha = firstSha
  let day = { title: 'Hanoi', group: '5 people', destination: 'Old Quarter', stops: [] }
  let verified = true
  let email = 'traveler@gmail.com'
  let writes = 0
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input)
    if (url.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'mock-google-token' })
    if (url.hostname === 'openidconnect.googleapis.com') return Response.json({ email, email_verified: verified })
    assert.equal(url.pathname, '/repos/example/trip/contents/src/data/itinerary/day-01.json')
    if (options.method === 'PUT') {
      const body = JSON.parse(options.body)
      assert.equal(body.sha, firstSha)
      assert.equal(body.branch, 'main')
      day = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'))
      assert.equal(day.group, '5 people')
      sha = secondSha
      writes++
      return Response.json({ content: { sha } })
    }
    return Response.json({ sha, content: Buffer.from(JSON.stringify(day)).toString('base64') })
  })
  const call = (path, init) => worker.fetch(new Request('https://worker.test' + path, init), env)
  const start = await call('/auth/google')
  const cookie = start.headers.get('set-cookie').split(';')[0]
  const state = new URL(start.headers.get('location')).searchParams.get('state')
  const callback = () => call('/auth/callback?code=test&state=' + state, { headers: { Cookie: cookie } })
  const failure = await call('/auth/callback?code=test&state=wrong', { headers: { Cookie: cookie } })
  assert.equal(new URL(failure.headers.get('location')).hash, '#login_error=cancelled')
  verified = false
  assert.equal(new URL((await callback()).headers.get('location')).hash, '#login_error=denied')
  verified = true
  email = 'stranger@gmail.com'
  assert.equal(new URL((await callback()).headers.get('location')).hash, '#login_error=denied')
  email = 'traveler@gmail.com'
  const result = await callback()
  const token = new URLSearchParams(new URL(result.headers.get('location')).hash.slice(1)).get('session')
  assert.ok(token)
  const draft = { destination: '還劍湖', summary: '', notes: '', reservation: '', stops: [] }
  const write = (bearer, version) => call('/days/1', {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + bearer, Origin: 'https://example.test' },
    body: JSON.stringify({ sha: version, draft }),
  })
  assert.equal((await write(token + 'x', firstSha)).status, 403)
  const saved = await write(token, firstSha)
  assert.equal(saved.status, 200)
  assert.equal(saved.headers.get('access-control-allow-origin'), 'https://example.test')
  assert.equal((await saved.json()).day.destination, '還劍湖')
  assert.equal((await write(token, firstSha)).status, 409)
  assert.equal((await (await call('/days/1')).json()).day.destination, '還劍湖')
  assert.equal(writes, 1)
})

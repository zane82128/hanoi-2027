const keysUrl = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
const encoder = new TextEncoder()
const decoder = new TextDecoder()
let verificationKeys

function fromBase64(part) {
  return Uint8Array.from(atob(part.replaceAll('-', '+').replaceAll('_', '/')), character => character.charCodeAt(0))
}

async function keys() {
  if (verificationKeys && verificationKeys.expires > Date.now()) return verificationKeys.values
  const response = await fetch(keysUrl, { signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error('Firebase public keys unavailable')
  const { keys: values } = await response.json()
  const cacheSeconds = Number(response.headers.get('Cache-Control')?.match(/max-age=(\d+)/)?.[1] ?? 1800)
  verificationKeys = { values, expires: Date.now() + cacheSeconds * 1000 }
  return values
}

export async function firebaseUser(request, project) {
  const bearer = request.headers.get('Authorization')?.match(/^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/)
  if (!bearer || bearer[0].length > 8192) return null

  let header, claims, signature
  try {
    header = JSON.parse(decoder.decode(fromBase64(bearer[1])))
    claims = JSON.parse(decoder.decode(fromBase64(bearer[2])))
    signature = fromBase64(bearer[3])
  } catch {
    return null
  }

  const now = Math.floor(Date.now() / 1000)
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || claims?.aud !== project
    || claims.iss !== 'https://securetoken.google.com/' + project
    || !Number.isInteger(claims.exp) || claims.exp <= now
    || !Number.isInteger(claims.iat) || claims.iat > now
    || !Number.isInteger(claims.auth_time) || claims.auth_time > now
    || typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128
    || claims.email_verified !== true || claims.firebase?.sign_in_provider !== 'google.com') return null

  const jwk = (await keys()).find(key => key.kid === header.kid)
  if (!jwk) return null
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
  const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify'])
  const valid = await crypto.subtle.verify(algorithm, key, signature, encoder.encode(bearer[1] + '.' + bearer[2]))
  return valid ? claims.sub : null
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const lifetimeMs = 24 * 60 * 60 * 1000

async function evidenceKey(secret) {
  const material = await crypto.subtle.digest('SHA-256', encoder.encode('guide-evidence-v1:' + secret))
  return crypto.subtle.importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function sealEvidence(entry, secret, uid) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const { name, address, destination, kind, excludeNames, category, findPhoto, findDescription } = entry.candidate
  const bound = { place: entry.place, candidate: { name, address, destination, kind, excludeNames, category, findPhoto, findDescription },
    results: entry.results.map(({ title, excerpt, url, image }) => ({ title, excerpt: excerpt.slice(0, 240), url, image })),
    expires: Date.now() + lifetimeMs }
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(uid) },
    await evidenceKey(secret), encoder.encode(JSON.stringify(bound)))
  return btoa(String.fromCharCode(...iv, ...new Uint8Array(encrypted))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export async function openEvidence(token, secret, uid) {
  if (typeof token !== 'string' || token.length > 12500 || !/^[A-Za-z0-9_-]+$/.test(token)) return null
  try {
    const bytes = Uint8Array.from(atob(token.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0))
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: encoder.encode(uid) },
      await evidenceKey(secret), bytes.slice(12))
    const entry = JSON.parse(decoder.decode(plain))
    return entry.expires > Date.now() ? { ...entry, token } : null
  } catch { return null }
}

export function guideRetryDelay(response) {
  const seconds = Number(response.headers.get('retry-after'))
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(120, Math.ceil(seconds)) : 60
}

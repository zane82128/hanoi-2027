export function venueNameKey(name: string) {
  const latin = name.replace(/[\p{Script=Han}]+/gu, ' ').trim()
  const comparable = /\p{Script=Latin}{3}/u.test(latin) ? latin : name
  return comparable.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/đ/gu, 'd').replace(/^\s*\d+\s+/u, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

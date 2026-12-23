export const categories = ['餐飲', '交通', '住宿', '門票', '購物', '其他'] as const
export type ExpenseCategory = typeof categories[number]
export const maxParticipants = 16
export const maxMoney = 1_000_000_000
export const undoMilliseconds = 7000
export interface Rate { numerator: number; denominator: number; source: string; quotedAt: number }
export interface Participant { kind: 'account' | 'virtual'; name: string; photo: string; archived: boolean }
export interface Ledger {
  schemaVersion: 1; revision: number; currency: string; timeZone: string; rate: Rate | null
  participants: Record<string, Participant>
  lastMutation: { kind: string; id: string; actor: string }; updatedAt?: Timestamp
}
export interface Timestamp { toMillis(): number }
export interface ExpenseInput {
  title: string; amountMinor: number; currency: string; currencyScale: number; rate: Rate
  amountTwd: number; localCurrency: string; localAmountMinor: number | null
  category: ExpenseCategory; payerId: string; date: string; dayId: string | null
  itineraryItemId: string | null; itineraryLabel: string | null
  participantIds: string[]; sharesTwd: number[]; receiptId: string | null
}
export interface Expense extends ExpenseInput {
  id: string; createdBy: string; updatedBy: string; version: number; createdAt?: Timestamp
  updatedAt?: Timestamp; deletedAt: Timestamp | null; deletedBy: string | null
}
export interface Payment {
  id: string; fromMemberId: string; toMemberId: string; amountTwd: number; createdBy: string
  basisRevision: number; paidAt?: Timestamp; voidedAt: Timestamp | null; voidedBy: string | null
}
export interface Receipt { mimeType: 'image/jpeg'; imageBase64: string; sizeBytes: number }
export interface Transfer { fromMemberId: string; toMemberId: string; amountTwd: number }
export const emptyLedger = (): Ledger => ({schemaVersion:1,revision:0,currency:'',timeZone:'',rate:null,participants:{},lastMutation:{kind:'init',id:'',actor:''}})
export const integer = (value: unknown, min = 0, max = maxMoney): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
export function currencyScale(currency: string): number {
  if (currency === 'TWD') return 0
  return new Intl.NumberFormat('en', {style:'currency',currency}).resolvedOptions().maximumFractionDigits ?? 2
}
export function validCurrency(value: string) { return /^[A-Z]{3}$/.test(value) && Intl.supportedValuesOf('currency').includes(value) }
export function validTimeZone(value: string) { try {new Intl.DateTimeFormat('en',{timeZone:value});return !!value} catch {return false} }
export function formatMoney(amountMinor: number, currency = 'TWD') {
  if(currency === 'TWD')return 'NT$'+new Intl.NumberFormat('zh-TW',{maximumFractionDigits:0}).format(amountMinor)
  const scale = currencyScale(currency)
  return new Intl.NumberFormat('zh-TW',{style:'currency',currency,maximumFractionDigits:scale,minimumFractionDigits:scale}).format(amountMinor / 10 ** scale)
}
export function validRate(rate: Rate) {return integer(rate.numerator,1,100_000_000) && integer(rate.denominator,1,100_000_000) && integer(rate.quotedAt,0,Number.MAX_SAFE_INTEGER) && typeof rate.source==='string'}
export function parseRate(input: string, source = '手動輸入', quotedAt = Date.now()): Rate | null {
  if (!/^\d{1,8}(?:\.\d{1,8})?$/.test(input.trim())) return null
  const [whole, decimal=''] = input.trim().split('.')
  let numerator = Number(whole + decimal), denominator = 10 ** decimal.length
  if (!numerator) return null
  while (numerator % 10 === 0 && denominator % 10 === 0) {numerator /= 10; denominator /= 10}
  const rate = {numerator,denominator,source,quotedAt}
  return validRate(rate) ? rate : null
}
export const rateText = (rate: Rate) => (rate.numerator / rate.denominator).toFixed(8).replace(/\.?0+$/,'')
export const twdRate = (): Rate => ({numerator:1,denominator:1,source:'TWD',quotedAt:Date.now()})
export function parseAmount(input: string, scale: number): number | null {
  if (!/^\d+(?:\.\d+)?$/.test(input.trim())) return null
  const [whole, fraction=''] = input.trim().split('.')
  if (fraction.length > scale) return null
  const amount = Number(whole + fraction.padEnd(scale,'0'))
  return integer(amount,1) ? amount : null
}

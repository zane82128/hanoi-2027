import { splitScheduleNotes } from '../../shared/splitSchedule'
import type { TripDay, TripSeed } from '../trips/trips'

const dateHeading = /^\s*(?:#{1,6}\s+|[-•]\s+)?(?:(?:Day\s*\d+|第\s*\d+\s*天)\s*[-—:：·｜|]?\s*)?(?:(20\d{2})[.\/-])?(0?[1-9]|1[0-2])[\/.-](0?[1-9]|[12]\d|3[01])(?=$|[\s（(｜|:：、日一二三四五六週星期])/iu
const numberedHeading = /^\s*(?:#{1,6}\s+)?(?:Day\s*(\d+)|第\s*(\d+)\s*天)(?=$|[\s:：｜|·—-])/iu
type Section = { title: string; lines: string[]; date?: [number, number]; year?: number }

export function localItinerary(text: string): { seed: TripSeed; warnings: string[] } | null {
  const lines = text.trim().split(/\r?\n/)
  const preamble: string[] = []
  const sections = new Map<string, Section>()
  let current: Section | undefined
  for (const line of lines) {
    const date = line.match(dateHeading)
    const numbered = date ? null : line.match(numberedHeading)
    if (!date && !numbered) {
      if (current) current.lines.push(line)
      else preamble.push(line)
      continue
    }
    const dayNumber = Number(numbered?.[1] ?? numbered?.[2])
    const key = date ? Number(date[2]) + '/' + Number(date[3])
      : [...sections.keys()][dayNumber - 1] ?? 'day-' + dayNumber
    const existing = sections.get(key)
    if (existing) {
      if (existing.title !== line.trim()) existing.lines.push(line.trim())
      current = existing
    } else {
      current = {
        title: line.trim(),
        lines: [],
        ...(date && { date: [Number(date[2]), Number(date[3])] as [number, number], year: date[1] ? Number(date[1]) : undefined }),
      }
      sections.set(key, current)
    }
  }
  if (!sections.size || sections.size > 60) return null

  const entries = [...sections.values()]
  const days: TripDay[] = entries.map((entry, index) => {
    const accommodation = entry.lines.find(line => /^\s*住宿\s*[:：]\s*\S/u.test(line))
    const lodging = accommodation?.replace(/^\s*住宿\s*[:：]\s*/u, '').trim() ?? ''
    const body = lodging.length <= 1000 ? entry.lines.filter(line => line !== accommodation) : entry.lines
    const { notes, additions } = splitScheduleNotes(body.join('\n'), [], 40)
    const title = entry.title.replace(/^#+\s*/u, '')
    return {
      id: crypto.randomUUID(), title: title.slice(0, 120), lodging: lodging.length <= 1000 ? lodging : '',
      notes: [index === 0 ? preamble.slice(1).join('\n').trim() : '', title.length > 120 ? title : '', notes].filter(Boolean).join('\n\n'),
      stops: additions.map(stop => ({ ...stop, id: crypto.randomUUID() })),
    }
  })
  if (!days.some(day => day.stops.length)) return null

  const headerYear = preamble.join('\n').match(/\b(20\d{2})[.\/-]\d{1,2}[.\/-]\d{1,2}\b/)?.[1]
  const first = entries[0]
  const year = first.year ?? Number(headerYear)
  const start = first.date && year ? new Date(Date.UTC(year, first.date[0] - 1, first.date[1])) : null
  const calendarMatches = start && entries.every((entry, index) => {
    const date = new Date(start.valueOf() + index * 86400000)
    return entry.date?.[0] === date.getUTCMonth() + 1 && entry.date[1] === date.getUTCDate()
      && (!entry.year || entry.year === date.getUTCFullYear())
  })
  const startDate = calendarMatches && start ? start.toISOString().slice(0, 10) : ''
  const firstLine = preamble.find(line => line.trim())?.trim().replace(/^#+\s*/u, '')
  const warnings = ['已依日期標題與行首時間整理。無法判斷的文字保留在備註，住宿可在預覽補上。']
  if (!startDate) warnings.push('無法確認完整連續日期，已保留各天的原始日期標題。')
  return { seed: { title: firstLine?.slice(0, 100) || '匯入旅程', destination: '', startDate, days }, warnings }
}

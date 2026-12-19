interface ScheduleStop {
  time: string; title: string; location: string; note: string
}

const time = '(?:[01]?[0-9]|2[0-3])[:：][0-5][0-9]'
const linePattern = new RegExp(
  `^\\s*(?:(?:[-*•]|[0-9]+[.)、])\\s+)?(?:\\*\\*)?(${time}(?:\\s*[-–—~～至]\\s*${time})?)(?:\\*\\*)?(?:\\s+|[:：|｜、]\\s*|(?=\\p{L}))(.*\\S)\\s*$`,
  'u',
)

const normalizeTime = (value: string) => value.replaceAll('：', ':').replace(/\s/g, '').replace(/[-–—~～至]/g, '–')

export function splitScheduleNotes<T extends ScheduleStop>(
  notes: string,
  stops: readonly T[],
  limit: number,
) {
  const retained: string[] = []
  const additions: ScheduleStop[] = []
  const seen = new Set(stops.map(stop => normalizeTime(stop.time) + '\n' + stop.title.trim()))
  for (const line of notes.split(/\r?\n/)) {
    const match = line.match(linePattern)
    if (!match) {
      retained.push(line)
      continue
    }
    const start = normalizeTime(match[1])
    const title = match[2].trim()
    const key = start + '\n' + title
    if (seen.has(key)) continue
    if (title.length > 120 || stops.length + additions.length >= limit) {
      retained.push(line)
      continue
    }
    seen.add(key)
    additions.push({ time: start, title, location: '', note: '' })
  }
  return { notes: retained.join('\n').trim(), additions }
}

import { stopCategories } from '../../src/shared/stopCategories.ts'
export const groqModel = 'openai/gpt-oss-120b'
const groqUrl = 'https://api.groq.com/openai/v1/chat/completions'
const string = { type: 'string' }
const list = items => ({ type: 'array', items })
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const schema = object({
  title: string, destination: string, startDate: string, warnings: list(string),
  days: list(object({
    title: string, lodging: string, notes: string,
    stops: list(object({ title: string, time: string, location: string, note: string, category: { type: 'string', enum: Object.keys(stopCategories) } })),
  })),
})
export function requestGroq(apiKey, system, content, maxTokens, jsonObject, browse = false) {
  return fetch(groqUrl, {
    method: 'POST', signal: AbortSignal.timeout(browse ? 60000 : 35000),
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: groqModel,
      reasoning_effort: 'low',
      messages: [{ role: 'system', content: system }, { role: 'user', content }],
      ...(browse ? { tools: [{ type: 'browser_search' }], tool_choice: 'auto' } : jsonObject ? { response_format: { type: 'json_object' } }
        : { response_format: { type: 'json_schema', json_schema: { name: 'travel_itinerary', strict: true, schema } } }),
      max_completion_tokens: maxTokens,
    }),
  })
}

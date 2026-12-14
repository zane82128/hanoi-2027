const groqUrl = 'https://api.groq.com/openai/v1/chat/completions'
const string = { type: 'string' }
const list = items => ({ type: 'array', items })
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const schema = object({
  title: string, destination: string, startDate: string, warnings: list(string),
  days: list(object({
    title: string, lodging: string, notes: string,
    stops: list(object({ title: string, time: string, location: string, note: string })),
  })),
})
export function requestGroq(apiKey, system, content, maxTokens, jsonObject, model = 'qwen/qwen3.8-27b') {
  return fetch(groqUrl, {
    method: 'POST', signal: AbortSignal.timeout(35000),
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: system }, { role: 'user', content }],
      ...(jsonObject ? { reasoning_effort: model.startsWith('openai/gpt-oss-') ? 'low' : 'none', response_format: { type: 'json_object' } }
        : { response_format: { type: 'json_schema', json_schema: { name: 'travel_itinerary', strict: true, schema } } }),
      max_completion_tokens: maxTokens,
    }),
  })
}

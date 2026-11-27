import { saveSyntax } from '../../services/syntax'
import { syntaxHandler } from '../../utils/syntax-handler'
export default defineEventHandler(async event => {
  const body: unknown = await readBody(event)
  return syntaxHandler(async () => { const saved = await saveSyntax(body); setResponseStatus(event, 201); return saved })
})

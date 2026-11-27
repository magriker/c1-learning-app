import { explainSyntax } from '../../services/syntax-generation'
import { syntaxHandler } from '../../utils/syntax-handler'
export default defineEventHandler(async event => {
  const body: unknown = await readBody(event)
  return syntaxHandler(() => explainSyntax(body))
})

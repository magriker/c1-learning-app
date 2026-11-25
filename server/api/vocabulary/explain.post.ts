import { explainVocabulary } from '../../services/vocabulary-generation'
import { vocabularyHandler } from '../../utils/vocabulary-handler'
export default defineEventHandler(async event => {
  const body: unknown = await readBody(event)
  return vocabularyHandler(() => explainVocabulary(body))
})
